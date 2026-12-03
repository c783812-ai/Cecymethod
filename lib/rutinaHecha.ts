/** Los días que terminó su rutina se guardan junto a sus pesos (tabla cargas, con este "ejercicio" especial), así Cecy los ve sin SQL nuevo. */
export const RUTINA_HECHA = "__rutina__";
export type Hecha = { u: "kg" | "lb"; s: []; dia: string; titulo?: string; rec?: Record_[]; ej: number; de: number; series: number; total: number };
export type Record_ = { e: string; p: number; antes: number; u: "kg" | "lb" };
