"use client";
import { useEffect, useState } from "react";
import { hoyISO } from "@/lib/diario";
import { series, type CargasHook } from "./Cargas";
import { CompartirHistoria } from "./Historia";

import { RUTINA_HECHA, type Hecha, type Record_ } from "@/lib/rutinaHecha";

type Ej = { nombre: string; series: string; hecho: boolean };
const CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

/** Lo que hizo hoy en los ejercicios de este día, con lo que anotó en sus series. */
function resumenHoy(ejs: Ej[], cargas: CargasHook) {
  const hoy = hoyISO();
  let ej = 0, sets = 0, total = 0;
  for (const e of ejs) {
    const c = cargas.v[e.nombre]?.[hoy];
    const reps = series(e.series).map((r) => parseInt(r) || 0);
    let algo = e.hecho;
    const todas = [...(c?.s ?? []).map((s, i) => ({ ...s, rp: reps[i] ?? 0 })), ...(c?.a ?? []).map((s) => ({ ...s, rp: 0 }))];
    for (const s of todas) {
      if (s.h || s.p != null || s.r != null) { algo = true; if (s.h || s.p != null) sets++; }
      if (s.p != null) total += s.p * (s.r ?? s.rp);
    }
    if (algo) ej++;
  }
  return { ej: ej || ejs.length, de: ejs.length, series: sets, total: Math.round(total) };
}

const enKg = (p: number, u?: string) => (u === "lb" ? p * 0.4536 : p);
const maxDe = (s: { p?: number }[] = []) => Math.max(0, ...s.map((x) => Number(x.p) || 0));

/** Ejercicios donde hoy cargó más que cualquier día anterior (solo si ya lo había hecho antes). */
function records(ejs: Ej[], cargas: CargasHook): Record_[] {
  const hoy = hoyISO();
  const out: Record_[] = [];
  for (const e of ejs) {
    const mias = cargas.v[e.nombre] ?? {};
    const c = mias[hoy];
    const hoyMax = maxDe(c?.s);
    if (!c || !hoyMax) continue;
    const u = c.u ?? "kg";
    let antes = 0;
    for (const [f, x] of Object.entries(mias)) if (f < hoy) antes = Math.max(antes, enKg(maxDe(x.s), x.u));
    if (antes > 0 && enKg(hoyMax, u) > antes + 0.01) out.push({ e: e.nombre, p: hoyMax, antes: Math.round((u === "lb" ? antes / 0.4536 : antes) * 2) / 2, u });
  }
  return out.sort((a, b) => enKg(b.p - b.antes, b.u) - enKg(a.p - a.antes, a.u));
}

/** El botón al final de la rutina y la pantalla de felicitación. */
export function RutinaTerminada({ dia, titulo, ejs, cargas }: { dia: string; titulo?: string; ejs: Ej[]; cargas: CargasHook }) {
  const [ver, setVer] = useState(false);
  const hoy = hoyISO();
  const ya = cargas.v[RUTINA_HECHA]?.[hoy] as unknown as Hecha | undefined;
  const terminar = () => {
    const r = resumenHoy(ejs, cargas);
    const rec = records(ejs, cargas);
    const h: Hecha = { u: cargas.u, s: [], dia, titulo, ...r, ...(rec.length ? { rec } : {}) };
    cargas.guardar(RUTINA_HECHA, hoy, h as never);
    try { navigator.vibrate?.(80); } catch {}
    setVer(true);
  };
  return (
    <>
      {ya && ya.dia === dia
        ? <button type="button" className="btn-terminada otra" onClick={() => setVer(true)}>🎉 Ver mi resumen de hoy</button>
        : <button type="button" className="btn-terminada" onClick={terminar}>✓ Rutina terminada</button>}
      {ver && <Felicidades cargas={cargas} cerrar={() => setVer(false)} />}
    </>
  );
}

function Felicidades({ cargas, cerrar }: { cargas: CargasHook; cerrar: () => void }) {
  const hoy = hoyISO();
  const hechas = (cargas.v[RUTINA_HECHA] ?? {}) as unknown as Record<string, Hecha>;
  const h = hechas[hoy];
  useEffect(() => {
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = o; };
  }, []);
  if (!h) return null;
  const semana = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - 6 + i);
    const f = hoyISO(d);
    return { f, corto: CORTO[d.getDay()], si: !!hechas[f], hoy: f === hoy };
  });
  const veces = semana.filter((x) => x.si).length;
  return (
    <div className="felicidades" role="dialog" aria-modal="true" aria-label="Rutina terminada">
      <div className="fel-top">
        <div className="fel-conf" aria-hidden="true">🎉</div>
        <h2>¡Felicidades!</h2>
        <p>Terminaste tu rutina de hoy</p>
        <b className="fel-dia">{h.dia}{h.titulo ? ` · ${h.titulo}` : ""}</b>
      </div>
      <div className="fel-body">
        <div className="fel-semana" aria-label="Tus últimos 7 días">
          {semana.map((x) => (
            <div key={x.f} className={`fel-d${x.f === hoy ? " hoy" : ""}`}>
              <span>{x.corto}</span>
              <i className={x.si ? "si" : "no"} aria-label={x.si ? "entrenó" : "no entrenó"}>{x.si ? "✓" : "✕"}</i>
            </div>
          ))}
        </div>
        <p className="fel-msg">
          {veces >= 3 ? `¡Llevas ${veces} entrenamientos en los últimos 7 días! ` : ""}
          Aquí está el resumen de tu entrenamiento. Ahora toma agua, come tu siguiente comida y descansa. 💗
        </p>
        {!!h.rec?.length && (
          <div className="fel-rec">
            <b>🏆 {h.rec.length === 1 ? "¡Nuevo récord!" : `¡${h.rec.length} récords nuevos!`}</b>
            {h.rec.slice(0, 4).map((r) => <span key={r.e}>{r.e}: <b>{fmt(r.p)} {r.u}</b> <small>(antes {fmt(r.antes)})</small></span>)}
          </div>
        )}
        <div className="fel-stat ancho"><span>Ejercicios completados</span><b>{h.ej}{h.de > h.ej ? <small> de {h.de}</small> : null}</b></div>
        <div className="fel-2">
          <div className="fel-stat"><span>Peso total levantado</span><b>{h.total ? `${fmt(h.total)} ${h.u}` : "—"}</b></div>
          <div className="fel-stat"><span>Series hechas</span><b>{h.series || "—"}</b></div>
        </div>
        {!h.total && <p className="note" style={{ textAlign: "center", margin: 0 }}>Anota tus pesos en cada serie y aquí verás cuánto levantaste.</p>}
        <CompartirHistoria h={h} semana={semana} />
        <button type="button" className="fel-btn" onClick={cerrar}>Volver a mi rutina</button>
      </div>
    </div>
  );
}
