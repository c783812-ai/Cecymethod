"use client";
import { useEffect, useRef, useState } from "react";
import type { Hecha } from "@/lib/rutinaHecha";

const W = 1080, H = 1920;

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

type Semana = { corto: string; si: boolean; hoy: boolean }[];

/** Dibuja la imagen (o el video) de fondo cubriendo todo el lienzo, como "object-fit: cover". */
function cubrir(c: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, w: number, h: number) {
  if (!sw || !sh) return;
  const s = Math.max(w / sw, h / sh);
  c.drawImage(src, (w - sw * s) / 2, (h - sh * s) / 2, sw * s, sh * s);
}

/** La plantilla 1080 × 1920. Con fondo propio (foto o video) es transparente con un velo azul abajo;
 *  sin fondo lleva el degradado pastel de Cecy. */
async function plantilla(h: Hecha, semana: Semana, conFondo: boolean) {
  await document.fonts.ready;
  const { display, body } = fuentes();
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  const claro = !conFondo;
  if (conFondo) {
    const g = c.createLinearGradient(0, H * 0.45, 0, H);
    g.addColorStop(0, "rgba(29,40,73,0)"); g.addColorStop(0.45, "rgba(29,40,73,.55)"); g.addColorStop(1, "rgba(29,40,73,.92)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  } else {
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#F7C8D8"); g.addColorStop(0.55, "#ECE6FA"); g.addColorStop(1, "#E2EEFB");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.font = "260px serif"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.fillText("🎉", W / 2, 700);
  }
  const tinta = claro ? "#1D2849" : "#FFFFFF";
  const suave = claro ? "#5D6884" : "rgba(255,255,255,.85)";
  const rosa = claro ? "#C2557E" : "#F7C8D8";
  c.textAlign = "center"; c.textBaseline = "alphabetic";
  // Solo el día y la semana (Cecy quitó kilos, series y ejercicios): abajo con foto o video, al centro sin foto
  let y = claro ? 900 : 1290;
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
  // Firma
  c.fillStyle = suave; c.font = `600 38px ${body}`;
  c.fillText("@cecy.method", W / 2, H - 110);
  return cv;
}

/** Historia en imagen: su foto de fondo (o el degradado) + la plantilla. */
async function dibujar(h: Hecha, semana: Semana, foto: HTMLImageElement | null) {
  const capa = await plantilla(h, semana, !!foto);
  if (!foto) return new Promise<Blob>((ok) => capa.toBlob((b) => ok(b!), "image/jpeg", 0.92));
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  cubrir(c, foto, foto.width, foto.height, W, H);
  c.drawImage(capa, 0, 0);
  return new Promise<Blob>((ok) => cv.toBlob((b) => ok(b!), "image/jpeg", 0.92));
}

/** Máximo de segundos del video (lo que acepta una historia de Instagram). */
const MAX_SEG = 60;
const VW = 720, VH = 1280;

function formatoVideo() {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return null;
  const tipos = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return tipos.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

/** Abre el video elegido sin mostrarlo, listo para dibujarse en el lienzo. */
function abrirVideo(file: File) {
  return new Promise<HTMLVideoElement>((ok, mal) => {
    const v = document.createElement("video");
    v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto";
    v.onloadeddata = () => ok(v);
    v.onerror = () => mal(new Error("video"));
    v.src = URL.createObjectURL(file);
    v.load();
  });
}

/** Crea el MP4 completo (hasta 60 s) cuadro por cuadro con WebCodecs: archivo normal, con su duración
 *  correcta y su sonido original. Si el teléfono no puede, devuelve null y se usa grabarVideo. */
async function crearMp4(h: Hecha, semana: Semana, file: File, onAvance: (p: number) => void): Promise<Blob | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") return null;
  const mb = await import("mediabunny");
  const capa = await plantilla(h, semana, true);
  const cv = document.createElement("canvas");
  cv.width = VW; cv.height = VH;
  const c = cv.getContext("2d")!;
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  const target = new mb.BufferTarget();
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const dur = await input.computeDuration().catch(() => MAX_SEG);
  const conv = await mb.Conversion.init({
    input, output, tracks: "primary",
    trim: { start: 0, end: Math.min(dur, MAX_SEG) },
    video: {
      forceTranscode: true, frameRate: 30, quality: mb.QUALITY_HIGH,
      processedWidth: VW, processedHeight: VH,
      process: (sample) => {
        c.fillStyle = "#1D2849"; c.fillRect(0, 0, VW, VH);
        sample.drawWithFit(c, { fit: "cover" });
        c.drawImage(capa, 0, 0, VW, VH);
        return cv;
      },
    },
    audio: {},
  });
  if (!conv.isValid || conv.discardedTracks.some((d) => d.track.type === "video")) { input.dispose?.(); return null; }
  conv.onProgress = (p) => onAvance(p);
  await conv.execute();
  input.dispose?.();
  return target.buffer ? new Blob([target.buffer], { type: "video/mp4" }) : null;
}

/** Plan B: graba el video con la plantilla encima, todo dentro del teléfono (nada se sube a ningún servidor).
 *  Se llama desde el toque en "Crear mi video" para que el teléfono deje reproducir el sonido. */
async function grabarVideo(h: Hecha, semana: Semana, v: HTMLVideoElement, onAvance: (p: number) => void) {
  const tipo = formatoVideo();
  if (!tipo) throw new Error("sin-soporte");
  // Sonido del video (si lo tiene): va directo a la grabación, no a la bocina.
  // Primero el sonido, todavía dentro del toque (iPhone lo pide).
  let ac: AudioContext | null = null;
  let pistas: MediaStreamTrack[] = [];
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ac = new AC();
    const fuente = ac.createMediaElementSource(v);
    const destino = ac.createMediaStreamDestination();
    fuente.connect(destino);
    pistas = destino.stream.getAudioTracks();
    ac.resume().catch(() => {});
  } catch { v.muted = true; }
  const capa = await plantilla(h, semana, true);
  const cv = document.createElement("canvas");
  cv.width = VW; cv.height = VH;
  const c = cv.getContext("2d")!;
  const pintar = () => {
    c.fillStyle = "#1D2849"; c.fillRect(0, 0, VW, VH);
    cubrir(c, v, v.videoWidth, v.videoHeight, VW, VH);
    c.drawImage(capa, 0, 0, VW, VH);
  };
  v.currentTime = 0;
  pintar();
  const stream = cv.captureStream(30);
  pistas.forEach((t) => stream.addTrack(t));
  const rec = new MediaRecorder(stream, { mimeType: tipo, videoBitsPerSecond: 6_000_000 });
  const partes: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
  const listo = new Promise<Blob>((ok) => { rec.onstop = () => ok(new Blob(partes, { type: tipo.split(";")[0] })); });
  const dur = Math.min(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : MAX_SEG, MAX_SEG);
  try { await v.play(); } catch { v.muted = true; await v.play(); }
  rec.start(250);
  await new Promise<void>((fin) => {
    let hecho = false;
    const terminar = () => { if (hecho) return; hecho = true; v.pause(); fin(); };
    v.onended = terminar;
    const paso = () => {
      if (hecho) return;
      pintar();
      onAvance(Math.min(v.currentTime / dur, 1));
      if (v.currentTime >= dur) terminar(); else requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  });
  pintar();
  rec.stop();
  const blob = await listo;
  stream.getTracks().forEach((t) => t.stop());
  ac?.close().catch(() => {});
  return blob;
}



/** Compartir en historias: elige foto o video (opcional), ve el resultado y lo comparte o lo guarda. */
export function CompartirHistoria({ h, semana }: { h: Hecha; semana: Semana }) {
  const [img, setImg] = useState<{ file: File; url: string; video: boolean } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [vid, setVid] = useState<{ v: HTMLVideoElement; file: File } | null>(null);
  const [avance, setAvance] = useState<number | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const inputVideo = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (img) URL.revokeObjectURL(img.url); }, [img]);
  useEffect(() => () => { if (vid) URL.revokeObjectURL(vid.v.src); }, [vid]);
  const nombre = `rutina-${h.dia.replace(/\s+/g, "-").toLowerCase()}`;
  const hacer = async (foto: File | null) => {
    setCargando(true); setError(""); setVid(null);
    try {
      const blob = await dibujar(h, semana, foto ? await cargar(foto) : null);
      const file = new File([blob], `${nombre}.jpg`, { type: "image/jpeg" });
      setImg({ file, url: URL.createObjectURL(blob), video: false });
    } catch { setError("No pudimos abrir esa foto. Prueba con otra."); }
    setCargando(false);
  };
  const elegirVideo = async (f: File) => {
    setError(""); setImg(null);
    if (!formatoVideo() && typeof VideoEncoder === "undefined") { setError("Tu teléfono no permite crear videos desde la app. Usa la opción con foto. 💗"); return; }
    setCargando(true);
    try { setVid({ v: await abrirVideo(f), file: f }); } catch { setError("No pudimos abrir ese video. Prueba con otro."); }
    setCargando(false);
  };
  const crearVideo = async () => {
    if (!vid) return;
    setAvance(0); setError("");
    try {
      let blob: Blob | null = null;
      try { blob = await crearMp4(h, semana, vid.file, setAvance); } catch { blob = null; }
      if (!blob) blob = await grabarVideo(h, semana, vid.v, setAvance);
      const mp4 = blob.type.includes("mp4");
      const file = new File([blob], `${nombre}.${mp4 ? "mp4" : "webm"}`, { type: mp4 ? "video/mp4" : "video/webm" });
      setImg({ file, url: URL.createObjectURL(blob), video: true });
      setVid(null);
    } catch { setError("No se pudo crear el video en este teléfono. Prueba con foto. 💗"); }
    setAvance(null);
  };
  const compartir = async () => {
    if (!img) return;
    try {
      if (navigator.canShare?.({ files: [img.file] })) { await navigator.share({ files: [img.file] }); return; }
    } catch (e) { if ((e as Error).name === "AbortError") return; }
    const a = document.createElement("a"); a.href = img.url; a.download = img.file.name; a.click();
  };
  const ocupado = cargando || avance !== null;
  return (
    <div className="historia">
      <h4>Compártelo en tus historias</h4>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) hacer(f); e.target.value = ""; }} />
      <input ref={inputVideo} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) elegirVideo(f); e.target.value = ""; }} />
      <div className="fel-3">
        <button type="button" className="fel-btn dos" onClick={() => input.current?.click()} disabled={ocupado}><span>📷</span>Con mi foto</button>
        <button type="button" className="fel-btn dos" onClick={() => inputVideo.current?.click()} disabled={ocupado}><span>🎬</span>Con mi video</button>
        <button type="button" className="fel-btn dos" onClick={() => hacer(null)} disabled={ocupado}><span>✨</span>Sin foto</button>
      </div>
      {cargando && <p className="note" style={{ textAlign: "center", margin: 0 }}>Preparando…</p>}
      {error && <p className="note" style={{ textAlign: "center", margin: 0 }}>{error}</p>}
      {vid && (
        <>
          {avance === null ? (
            <button type="button" className="fel-btn rosa" onClick={crearVideo}>🎬 Crear mi video</button>
          ) : (
            <div className="historia-avance" role="progressbar" aria-valuenow={Math.round(avance * 100)}>
              <i style={{ width: `${Math.round(avance * 100)}%` }} />
            </div>
          )}
          <p className="note" style={{ textAlign: "center", margin: 0 }}>
            {avance === null
              ? `Usamos tu video completo (hasta ${MAX_SEG} segundos). Tarda unos segundos, no cierres la app.`
              : "Creando tu video… no cierres la app."}
          </p>
        </>
      )}
      {img && (
        <>
          {img.video
            ? <video src={img.url} className="historia-img" autoPlay loop muted playsInline />
            /* eslint-disable-next-line @next/next/no-img-element */
            : <img src={img.url} alt="Tu imagen para historias" className="historia-img" />}
          <button type="button" className="fel-btn rosa" onClick={compartir}>{img.video ? "Compartir video" : "Compartir imagen"}</button>
          <p className="note" style={{ textAlign: "center", margin: 0 }}>Elige Instagram o WhatsApp. Si no aparece, se guarda en tu galería para subirlo.</p>
        </>
      )}
    </div>
  );
}
