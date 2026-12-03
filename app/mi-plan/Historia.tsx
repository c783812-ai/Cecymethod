"use client";
import { useEffect, useRef, useState } from "react";
import type { Hecha } from "@/lib/rutinaHecha";

const W = 1080, H = 1920;
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

function fuentes() {
  const css = getComputedStyle(document.documentElement);
  const f = (v: string, x: string) => (css.getPropertyValue(v).trim() || x);
  return { display: f("--font-outfit", "system-ui, sans-serif"), body: f("--font-dmsans", "system-ui, sans-serif") };
}

function cargar(file: File) {
  return new Promise<HTMLImageElement>((ok, mal) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = mal;
    img.src = url;
  });
}

function caja(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
}

/** Dibuja la historia 1080 × 1920: con su foto de fondo o con el degradado pastel de Cecy. */
async function dibujar(h: Hecha, semana: { corto: string; si: boolean; hoy: boolean }[], foto: HTMLImageElement | null) {
  await document.fonts.ready;
  const { display, body } = fuentes();
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  const claro = !foto;
  if (foto) {
    const s = Math.max(W / foto.width, H / foto.height);
    const w = foto.width * s, hh = foto.height * s;
    c.drawImage(foto, (W - w) / 2, (H - hh) / 2, w, hh);
    const g = c.createLinearGradient(0, H * 0.3, 0, H);
    g.addColorStop(0, "rgba(29,40,73,0)"); g.addColorStop(0.45, "rgba(29,40,73,.55)"); g.addColorStop(1, "rgba(29,40,73,.92)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  } else {
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#F7C8D8"); g.addColorStop(0.55, "#ECE6FA"); g.addColorStop(1, "#E2EEFB");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.font = "260px serif"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.fillText("🎉", W / 2, 560);
  }
  const tinta = claro ? "#1D2849" : "#FFFFFF";
  const suave = claro ? "#5D6884" : "rgba(255,255,255,.85)";
  const rosa = claro ? "#C2557E" : "#F7C8D8";
  c.textAlign = "center"; c.textBaseline = "alphabetic";
  // Bloque de texto: abajo con foto, al centro sin foto
  let y = claro ? 760 : 1010;
  c.fillStyle = suave; c.font = `600 44px ${body}`;
  c.fillText("RUTINA TERMINADA", W / 2, y);
  y += 130; c.fillStyle = tinta; c.font = `800 128px ${display}`;
  c.fillText(h.dia, W / 2, y);
  if (h.titulo) { y += 80; c.fillStyle = rosa; c.font = `700 62px ${display}`; c.fillText(h.titulo, W / 2, y); }
  // Semana
  y += 80;
  const paso = 128, x0 = W / 2 - paso * 3;
  semana.forEach((d, i) => {
    const x = x0 + i * paso;
    c.fillStyle = suave; c.font = `${d.hoy ? 700 : 500} 32px ${body}`;
    c.fillText(d.corto, x, y + 40);
    c.beginPath(); c.arc(x, y + 100, 40, 0, Math.PI * 2);
    c.fillStyle = d.si ? (claro ? "#C2557E" : "#F7C8D8") : (claro ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.18)");
    c.fill();
    c.fillStyle = d.si ? (claro ? "#FFFFFF" : "#1D2849") : (claro ? "#A9B1C4" : "rgba(255,255,255,.6)");
    c.font = `700 40px ${body}`;
    c.fillText(d.si ? "✓" : "·", x, y + 114);
  });
  // Tarjetas de números
  y += 190;
  const datos: [string, string][] = [["Ejercicios", String(h.ej)], ...(h.total ? [["Peso levantado", `${fmt(h.total)} ${h.u}`] as [string, string]] : []), ...(h.series ? [["Series", String(h.series)] as [string, string]] : [])];
  const gap = 24, cw = (W - 120 - gap * (datos.length - 1)) / datos.length;
  datos.forEach(([t, v], i) => {
    const x = 60 + i * (cw + gap);
    caja(c, x, y, cw, 210, 44);
    c.fillStyle = claro ? "rgba(255,255,255,.82)" : "rgba(255,255,255,.16)"; c.fill();
    c.fillStyle = suave; c.font = `500 34px ${body}`;
    c.fillText(t, x + cw / 2, y + 72);
    c.fillStyle = claro ? "#C2557E" : "#FFFFFF"; c.font = `800 ${datos.length > 2 && v.length > 7 ? 54 : 66}px ${display}`;
    c.fillText(v, x + cw / 2, y + 160);
  });
  // Récord
  if (h.rec?.length) {
    const r = h.rec[0];
    y += 290;
    c.fillStyle = claro ? "#C2557E" : "#F7C8D8"; c.font = `800 52px ${display}`;
    c.fillText(h.rec.length === 1 ? "🏆 ¡Nuevo récord!" : `🏆 ¡${h.rec.length} récords nuevos!`, W / 2, y);
    y += 70; c.fillStyle = tinta; c.font = `600 44px ${body}`;
    let t = `${r.e}: ${fmt(r.p)} ${r.u}`;
    while (c.measureText(t).width > W - 140 && t.length > 10) t = t.slice(0, -2);
    c.fillText(t, W / 2, y);
  }
  // Firma
  c.fillStyle = suave; c.font = `600 38px ${body}`;
  c.fillText("@cecy.method", W / 2, H - 110);
  return new Promise<Blob>((ok) => cv.toBlob((b) => ok(b!), "image/jpeg", 0.92));
}

/** Compartir en historias: elige foto (opcional), ve la imagen y la comparte o la guarda. */
export function CompartirHistoria({ h, semana }: { h: Hecha; semana: { corto: string; si: boolean; hoy: boolean }[] }) {
  const [img, setImg] = useState<{ file: File; url: string } | null>(null);
  const [cargando, setCargando] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (img) URL.revokeObjectURL(img.url); }, [img]);
  const hacer = async (foto: File | null) => {
    setCargando(true);
    try {
      const blob = await dibujar(h, semana, foto ? await cargar(foto) : null);
      const file = new File([blob], `rutina-${h.dia.replace(/\s+/g, "-").toLowerCase()}.jpg`, { type: "image/jpeg" });
      setImg({ file, url: URL.createObjectURL(blob) });
    } catch { /* foto que no se pudo abrir */ }
    setCargando(false);
  };
  const compartir = async () => {
    if (!img) return;
    try {
      if (navigator.canShare?.({ files: [img.file] })) { await navigator.share({ files: [img.file] }); return; }
    } catch (e) { if ((e as Error).name === "AbortError") return; }
    const a = document.createElement("a"); a.href = img.url; a.download = img.file.name; a.click();
  };
  return (
    <div className="historia">
      <h4>Compártelo en tus historias</h4>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) hacer(f); e.target.value = ""; }} />
      <div className="fel-2">
        <button type="button" className="fel-btn dos" onClick={() => input.current?.click()} disabled={cargando}>📷 Con mi foto</button>
        <button type="button" className="fel-btn dos" onClick={() => hacer(null)} disabled={cargando}>✨ Sin foto</button>
      </div>
      {cargando && <p className="note" style={{ textAlign: "center", margin: 0 }}>Preparando tu imagen…</p>}
      {img && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.url} alt="Tu imagen para historias" className="historia-img" />
          <button type="button" className="fel-btn rosa" onClick={compartir}>Compartir imagen</button>
          <p className="note" style={{ textAlign: "center", margin: 0 }}>Elige Instagram o WhatsApp. Si no aparece, se guarda en tu galería para subirla.</p>
        </>
      )}
    </div>
  );
}
