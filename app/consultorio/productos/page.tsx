import { requireNutri } from "@/lib/auth";
import { BANDERA, PAIS } from "@/lib/alimentos";
import { marcarAgregado } from "./actions";

export const metadata = { title: "Productos del súper · Cecy" };

type Prod = { codigo: string; nombre: string; marca: string | null; cantidad: string | null; pais: string | null; score: number; nova: number | null; ingredientes: string | null; imagen: string | null; veces: number; ultima: string; agregado: boolean };

/** Productos que salieron bien (75+) en el escáner de tus pacientes, para agregarlos a la lista de alimentos. Sin datos de quién los escaneó. */
export default async function Productos() {
  const { sb } = await requireNutri();
  const { data, error } = await sb.from("productos_buenos").select("*").order("agregado").order("veces", { ascending: false }).order("ultima", { ascending: false }).limit(300);
  const xs = (data ?? []) as Prod[];
  return (
    <section className="main" style={{ maxWidth: 900, margin: "0 auto", width: "100%" }}>
      <div className="phead">
        <div>
          <div className="eyebrow">Escáner del súper</div>
          <h1>Productos que salieron bien</h1>
          <div className="meta">Lo que tus pacientes escanearon con 75 o más. No se guarda quién lo escaneó. Cuando agregues uno a la lista de alimentos, márcalo.</div>
        </div>
      </div>
      {error && <div className="locked">Falta crear la tabla en Supabase (migración 0011_productos_buenos.sql).</div>}
      {!error && !xs.length && <div className="locked">Todavía no hay productos. Aparecen aquí en cuanto tus pacientes escaneen algo que salga bien.</div>}
      <div style={{ display: "grid", gap: 10 }}>
        {xs.map((p) => (
          <div key={p.codigo} className="card prodbueno" style={{ opacity: p.agregado ? 0.55 : 1 }}>
            {p.imagen ? <img src={p.imagen} alt="" /> : <div className="escaner-noimg">🛒</div>}
            <div style={{ minWidth: 0 }}>
              <b>{p.nombre}</b> <span className="escaner-mini n-bueno" style={{ display: "inline-grid", width: "auto", padding: "0 8px" }}>{p.score}</span>
              <div className="note" style={{ margin: 0 }}>{[p.marca, p.cantidad, p.pais ? `${BANDERA[p.pais] ?? ""} ${PAIS[p.pais] ?? p.pais}` : null, `${p.veces} ${p.veces === 1 ? "vez" : "veces"}`, `código ${p.codigo}`].filter(Boolean).join(" · ")}</div>
              {p.ingredientes && <details><summary className="note" style={{ cursor: "pointer" }}>Ingredientes</summary><p style={{ margin: "4px 0 0", fontSize: 14 }}>{p.ingredientes}</p></details>}
            </div>
            <form action={marcarAgregado.bind(null, p.codigo, !p.agregado)}>
              <button className="btn" style={{ whiteSpace: "nowrap" }}>{p.agregado ? "✓ Agregado" : "Ya lo agregué"}</button>
            </form>
          </div>
        ))}
      </div>
    </section>
  );
}
