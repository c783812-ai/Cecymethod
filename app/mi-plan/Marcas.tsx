"use client";
import { useEffect, useState } from "react";
import { BANDERA, PAIS } from "@/lib/alimentos";
import { marcasPara } from "@/lib/marcas";
import { useAjustesApp } from "./guardado";

/** "Marcas que sí": productos que pasan las reglas del escáner, por país. Cerrado al inicio para no ocupar espacio. */
export default function Marcas() {
  const [aj, setAj] = useAjustesApp();
  const [pais, setPais] = useState("");
  useEffect(() => { setPais(aj.pais ?? ""); }, [aj.pais]);
  const elegir = (c: string) => { setPais(c); setAj("pais", c); };
  const cats = marcasPara(pais);
  return (
    <details className="card marcas-card">
      <summary><span>✅ Marcas que sí te recomiendo</span><span aria-hidden>▾</span></summary>
      <p className="note" style={{ margin: "6px 0" }}>Pasan mis reglas: sin azúcar añadida, sin edulcorantes y sin aditivos dañinos. Las recetas cambian, así que revisa que la etiqueta diga lo mismo.</p>
      <div className="paises" role="group" aria-label="Dónde vives">
        <button aria-pressed={!pais} onClick={() => elegir("")}>Todos</button>
        {Object.keys(BANDERA).map((c) => <button key={c} aria-pressed={pais === c} onClick={() => elegir(c)}>{BANDERA[c]} {PAIS[c]}</button>)}
      </div>
      {cats.map((c) => (
        <div key={c.cat} className="marcas-cat">
          <h5>{c.ic} {c.cat}</h5>
          {c.xs.map((m) => (
            <div key={m.n} className="marcas-row">
              <span>{m.n}<br /><small>Etiqueta: {m.ing}</small></span>
            </div>
          ))}
        </div>
      ))}
    </details>
  );
}
