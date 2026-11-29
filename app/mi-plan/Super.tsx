"use client";
import { useMemo, useState } from "react";
import { cantidad, icono, type Ingrediente } from "@/lib/alimentos";
import { DIAS7, TIEMPOS, diasDe, type Dia, type Plan } from "@/lib/types";
import { comidaDe, ingredientesCon, slotDe } from "./Comidas";
import { useAjustesApp, useGuardadoCuenta } from "./guardado";
import Escaner from "./Escaner";
import Marcas from "./Marcas";

const SECCIONES: [RegExp, string][] = [
  [/verdura/i, "🥦 Verduras"], [/fruta/i, "🍎 Frutas"], [/cereal/i, "🌾 Cereales, pan y tubérculos"], [/legumin/i, "🫘 Leguminosas"],
  [/a\.o\.a|origen animal/i, "🍗 Proteínas: carne, pescado, huevo y queso"], [/leche/i, "🥛 Lácteos"], [/grasa|aceite/i, "🥑 Grasas, nueces y semillas"],
];
const seccion = (i: Ingrediente) => (i.s === "sup" ? "💊 Suplementos y bebidas" : SECCIONES.find(([r]) => r.test(i.g))?.[1] ?? "🧂 Otros");

type Modo = "dia" | "semana" | "mes";
const MODOS: [Modo, string][] = [["dia", "Un día"], ["semana", "Esta semana"], ["mes", "Todo el mes"]];

/** Lista del súper que sale del menú que eligió la paciente, con sus cambios. Lunes a sábado, y el domingo si tiene menú. */
export default function Super({ plan, cambios, orden, planId }: { plan: Plan; cambios: Record<string, Ingrediente>; orden: Record<string, Dia>; planId: string | null }) {
  const [aj, setAj] = useAjustesApp();
  const modo: Modo = MODOS.some(([k]) => k === aj.superModo) ? (aj.superModo as Modo) : "semana";
  const dias = diasDe(plan);
  const [dia, setDia] = useState<Dia>(() => DIAS7[Math.min((new Date().getDay() + 6) % 7, dias.length - 1)]); // hoy; el domingo libre, el sábado
  const setModo = (m: Modo) => setAj("superModo", m);
  // Las palomitas de la lista, por periodo ("semana", "mes", "dia-Lunes"), guardadas en su cuenta.
  const base = `super-${planId ?? "plan"}`;
  const [todas, cambiar] = useGuardadoCuenta<Record<string, Record<string, boolean>>>(base, () => {
    const r: Record<string, Record<string, boolean>> = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith(`${base}-`)) r[k.slice(base.length + 1)] = JSON.parse(localStorage.getItem(k) || "{}"); } } catch {}
    return r;
  });
  const sub = modo === "dia" ? `dia-${dia}` : modo;
  const hecho = todas[sub] ?? {};
  const toggle = (id: string) => cambiar((o) => ({ ...o, [sub]: { ...o[sub], [id]: !o[sub]?.[id] } }));

  const { grupos, sinIngredientes } = useMemo(() => {
    const total = new Map<string, { a: Ingrediente; x: number }>();
    const sin: string[] = [];
    for (const d of modo === "dia" ? [dia] : dias)
      TIEMPOS.forEach((_, i) => {
        const { m, src } = comidaDe(plan, orden, d, i);
        if (!m.titulo) return;
        if (!m.ingredientes?.length) { if (!sin.includes(m.titulo)) sin.push(m.titulo); return; }
        ingredientesCon(m.ingredientes, (j) => slotDe(src, i, j), cambios).forEach((a) => {
          const t = total.get(a.id) ?? { a, x: 0 };
          t.x += a.x;
          total.set(a.id, t);
        });
      });
    const g = new Map<string, { a: Ingrediente; x: number }[]>();
    for (const t of total.values()) g.set(seccion(t.a), [...(g.get(seccion(t.a)) ?? []), t]);
    const orden_ = [...SECCIONES.map(([, n]) => n), "💊 Suplementos y bebidas", "🧂 Otros"];
    return { grupos: [...g.entries()].sort((a, b) => orden_.indexOf(a[0]) - orden_.indexOf(b[0])).map(([n, xs]) => [n, xs.sort((p, q) => p.a.n.localeCompare(q.a.n, "es"))] as const), sinIngredientes: sin };
  }, [plan, cambios, orden, modo, dia, dias]);

  const mult = modo === "mes" ? 4 : 1;
  // La lista como texto para WhatsApp: solo lo que falta por comprar (si ya palomeó todo, la lista completa).
  const textoLista = () => {
    const faltan = grupos.some(([, xs]) => xs.some(({ a }) => !hecho[a.id]));
    const periodo = modo === "dia" ? `del ${dia.toLowerCase()}` : modo === "semana" ? "de la semana" : "del mes";
    const partes = grupos.map(([n, xs]) => {
      const ys = xs.filter(({ a }) => !faltan || !hecho[a.id]);
      return ys.length ? `*${n}*\n${ys.map(({ a, x }) => `• ${a.n}: ${cantidad(a, x * mult)}`).join("\n")}` : "";
    }).filter(Boolean);
    return `🛒 Mi lista del súper ${periodo}\n\n${partes.join("\n\n")}\n\nHecha con mi app de Cecy Method 💛`;
  };
  return (
    <>
      <Escaner />
      <Marcas />
      <div className="seg" role="group" aria-label="Periodo" style={{ display: "flex" }}>
        {MODOS.map(([k, l]) => (
          <button key={k} aria-pressed={modo === k} onClick={() => setModo(k)} style={{ flex: 1, padding: "8px 6px" }}>{l}</button>
        ))}
      </div>
      {modo === "dia" && (
        <div className="daychips" role="group" aria-label="Día" style={{ display: "grid", gridTemplateColumns: `repeat(${dias.length}, 1fr)`, gap: 6 }}>
          {dias.map((d) => (
            <button key={d} aria-pressed={dia === d} onClick={() => setDia(d)} style={{ width: "100%", minWidth: 0, padding: 0, height: 40, fontSize: 14 }}><b>{d.slice(0, 3)}</b></button>
          ))}
        </div>
      )}
      <p className="note" style={{ margin: 0 }}>
        {modo === "dia" ? `Lo que necesitas para tus comidas del ${dia.toLowerCase()}.` : modo === "semana" ? `De lunes a ${dias.length === 7 ? "domingo" : "sábado"}, con los platillos y cambios que elegiste.` : "4 semanas con tu menú de ahora. Las verduras y la fruta fresca, mejor cómpralas cada semana."}
        {" "}Si cambias un platillo o un alimento, la lista se actualiza sola.
      </p>
      {grupos.length === 0 && <div className="locked">Tu menú todavía no tiene ingredientes con cantidades. Cecy los agrega en tu plan.</div>}
      {grupos.map(([n, xs]) => (
        <div key={n} className="card" style={{ padding: "12px 14px" }}>
          <h4 style={{ fontSize: 15, marginBottom: 4 }}>{n}</h4>
          {xs.map(({ a, x }) => (
            <label key={a.id} className={`check superitem ${hecho[a.id] ? "done" : ""}`}>
              <input type="checkbox" checked={!!hecho[a.id]} onChange={() => toggle(a.id)} />
              <span className="nm">{icono(a.n, a.g) && <>{icono(a.n, a.g)} </>}{a.n}</span>
              <b className="num">{cantidad(a, x * mult)}</b>
            </label>
          ))}
        </div>
      ))}
      {grupos.length > 0 && (
        <a className="btn primary superwa" href={`https://wa.me/?text=${encodeURIComponent(textoLista())}`} target="_blank" rel="noopener">Compartir mi lista por WhatsApp</a>
      )}
      {sinIngredientes.length > 0 && (
        <p className="note" style={{ margin: 0 }}>No se suman porque no tienen ingredientes con cantidad: {sinIngredientes.join(", ")}.</p>
      )}
    </>
  );
}
