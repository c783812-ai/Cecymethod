// Lee la foto de la lista de ingredientes en el teléfono de la paciente (Tesseract, gratis, sin servidor).
// Los idiomas se descargan la primera vez (unos 2 MB cada uno) y el navegador los guarda.

/** Idiomas a leer según dónde vive: siempre español e inglés; alemán y francés en Europa. */
export function idiomasPara(pais?: string) {
  const l = ["spa", "eng"];
  if (pais === "DE" || pais === "CH" || pais === "EU") l.push("deu");
  if (pais === "CH" || pais === "EU") l.push("fra");
  return l;
}

/** Prepara la foto para leer mejor: tamaño adecuado, gris y más contraste. */
async function preparar(file: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = url; });
    const largo = Math.max(img.naturalWidth, img.naturalHeight);
    const k = largo > 2400 ? 2400 / largo : largo < 1400 ? 1400 / largo : 1;
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    cx.drawImage(img, 0, 0, w, h);
    const d = cx.getImageData(0, 0, w, h), px = d.data;
    // Gris + estirar el contraste entre los percentiles 2 y 98
    const hist = new Uint32Array(256);
    for (let i = 0; i < px.length; i += 4) { const g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 | 0; px[i] = g; hist[g]++; }
    const total = w * h; let acc = 0, lo = 0, hi = 255;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break; } }
    acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.02) { hi = v; break; } }
    const rango = Math.max(1, hi - lo);
    for (let i = 0; i < px.length; i += 4) { const g = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / rango)); px[i] = px[i + 1] = px[i + 2] = g; }
    cx.putImageData(d, 0, 0);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}

/** Texto de la foto. `avance` va de 0 a 1. */
export async function leerFoto(file: Blob, idiomas: string[], avance?: (x: number, paso: string) => void): Promise<string> {
  avance?.(0.02, "Preparando la foto");
  const cv = await preparar(file);
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(idiomas, 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status.includes("loading") || m.status.includes("initializ")) avance?.(0.05 + m.progress * 0.35, "Preparando el lector (solo tarda la primera vez)");
      else if (m.status.includes("recogniz")) avance?.(0.4 + m.progress * 0.6, "Leyendo los ingredientes");
    },
  });
  try {
    const { data } = await worker.recognize(cv);
    return data.text;
  } finally { await worker.terminate(); }
}
