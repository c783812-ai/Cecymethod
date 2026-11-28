"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { buscarProducto, calificar, calificarTexto, limpiarTextoEtiqueta, nombreProducto, type ProductoOFF, type Resultado } from "@/lib/escaner";
import { idiomasPara, leerFoto } from "@/lib/ocr";
import { useAjustesApp } from "./guardado";
import { useAjustes } from "@/lib/paciente";
import { sugerencias } from "@/lib/marcas";
import { explicaciones } from "@/lib/ingredientes";
import { supabaseBrowser } from "@/lib/supabase/client";

type Visto = { code: string; nombre: string; marca?: string; score: number; nivel: Resultado["nivel"] };
const HIST = "escaner-historial";

const FAV = "escaner-favoritos";
function leerHist(clave = HIST): Visto[] {
  try { return JSON.parse(localStorage.getItem(clave) || "[]"); } catch { return []; }
}
const leerFav = () => leerHist(FAV);

/** Tarjeta del escáner arriba de la lista del súper. */
export default function Escaner() {
  const [abierto, setAbierto] = useState(false);
  const [hist, setHist] = useState<Visto[]>([]);
  const [favs, setFavs] = useState<Visto[]>([]);
  const [codigoInicial, setCodigoInicial] = useState<string | null>(null);
  useEffect(() => { setHist(leerHist()); setFavs(leerFav()); }, [abierto]);
  const fila = (h: Visto) => (
    <button key={h.code} className="escaner-hrow" onClick={() => { setCodigoInicial(h.code); setAbierto(true); }}>
      <span className={`escaner-mini n-${h.nivel}`}>{h.score}</span>
      <span className="nm">{h.nombre}{h.marca ? <small> · {h.marca}</small> : null}</span>
    </button>
  );
  return (
    <>
      <div className="card escaner-card">
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div className="escaner-ic" aria-hidden>📷</div>
          <div style={{ flex: 1 }}>
            <h4 style={{ margin: 0, fontSize: 16 }}>¿Vale la pena este producto?</h4>
            <p className="note" style={{ margin: "2px 0 0" }}>Escanea el código de barras en el súper y te digo si te conviene y por qué.</p>
          </div>
        </div>
        <button className="btn primary" style={{ width: "100%", marginTop: 10 }} onClick={() => { setCodigoInicial(null); setAbierto(true); }}>Escanear un producto</button>
        {favs.length > 0 && (
          <div className="escaner-hist">
            <div className="eyebrow" style={{ marginTop: 10 }}>❤ Mis favoritos del súper</div>
            {favs.map(fila)}
          </div>
        )}
        {hist.filter((h) => !favs.some((f) => f.code === h.code)).length > 0 && (
          <div className="escaner-hist">
            <div className="eyebrow" style={{ marginTop: 10 }}>Lo último que escaneaste</div>
            {hist.filter((h) => !favs.some((f) => f.code === h.code)).slice(0, 4).map(fila)}
          </div>
        )}
      </div>
      {abierto && <Hoja onClose={() => setAbierto(false)} codigoInicial={codigoInicial} />}
    </>
  );
}

export type Estado = { k: "camara" } | { k: "buscando"; code: string } | { k: "listo"; p: ProductoOFF; r: Resultado; foto?: boolean } | { k: "noesta"; code: string } | { k: "error"; code: string }
  | { k: "leyendo"; x: number; paso: string } | { k: "revisar"; texto: string } | { k: "fotoerror" };

export function Hoja({ onClose, codigoInicial, demo, demoPrevio }: { onClose: () => void; codigoInicial: string | null; demo?: Estado; demoPrevio?: { p: ProductoOFF; r: Resultado } }) {
  const { evitar } = useAjustes();
  const [aj] = useAjustesApp();
  const [st, setSt] = useState<Estado>(demo ?? { k: "camara" });
  const [manual, setManual] = useState("");
  const [previo, setPrevio] = useState<{ p: ProductoOFF; r: Resultado } | null>(demoPrevio ?? null); // para comparar dos productos
  const [camErr, setCamErr] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  // Plan B: foto de la lista de ingredientes, leída en el teléfono.
  const conFoto = async (f: File | undefined) => {
    if (!f) return;
    parar();
    setSt({ k: "leyendo", x: 0, paso: "Preparando la foto" });
    try {
      const crudo = await leerFoto(f, idiomasPara(aj.pais), (x, paso) => setSt({ k: "leyendo", x, paso }));
      setSt({ k: "revisar", texto: limpiarTextoEtiqueta(crudo) });
    } catch { setSt({ k: "fotoerror" }); }
  };
  const calificarFoto = (texto: string) => {
    const t = texto.trim();
    const r = calificarTexto(t, evitar?.grupos ?? [], evitar?.otros ?? []);
    setSt({ k: "listo", p: { product_name: "Producto de tu foto", ingredients_text: t }, r, foto: true });
  };
  const botonFoto = (txt = "📸 Tomar foto de los ingredientes", primario = true) => (
    <label className={`btn ${primario ? "primary " : ""}escaner-fotobtn`}>
      {txt}
      <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { conFoto(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
  );

  const parar = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };

  const consultar = useCallback(async (code: string) => {
    parar();
    setSt({ k: "buscando", code });
    try { navigator.vibrate?.(60); } catch {}
    try {
      const p = await buscarProducto(code);
      if (!p) return setSt({ k: "noesta", code });
      const r = calificar(p, evitar?.grupos ?? [], evitar?.otros ?? []);
      setSt({ k: "listo", p, r });
      // Los que salen bien se anotan (sin datos de la paciente) para que Cecy los agregue a la lista de alimentos.
      if (r.score >= 75 && p.code) {
        try {
          supabaseBrowser().rpc("registrar_producto", { p_codigo: p.code, p_nombre: nombreProducto(p), p_marca: p.brands?.split(",")[0]?.trim() ?? null, p_cantidad: p.quantity ?? null, p_pais: aj.pais || null, p_score: r.score, p_nova: p.nova_group ?? null, p_ingredientes: p.ingredients_text_es || p.ingredients_text || null, p_imagen: p.image_front_small_url ?? null }).then(() => {}, () => {});
        } catch {}
      }
      if (r.nivel !== "sin-datos") {
        const v: Visto = { code: p.code ?? code, nombre: nombreProducto(p), marca: p.brands?.split(",")[0]?.trim(), score: r.score, nivel: r.nivel };
        try { localStorage.setItem(HIST, JSON.stringify([v, ...leerHist().filter((x) => x.code !== v.code)].slice(0, 12))); } catch {}
      }
    } catch { setSt({ k: "error", code }); }
  }, [evitar, aj.pais]);

  useEffect(() => { if (codigoInicial) consultar(codigoInicial); }, [codigoInicial, consultar]);

  // Cámara + lector: el nativo del teléfono si existe (Android), si no el de respaldo (iPhone).
  useEffect(() => {
    if (st.k !== "camara") return;
    let vivo = true, timer = 0;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (!vivo) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play().catch(() => {});
        type Det = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
        const formatos = ["ean_13", "ean_8", "upc_a", "upc_e"];
        let det: Det;
        const Nativo = (globalThis as unknown as { BarcodeDetector?: { new (o: object): Det; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
        const soporta = Nativo?.getSupportedFormats ? (await Nativo.getSupportedFormats().catch((): string[] => [])).includes("ean_13") : false;
        if (Nativo && soporta) det = new Nativo({ formats: formatos });
        else { const m = await import("barcode-detector/ponyfill"); det = new m.BarcodeDetector({ formats: formatos as never[] }) as unknown as Det; }
        let ultimo = "", veces = 0;
        const paso = async () => {
          if (!vivo) return;
          if (v.readyState >= 2) {
            const r = await det.detect(v).catch(() => []);
            const code = r[0]?.rawValue;
            // Pedimos dos lecturas iguales seguidas para no equivocarnos de código.
            if (code) { veces = code === ultimo ? veces + 1 : 1; ultimo = code; if (veces >= 2) { consultar(code); return; } }
          }
          timer = window.setTimeout(paso, 180);
        };
        paso();
      } catch (e) {
        const msg = e instanceof Error && /Permission|NotAllowed/i.test(e.name + e.message) ? "Para escanear, permite el uso de la cámara en tu navegador." : "No pudimos abrir la cámara. Escribe los números del código de barras.";
        if (vivo) setCamErr(msg);
      }
    })();
    return () => { vivo = false; clearTimeout(timer); parar(); };
  }, [st.k, consultar]);

  useEffect(() => () => parar(), []);

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet escaner-sheet" role="dialog" aria-modal="true" aria-label="Escanear producto" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <div className="eyebrow">📷 Escáner del súper</div>
            <h3>{st.k === "listo" ? (previo ? "¿Cuál te conviene más?" : "Esto es lo que encontré") : previo && st.k === "camara" ? "Escanea el segundo producto" : st.k === "leyendo" || st.k === "revisar" || st.k === "fotoerror" ? "Ingredientes de tu foto" : "Apunta al código de barras"}</h3>
          </div>
          <button className="btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>
        <div className="sheet-list" style={{ paddingTop: 8 }}>
          {st.k === "camara" && (
            <>
              {!camErr ? (
                <div className="escaner-video">
                  <video ref={video} playsInline muted />
                  <div className="escaner-marco" aria-hidden />
                </div>
              ) : <div className="locked">{camErr}</div>}
              <form className="escaner-manual" onSubmit={(e) => { e.preventDefault(); if (manual.replace(/\D/g, "").length >= 8) consultar(manual); }}>
                <input inputMode="numeric" placeholder="O escribe los números del código" value={manual} onChange={(e) => setManual(e.target.value)} />
                <button className="btn" type="submit">Buscar</button>
              </form>
              <p className="note" style={{ margin: 0, textAlign: "center" }}>¿No tiene código o no lo encuentro?</p>
              {botonFoto()}
            </>
          )}
          {st.k === "buscando" && <div className="locked">Buscando el producto {st.code}…</div>}
          {st.k === "noesta" && (
            <>
              <div className="locked">No encontré el código {st.code}. Tómale foto a la lista de ingredientes y yo la leo.</div>
              <FotoTips />
              {botonFoto()}
              <button className="btn" onClick={() => setSt({ k: "camara" })}>Escanear otro</button>
            </>
          )}
          {st.k === "error" && (
            <>
              <div className="locked">No me pude conectar. Revisa tu internet e inténtalo otra vez.</div>
              <button className="btn primary" onClick={() => consultar(st.code)}>Reintentar</button>
            </>
          )}
          {st.k === "leyendo" && (
            <div className="card" style={{ padding: 14, margin: 0 }}>
              <b>{st.paso}…</b>
              <div className="escaner-bar escaner-prog"><i style={{ width: `${Math.round(st.x * 100)}%` }} /></div>
            </div>
          )}
          {st.k === "revisar" && <Revisar texto={st.texto} ok={calificarFoto} otra={botonFoto("📸 Tomar otra foto", false)} />}
          {st.k === "fotoerror" && (
            <>
              <div className="locked">No pude leer la foto. Revisa tu internet (la primera vez descarga el lector) y vuelve a intentarlo.</div>
              {botonFoto("📸 Intentar otra vez")}
            </>
          )}
          {st.k === "listo" && previo && <Comparar a={previo} b={{ p: st.p, r: st.r }} />}
          {st.k === "listo" && <Ficha p={st.p} r={st.r} foto={st.foto} otro={() => { setPrevio(null); setSt({ k: "camara" }); }}
            comparar={!previo && st.r.nivel !== "sin-datos" ? () => { setPrevio({ p: st.p, r: st.r }); setSt({ k: "camara" }); } : undefined} />}
          {st.k === "listo" && st.r.nivel === "sin-datos" && <><FotoTips />{botonFoto()}</>}
        </div>
      </div>
    </div>
  );
}

export function Ficha({ p, r, otro, foto, comparar }: { p: ProductoOFF; r: Resultado; otro: () => void; foto?: boolean; comparar?: () => void }) {
  const img = p.image_front_small_url || p.image_front_url;
  const ing = p.ingredients_text_es || p.ingredients_text;
  const [aj] = useAjustesApp();
  const [fav, setFav] = useState(false);
  useEffect(() => { setFav(!!p.code && leerFav().some((f) => f.code === p.code)); }, [p.code]);
  const toggleFav = () => {
    if (!p.code) return;
    const v: Visto = { code: p.code, nombre: nombreProducto(p), marca: p.brands?.split(",")[0]?.trim(), score: r.score, nivel: r.nivel };
    const lista = leerFav().filter((f) => f.code !== p.code);
    try { localStorage.setItem(FAV, JSON.stringify(fav ? lista : [v, ...lista].slice(0, 30))); } catch {}
    setFav(!fav);
  };
  const malo = r.nivel === "aveces" || r.nivel === "no";
  const sug = malo ? sugerencias([...(p.categories_tags ?? []), nombreProducto(p)].join(" "), aj.pais ?? "") : null;
  return (
    <>
      <div className="escaner-prod">
        {img ? <img src={img} alt="" /> : <div className="escaner-noimg">{foto ? "📸" : "🛒"}</div>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{nombreProducto(p)}</b>
          <div className="note" style={{ margin: 0 }}>{[p.brands?.split(",")[0], p.quantity].filter(Boolean).join(" · ")}</div>
        </div>
        {p.code && r.nivel !== "sin-datos" && (
          <button className={`escaner-fav ${fav ? "on" : ""}`} onClick={toggleFav} aria-pressed={fav} aria-label={fav ? "Quitar de favoritos" : "Guardar en favoritos"}>{fav ? "❤️" : "🤍"}</button>
        )}
      </div>
      {r.avisos.length > 0 && <div className="escaner-aviso">⚠️ Ojo: contiene {r.avisos.join(", ").toLowerCase()}, que Cecy te pidió evitar{r.score >= 75 ? ", aunque salga bien calificado" : ""}.</div>}
      {r.nivel === "sin-datos" ? (
        <>
          <div className="locked">Este producto todavía no tiene ingredientes en la base de datos. Tómale foto a la lista de ingredientes y yo la leo.</div>
        </>
      ) : (
        <>
          <div className={`escaner-score n-${r.nivel}`}>
            <div className="escaner-num"><b>{r.score}</b><span>/100</span></div>
            <div>
              <div className="escaner-tit">{r.titulo}</div>
              <div className="escaner-bar"><i style={{ width: `${r.score}%` }} /></div>
            </div>
          </div>
          {r.malos.length > 0 && (
            <div className="escaner-lista">
              {r.malos.map((m) => (
                <details key={m.t} className="escaner-item malo">
                  <summary><span>↓ {m.t}</span>{m.menos ? <small>−{m.menos}</small> : null}</summary>
                  {m.d && <p>{m.d}</p>}
                </details>
              ))}
            </div>
          )}
          {r.buenos.length > 0 && (
            <div className="escaner-lista">
              {r.buenos.map((m) => <div key={m.t} className="escaner-item bueno"><span>↑ {m.t}</span></div>)}
            </div>
          )}
          {sug && (
            <div className="escaner-sug">
              <b>💡 Te sugiero mejor</b>
              {sug.xs.map((m) => <div key={m.n} className="escaner-sugrow">{sug.cat.ic} {m.n}<small>Etiqueta: {m.ing}</small></div>)}
            </div>
          )}
          {ing && (
            <details className="escaner-ing">
              <summary>Ver ingredientes</summary>
              <p>{ing}</p>
            </details>
          )}
          {ing && explicaciones(ing).length > 0 && (
            <div className="escaner-que">
              <b>¿Qué es esto? Toca para saber</b>
              {explicaciones(ing).map((e) => (
                <details key={e.n} className={e.malo ? "malo" : ""}>
                  <summary>{e.malo ? "⚠️" : "ℹ️"} {e.n}</summary>
                  <p>{e.d}</p>
                </details>
              ))}
            </div>
          )}
          {foto ? <p className="note" style={{ margin: 0 }}>Calificado con la foto de los ingredientes. Sin la tabla nutrimental no puedo revisar cuánta azúcar, sal o grasa trae.</p>
            : r.pocosDatos && <p className="note" style={{ margin: 0 }}>Faltan los ingredientes de este producto; la calificación es aproximada.</p>}
        </>
      )}
      <button className="btn primary" onClick={otro}>Escanear otro</button>
      {comparar && <button className="btn" onClick={comparar}>⚖️ Comparar con otro producto</button>}
      {!foto && <p className="note" style={{ margin: "0 0 4px", fontSize: 12 }}>Datos de Open Food Facts, una base abierta que llenan personas de todo el mundo. Revisa siempre la etiqueta.</p>}
    </>
  );
}

function FotoTips() {
  return (
    <ul className="escaner-ul note" style={{ margin: 0 }}>
      <li>Que se vea solo la lista de ingredientes, derecha y de cerca.</li>
      <li>Con buena luz y sin brillos del empaque.</li>
    </ul>
  );
}

/** La paciente ve lo que se leyó y puede corregirlo antes de calificar. */
function Revisar({ texto, ok, otra }: { texto: string; ok: (t: string) => void; otra: React.ReactNode }) {
  const [t, setT] = useState(texto);
  const corto = t.replace(/[^\p{L}]/gu, "").length < 12;
  return (
    <>
      <p className="note" style={{ margin: 0 }}>Esto leí. Revisa que esté bien y corrige si alguna palabra salió rara.</p>
      <textarea id="escaner-texto" className="escaner-texto" value={t} onChange={(e) => setT(e.target.value)} rows={7} />
      {corto && <div className="locked">Casi no se leyó nada. Toma otra foto más de cerca y con buena luz.</div>}
      <button className="btn primary" disabled={corto} onClick={() => ok(t)}>Calificar</button>
      {otra}
    </>
  );
}

/** Dos productos lado a lado y cuál conviene más. */
function Comparar({ a, b }: { a: { p: ProductoOFF; r: Resultado }; b: { p: ProductoOFF; r: Resultado } }) {
  const dif = a.r.score - b.r.score;
  const gana = Math.abs(dif) < 5 ? null : dif > 0 ? a : b;
  const pierde = gana === a ? b : a;
  // La razón: lo que tiene el que pierde y el otro no
  const razones = gana ? pierde.r.malos.filter((m) => !gana.r.malos.some((x) => x.t === m.t)).slice(0, 2).map((m) => (m.t === "Ultraprocesado" ? "es ultraprocesado" : m.t.startsWith("Refresco") ? "es refresco" : `tiene ${m.t.toLowerCase()}`)) : [];
  const col = (x: { p: ProductoOFF; r: Resultado }) => (
    <div className={`escaner-cmp-col ${gana === x ? "gana" : ""}`}>
      <span className={`escaner-mini n-${x.r.nivel}`}>{x.r.score}</span>
      <b>{nombreProducto(x.p)}</b>
      {gana === x && <small>✓ Mejor opción</small>}
    </div>
  );
  return (
    <div className="escaner-cmp">
      <div className="escaner-cmp-row">{col(a)}<span className="escaner-vs">vs</span>{col(b)}</div>
      <p style={{ margin: 0, fontSize: 14.5 }}>
        {gana ? <>Mejor elige <b>{nombreProducto(gana.p)}</b>{razones.length ? <>. El otro {razones.join(" y ")}.</> : "."}</> : "Los dos salen casi igual; elige el que te guste más o el que tenga menos ingredientes."}
      </p>
    </div>
  );
}
