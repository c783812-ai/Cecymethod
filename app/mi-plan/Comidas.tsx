"use client";
import { useEffect, useMemo, useState, createContext, useContext } from "react";
import { BANDERA, NOTA_EU, PAIS, buscar, cantidad, cargarAlimentos, comoIngrediente, icono, iconoGrupo, nombreSubgrupo, type Alimento, type Ingrediente, type Sistema } from "@/lib/alimentos";
import { MERCADO_DE, linkAmazon, linkML, productoDeSup } from "@/lib/tienda";
import { diasDe, type Comida, type Dia, type Plan } from "@/lib/types";
import { supabaseBrowser } from "@/lib/supabase/client";
import { prohibido, useAjustes } from "@/lib/paciente";
import { useAjustesApp, useGuardado } from "./guardado";

/** Los ingredientes que la paciente cambió, por plan. */
export function useCambios(planId: string | null, pid: string, remoto: boolean) {
  const [v, cambiar] = useGuardado<Record<string, Ingrediente>>(`cambios-${planId ?? "plan"}`, pid, remoto);
  const set = (slot: string, ing: Ingrediente | null) =>
    cambiar((old) => {
      const n = { ...old };
      if (ing) n[slot] = ing; else delete n[slot];
      return n;
    });
  const limpiar = () => cambiar(() => ({}));
  /** Varios cambios juntos (por ejemplo, dividir un alimento y dejar un equivalente libre). */
  const aplicar = (cs: Record<string, Ingrediente | null>) =>
    cambiar((old) => {
      const n = { ...old };
      for (const [k, ing] of Object.entries(cs)) { if (ing) n[k] = ing; else delete n[k]; }
      return n;
    });
  return [v, set, limpiar, aplicar] as const;
}
export type Cambios = ReturnType<typeof useCambios>;

/** Si la paciente ya tiene abierta la sección de Suplementos: entonces las proteínas en polvo traen su botón de compra en línea. */
export const TiendaAbierta = createContext(false);

export const slotDe = (dia: string, comida: number, ing: number) => `${dia}|${comida}|${ing}`;

/** La parte que la paciente dejó libre cuando come menos de un alimento: se guarda en `${slot}|+`. */
export const LIBRE = "|+";
const libreDe = (orig: Ingrediente): Ingrediente => ({ id: "", n: "Equivalente libre", g: orig.g, c: 0, u: "", pn: 0, x: 0 });
export type Parte = { a: Ingrediente; x: number; extra: boolean; libre: boolean };
/**
 * Un ingrediente del plan puede quedar en una o dos partes: lo que se queda (con menos equivalentes)
 * y el equivalente libre, que ella llena con otro alimento del mismo grupo. `libre` = todavía no elige.
 */
export function partesDe(orig: Ingrediente, slot: string, hechos: Record<string, Ingrediente>): Parte[] {
  const cur = hechos[slot] ?? orig;
  const extra = hechos[slot + LIBRE];
  const queda = Math.min(cur.x, orig.x);
  const resto = Math.round((orig.x - queda) * 1000) / 1000;
  if (!extra || resto <= 0 || queda <= 0) return [{ a: cur, x: orig.x, extra: false, libre: false }];
  return [{ a: cur, x: queda, extra: false, libre: false }, { a: extra, x: resto, extra: true, libre: !extra.id }];
}
/** Los ingredientes de una comida ya con los cambios y divisiones (sin los equivalentes libres sin elegir). */
export const ingredientesCon = (ings: Ingrediente[], slot: (j: number) => string, hechos: Record<string, Ingrediente>) =>
  ings.flatMap((o, j) => partesDe(o, slot(j), hechos).filter((p) => !p.libre).map((p) => ({ ...p.a, x: p.x })));

// Qué platillo come cada día: "Miércoles|2" -> "Lunes" quiere decir la comida del lunes, el miércoles.
export function useOrden(planId: string | null, pid: string, remoto: boolean) {
  const [v, cambiar] = useGuardado<Record<string, Dia>>(`orden-${planId ?? "plan"}`, pid, remoto);
  const set = (dia: Dia, i: number, src: Dia) =>
    cambiar((old) => {
      const n = { ...old };
      if (src === dia) delete n[`${dia}|${i}`]; else n[`${dia}|${i}`] = src;
      return n;
    });
  /** El mismo platillo en ese tiempo de comida todos los días con menú. */
  const repetir = (i: number, src: Dia, dias: readonly Dia[]) =>
    cambiar((old) => {
      const n = { ...old };
      for (const d of dias) { if (d === src) delete n[`${d}|${i}`]; else n[`${d}|${i}`] = src; }
      return n;
    });
  const limpiar = () => cambiar(() => ({}));
  return [v, set, repetir, limpiar] as const;
}
export type Orden = ReturnType<typeof useOrden>;

/** La comida que toca en ese día y tiempo, y de qué día del plan viene. Los cambios de ingredientes viajan con el platillo. */
export function comidaDe(plan: Plan, orden: Record<string, Dia>, dia: Dia, i: number) {
  const src = orden[`${dia}|${i}`] ?? dia;
  return { m: plan.menu[src]?.[i] ?? plan.menu[dia]?.[i] ?? { titulo: "", detalle: "" }, src };
}

/** Las opciones de ese tiempo de comida en la semana (sin repetir platillos iguales). */
export function opcionesDe(plan: Plan, i: number) {
  const vistos = new Set<string>();
  return diasDe(plan).filter((d) => {
    const t = plan.menu[d]?.[i]?.titulo?.trim();
    if (!t || vistos.has(t)) return false;
    vistos.add(t);
    return true;
  });
}

export function MealCard({ m, hora, tiempo, tintClass, slot, cambios, sistema, opciones = [], actual, onElegir, onRepetir, lista, onLista, gusto, onGusto }: {
  m: Comida; hora: string; tiempo: string; tintClass: string; slot: (j: number) => string; cambios: Cambios; sistema: Sistema;
  opciones?: [Dia, string][]; actual?: Dia; onElegir?: (d: Dia) => void; onRepetir?: () => void; lista?: boolean; onLista?: () => void; gusto?: 1 | -1; onGusto?: (v: 1 | -1) => void;
}) {
  const [hechos, , , aplicar] = cambios;
  const [abierto, setAbierto] = useState<{ j: number; extra: boolean } | null>(null);
  const ings = m.ingredientes ?? [];
  return (
    <div className={`pmeal ${tintClass} ${ings.length ? "wide" : ""}`}>
      <div className="hr">{hora}<small>{tiempo}</small></div>
      <div style={{ minWidth: 0 }}>
        <div className="mtitle">
          <h4>{m.titulo}</h4>
          {onGusto && (
            <span className="gusto" role="group" aria-label={`¿Te gustó ${m.titulo}?`}>
              <button aria-pressed={gusto === 1} aria-label="Me gusta" onClick={() => onGusto(1)}>👍</button>
              <button aria-pressed={gusto === -1} aria-label="No me gusta" onClick={() => onGusto(-1)}>👎</button>
            </span>
          )}
        </div>
        {opciones.length > 1 && onElegir && (
          <select className="elegir" value={actual} onChange={(e) => onElegir(e.target.value as Dia)} aria-label={`Elegir otro platillo para ${tiempo}`}>
            {opciones.map(([d, t]) => <option key={d} value={d}>{d === actual ? "↻ Elegir otro platillo de la semana" : `${t} (del ${d.toLowerCase()})`}</option>)}
          </select>
        )}
        {opciones.length > 1 && onRepetir && <Repetir onRepetir={onRepetir} />}
        {ings.length > 0 && (
          <ul className="ings">
            {ings.flatMap((orig, j) => partesDe(orig, slot(j), hechos).map((p) => {
              const cur = p.a;
              if (p.libre) return (
                <li key={`${j}+`} className="libre">
                  <span className="ic" aria-hidden="true">✨</span>
                  <span className="nm">
                    Equivalente libre
                    <b className="qt">Elige otro alimento</b>
                    <small>vale lo mismo que {cantidad(orig, p.x)} de {orig.n.toLowerCase()}</small>
                  </span>
                  <button className="swap on" onClick={() => setAbierto({ j, extra: true })}>Elegir</button>
                </li>
              );
              return (
                <li key={p.extra ? `${j}+` : j} className={p.extra ? "extra" : undefined}>
                  <span className="ic" aria-hidden="true">{icono(cur.n, cur.g)}</span>
                  <span className="nm">
                    {cur.n}
                    <b className="qt num">{cantidad(cur, p.x)}</b>
                    {p.extra ? <small>en lugar de {cantidad(orig, p.x)} de {orig.n.toLowerCase()}</small> : cur.id !== orig.id && <small>en lugar de {orig.n}</small>}
                  </span>
                  <button className="swap" onClick={() => setAbierto({ j, extra: p.extra })}>Cambiar</button>
                </li>
              );
            }))}
          </ul>
        )}
        {(m.detalle || m.recomendacion) && (ings.length > 0 ? (
          <details className="prep">
            <summary>Cómo prepararlo</summary>
            {m.detalle && <p>{m.detalle}</p>}
            {m.recomendacion && <p className="reco"><b>💡 Recomendación</b>{m.recomendacion}</p>}
          </details>
        ) : <>{m.detalle && <p>{m.detalle}</p>}{m.recomendacion && <p className="reco"><b>💡 Recomendación</b>{m.recomendacion}</p>}</>)}
        {onLista && (
          <button className="lista" aria-pressed={!!lista} onClick={onLista}>{lista ? "✓ Lista" : "Marcar como lista"}</button>
        )}
      </div>
      {abierto !== null && (() => {
        const { j, extra } = abierto;
        const orig = ings[j], k = slot(j);
        const partes = partesDe(orig, k, hechos);
        const dividido = partes.length > 1;
        const queda = partes[0].x;
        const sis = orig.s === "sup" ? "suplementos" : sistema;
        const cerrar = () => setAbierto(null);
        /** Volver a comer todo el alimento, sin equivalente libre. */
        const juntar = () => aplicar({ [k + LIBRE]: null, [k]: hechos[k] && hechos[k].id !== orig.id ? { ...hechos[k], x: orig.x } : null });
        if (extra) {
          const resto = partes[1]?.x ?? 0;
          return (
            <SwapSheet
              orig={{ ...orig, x: resto }}
              actual={partes[1]?.a ?? libreDe(orig)}
              sistema={sis}
              libre={{ onJuntar: () => { juntar(); cerrar(); } }}
              onPick={(a) => { if (a) aplicar({ [k + LIBRE]: comoIngrediente(a, resto) }); cerrar(); }}
              onClose={cerrar}
            />
          );
        }
        return (
          <SwapSheet
            orig={orig}
            actual={hechos[k] ?? orig}
            sistema={sis}
            dividir={sis === "suplementos" || orig.x < 1 ? undefined : {
              queda: dividido ? queda : orig.x,
              onDividir: (q) => {
                if (q >= orig.x) { juntar(); cerrar(); return; }
                const cur = hechos[k] ?? orig;
                aplicar({ [k]: { ...cur, x: q }, [k + LIBRE]: hechos[k + LIBRE] ?? libreDe(orig) });
                setAbierto({ j, extra: true }); // de una vez a elegir el alimento del equivalente libre
              },
            }}
            onPick={(a) => {
              const x = dividido ? queda : orig.x;
              aplicar({ [k]: a && a.id !== orig.id ? comoIngrediente(a, x) : dividido ? { ...orig, x } : null });
              cerrar();
            }}
            onClose={cerrar}
          />
        );
      })()}
    </div>
  );
}

/** "Repetir toda la semana": pide confirmación con un segundo toque, sin ventanas. */
function Repetir({ onRepetir }: { onRepetir: () => void }) {
  const [paso, setPaso] = useState<0 | 1 | 2>(0);
  if (paso === 2) return <p className="note repetir">✓ Listo, lo tienes toda la semana.</p>;
  return paso === 0
    ? <button className="linklike repetir" onClick={() => setPaso(1)}>🔁 Repetir este platillo toda la semana</button>
    : <p className="note repetir">¿Comer este mismo platillo todos los días? <button className="linklike" onClick={() => { onRepetir(); setPaso(2); }}>Sí, repetirlo</button> · <button className="linklike" onClick={() => setPaso(0)}>No</button></p>;
}

function SwapSheet({ orig, actual, sistema, onPick, onClose, dividir, libre }: {
  orig: Ingrediente; actual: Ingrediente; sistema: Sistema; onPick: (a: Alimento | null) => void; onClose: () => void;
  /** Para comer menos de este alimento: cuántos equivalentes se queda (el resto queda libre). */
  dividir?: { queda: number; onDividir: (q: number) => void };
  /** Si es la hoja del equivalente libre. */
  libre?: { onJuntar: () => void };
}) {
  const [lista, setLista] = useState<Alimento[] | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [pais, setPais] = useState("");
  useEffect(() => { cargarAlimentos(sistema).then(setLista, () => setError(true)); }, [sistema]);
  const [aj, setAj] = useAjustesApp();
  useEffect(() => { setPais(aj.pais ?? ""); }, [aj.pais]);
  const elegirPais = (c: string) => { setPais(c); setAj("pais", c); };
  const [sinLac, setSinLac] = useState(false);
  useEffect(() => { setSinLac(!!aj.sinlactosa); }, [aj.sinlactosa]);
  const toggleLac = () => { setSinLac(!sinLac); setAj("sinlactosa", !sinLac); };
  const hayLac = !!lista?.some((a) => a.g === orig.g && a.lac);
  // Sin lactosa, la leche se puede cambiar por cualquier leche o bebida sin lactosa (mismas proteínas e hidratos por equivalente)
  const esSup = sistema === "suplementos";
  // Las proteínas en polvo se compran en línea: en vez de en qué países hay, se muestra el link de su tienda.
  const enLinea = useContext(TiendaAbierta) && esSup && orig.g === "Proteína en polvo";
  const m = MERCADO_DE[pais];
  const { evitar } = useAjustes();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [onClose]);
  const opciones = useMemo(
    () => (lista ? buscar(lista, q, sinLac && /^Leche/.test(orig.g) ? /^Leche/ : orig.g).filter((a) => a.id !== orig.id && (!pais || !a.paises?.length || a.paises.includes(pais)) && !(sinLac && a.lac) && !prohibido(a.n, evitar)).sort((a, b) => (a.sucr ?? 0) - (b.sucr ?? 0) || a.n.localeCompare(b.n, "es")) : []),
    [lista, q, orig, pais, sinLac, evitar],
  );
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Cambiar ${orig.n}`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <div className="eyebrow">{iconoGrupo(orig.g)} {nombreSubgrupo(orig.g)}</div>
            <h3>{libre ? "Tu equivalente libre" : <>Cambiar {esSup ? orig.n : orig.n.toLowerCase()}</>}</h3>
            <p className="note">{libre ? <>Elige qué quieres comer. Todas estas opciones valen lo mismo que {cantidad(orig, orig.x)} de {orig.n.toLowerCase()}.</> : enLinea ? "Elige la que prefieras y cómprala en línea con el botón 🛒." : esSup ? "Elige otra opción que encuentres donde vives." : <>Todas estas opciones valen lo mismo que {cantidad(orig, orig.x)} de {orig.n.toLowerCase()}.</>}</p>
          </div>
          <button className="btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>
        {dividir && (() => {
          const pasos: number[] = [];
          for (let q = 0.5; q < orig.x - 1e-6; q += 0.5) pasos.push(q);
          return (
            <div className="dividir">
              <p className="note"><b>¿Quieres menos {actual.n.toLowerCase()}?</b> Quédate con menos y lo demás queda como equivalente libre para elegir otro alimento.</p>
              <div className="paises" role="group" aria-label="Cuánto quieres comer">
                {pasos.map((q) => <button key={q} aria-pressed={Math.abs(dividir.queda - q) < 1e-6} onClick={() => dividir.onDividir(q)}>{cantidad(actual, q).split(" · ")[0]}</button>)}
                <button aria-pressed={dividir.queda >= orig.x - 1e-6} onClick={() => dividir.onDividir(orig.x)}>Todo ({cantidad(actual, orig.x).split(" · ")[0]})</button>
              </div>
            </div>
          );
        })()}
        {esSup && (
          <div className="paises" role="group" aria-label="Dónde vives">
            {!enLinea && <button aria-pressed={!pais} onClick={() => elegirPais("")}>Todos</button>}
            {Object.keys(BANDERA).map((c) => <button key={c} aria-pressed={pais === c} onClick={() => elegirPais(c)}>{BANDERA[c]} {PAIS[c]}</button>)}
          </div>
        )}
        {enLinea && !pais && <p className="note" style={{ margin: "2px 0 6px" }}>Elige dónde vives para ver dónde comprarla en línea.</p>}
        {esSup && !enLinea && pais === "EU" && <p className="note" style={{ margin: "2px 0 6px" }}>{NOTA_EU}</p>}
        {hayLac && (
          <div className="paises" role="group" aria-label="Filtro">
            <button aria-pressed={sinLac} onClick={toggleLac}>🌱 Sin lactosa</button>
          </div>
        )}
        <input className="sheet-q" type="search" placeholder="Buscar, por ejemplo: pan, queso, fresa" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="sheet-list">
          {libre && (
            <button className="opt orig" onClick={libre.onJuntar}>
              <span>↩︎ Mejor no, comer todo de {orig.n.toLowerCase()}</span>
            </button>
          )}
          {!libre && actual.id !== orig.id && (
            <button className="opt orig" onClick={() => onPick(null)}>
              <span>↩︎ Volver a {orig.n}</span><b className="num">{cantidad(orig, orig.x)}</b>
            </button>
          )}
          {error && <p className="note">No se pudo cargar la lista. Revisa tu internet e inténtalo otra vez.</p>}
          {!lista && !error && <p className="note">Cargando opciones…</p>}
          {lista && opciones.length === 0 && <p className="note">No encontré nada con “{q}” en este grupo.</p>}
          {opciones.slice(0, 200).map((a) => {
            const fila = (
              <button key={a.id} className={`opt ${a.id === actual.id ? "on" : ""}`} onClick={() => onPick(a)}>
                <span>
                  {icono(a.n, a.g) && <>{icono(a.n, a.g)} </>}{a.n}
                  {esSup && <small className="supinfo">{[a.p ? `${a.p} g proteína` : "", a.k != null ? `${a.k} kcal` : "", a.nota ?? ""].filter(Boolean).join(" · ")} {!pais && !enLinea && (a.paises ?? []).map((c) => BANDERA[c]).join(" ")}</small>}
                </span><b className="num">{cantidad(a, orig.x)}</b>
              </button>
            );
            const pr = enLinea && m ? productoDeSup(a.id) : undefined;
            if (!pr) return fila;
            return (
              <div key={a.id} className="opt-compra">
                {fila}
                <div className="opt-links">
                  <a href={linkAmazon(pr, m!)} target="_blank" rel="sponsored noopener">🛒 Amazon</a>
                  {pais === "MX" && pr.ml && <a className="ml" href={linkML(pr)} target="_blank" rel="sponsored noopener">🛒 Mercado Libre</a>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Versión corta para "Mi semana": nombre y cantidad de cada ingrediente, con los cambios de la paciente. */
export function resumenIngredientes(m: Comida, slot: (j: number) => string, hechos: Record<string, Ingrediente>) {
  return ingredientesCon(m.ingredientes ?? [], slot, hechos).map((c) => `${c.n} (${cantidad(c, c.x)})`).join(" · ");
}

/** Platillos que le gustan (1) o no (-1): se guardan en su teléfono y, si ya entró con su cuenta, también para que Cecy los vea. */
export function useGustos(pid: string, remoto: boolean) {
  const key = `gustos-${pid}`;
  const [v, setV] = useState<Record<string, 1 | -1>>({});
  useEffect(() => {
    let l: Record<string, 1 | -1> = {};
    try { l = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
    setV(l);
    if (!remoto) return;
    supabaseBrowser().from("gustos").select("platillo, valor").eq("patient_id", pid).then(({ data, error }) => {
      if (error || !data) return;
      const r = { ...l, ...Object.fromEntries(data.map((d) => [d.platillo as string, d.valor as 1 | -1])) };
      setV(r);
      try { localStorage.setItem(key, JSON.stringify(r)); } catch {}
    });
  }, [key, pid, remoto]);
  const votar = (platillo: string, valor: 1 | -1) =>
    setV((old) => {
      const n = { ...old };
      const quitar = old[platillo] === valor;
      if (quitar) delete n[platillo]; else n[platillo] = valor;
      try { localStorage.setItem(key, JSON.stringify(n)); } catch {}
      if (remoto) {
        const t = supabaseBrowser().from("gustos");
        (quitar ? t.delete().eq("patient_id", pid).eq("platillo", platillo) : t.upsert({ patient_id: pid, platillo, valor })).then(() => {});
      }
      return n;
    });
  return [v, votar] as const;
}
export type Gustos = ReturnType<typeof useGustos>;
