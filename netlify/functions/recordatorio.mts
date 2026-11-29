// Cada hora revisa a quién le tocan las 8 p.m. en su zona horaria y le manda el recordatorio de su registro
// (solo si ese día todavía no anotó nada). Corre en Netlify, no en el navegador.
// Si lleva 3 días sin abrir la app ni llenar su registro, ya no le llega el de las 8 p.m.: le llega UNA vez,
// a las 11 a.m., un mensaje suave para que regrese. Se vuelve a mandar solo si regresa y luego se vuelve a ir.
import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";

export const config = { schedule: "@hourly" };

const HORA = 20;
const HORA_REGRESO = 11;
const DIAS_INACTIVA = 3;
const DIA = 86400000;

function hoyEn(tz: string, d: Date) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
    return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
  } catch {
    return null;
  }
}

/** El texto que le llega a los 3 días sin entrar. */
/** El texto que le llega cuando Cecy le deja un plan nuevo. */
const MENSAJE_PLAN = (nombre: string) => `${nombre}, Cecy subió un nuevo plan para ti 💛 Ábrelo en tu app.`;

const MENSAJE_REGRESO = (nombre: string) => `Hola ${nombre}, ¿cómo vas? 💛 Aquí sigue tu plan para cuando quieras retomarlo. Un día a la vez.`;

export default async () => {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: k } = await sb.from("push_config").select("publica, privada").eq("id", 1).maybeSingle();
  if (!k) return new Response("sin llaves");
  webpush.setVapidDetails("mailto:cecilia.nutdxb@gmail.com", k.publica, k.privada);

  const { data: subs } = await sb.from("push_subs").select("endpoint, patient_id, sub, tz, ultimo, patients!inner(estado, nombre, ultima_visita, aviso_inactiva)");
  const ahora = new Date();
  let enviados = 0;
  const ultimaActividad = new Map<string, number>(); // por paciente: lo más reciente entre abrir la app y llenar su registro
  const actividad = async (pid: string, visita: string | null) => {
    if (!ultimaActividad.has(pid)) {
      const { data: d } = await sb.from("diario").select("fecha").eq("patient_id", pid).order("fecha", { ascending: false }).limit(1).maybeSingle();
      ultimaActividad.set(pid, Math.max(visita ? Date.parse(visita) : 0, d?.fecha ? Date.parse(d.fecha + "T12:00:00Z") : 0));
    }
    return ultimaActividad.get(pid)!;
  };
  const avisadas = new Set<string>();
  for (const s of subs ?? []) {
    const t = hoyEn(s.tz, ahora);
    if (!t || (t.hora !== HORA && t.hora !== HORA_REGRESO)) continue;
    const pac = s.patients as unknown as { estado?: string; nombre: string; ultima_visita: string | null; aviso_inactiva: string | null };
    if (pac.estado && pac.estado !== "activa") continue;
    const ult = await actividad(s.patient_id, pac.ultima_visita);
    const inactiva = ult > 0 && ahora.getTime() - ult >= DIAS_INACTIVA * DIA;

    // Mensaje suave de regreso (una vez por racha, a todas sus suscripciones)
    if (t.hora === HORA_REGRESO) {
      if (!inactiva) continue;
      const avisadaAntes = !!pac.aviso_inactiva && Date.parse(pac.aviso_inactiva) > ult;
      if (avisadaAntes && !avisadas.has(s.patient_id)) continue; // ya se le mandó en esta racha
      if (!avisadas.has(s.patient_id)) {
        avisadas.add(s.patient_id);
        await sb.from("patients").update({ aviso_inactiva: ahora.toISOString() }).eq("id", s.patient_id);
      }
      const nombre = pac.nombre.split(" ")[0];
      try {
        await webpush.sendNotification(s.sub, JSON.stringify({ title: "Cecy Method", body: MENSAJE_REGRESO(nombre), url: "/mi-plan" }));
        enviados++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint);
      }
      continue;
    }

    if (s.ultimo === t.fecha || inactiva) continue; // si ya lleva días sin entrar, no la llenamos de recordatorios
    await sb.from("push_subs").update({ ultimo: t.fecha }).eq("endpoint", s.endpoint);
    const { data: ya } = await sb.from("diario").select("fecha").eq("patient_id", s.patient_id).eq("fecha", t.fecha).maybeSingle();
    if (ya) continue; // ya llenó su registro hoy
    const nombre = pac.nombre.split(" ")[0];
    try {
      await webpush.sendNotification(s.sub, JSON.stringify({ title: "Cecy Method", body: `${nombre}, recuerda llenar tu registro de hoy 💛`, url: "/mi-plan" }));
      enviados++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint); // ya no existe ese celular
    }
  }
  enviados += await avisarPlanes(sb, ahora);
  return new Response(`enviados: ${enviados}`);
};

/** Plan nuevo (fila nueva en plans, activa y visible): le avisa una vez, entre 9 a.m. y 9 p.m. de su hora.
 *  Si a esa hora no le toca, espera a la siguiente vuelta. Solo planes de los últimos 7 días. */
async function avisarPlanes(sb: ReturnType<typeof createClient>, ahora: Date) {
  const desde = new Date(ahora.getTime() - 7 * DIA).toISOString();
  const { data: nuevos, error } = await sb.from("plans").select("id, patient_id, patients!inner(nombre, plan_visible, estado)").eq("activo", true).is("avisado", null).gte("created_at", desde);
  if (error || !nuevos?.length) return 0;
  let n = 0;
  for (const pl of nuevos as unknown as { id: string; patient_id: string; patients: { nombre: string; plan_visible: boolean; estado?: string } }[]) {
    if (!pl.patients.plan_visible || (pl.patients.estado && pl.patients.estado !== "activa")) continue;
    const { data: subs } = await sb.from("push_subs").select("endpoint, sub, tz").eq("patient_id", pl.patient_id);
    if (!subs?.length) { await sb.from("plans").update({ avisado: ahora.toISOString() } as never).eq("id", pl.id); continue; } // sin notificaciones activadas
    const h = hoyEn(subs[0].tz, ahora)?.hora ?? 12;
    if (h < 9 || h >= 21) continue;
    await sb.from("plans").update({ avisado: ahora.toISOString() } as never).eq("id", pl.id);
    const nombre = pl.patients.nombre.split(" ")[0];
    for (const s of subs) {
      try {
        await webpush.sendNotification(s.sub, JSON.stringify({ title: "Cecy Method", body: MENSAJE_PLAN(nombre), url: "/mi-plan" }));
        n++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint);
      }
    }
  }
  return n;
}
