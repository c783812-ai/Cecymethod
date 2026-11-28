// Escáner del súper: le da a un producto (datos de Open Food Facts) una calificación de 0 a 100 con las reglas de Cecy.
// Reglas basadas en evidencia; cada una dice por qué en lenguaje sencillo. Todo se calcula en el teléfono de la paciente.

export type ProductoOFF = {
  code?: string;
  product_name?: string;
  product_name_es?: string;
  brands?: string;
  quantity?: string;
  image_front_small_url?: string;
  image_front_url?: string;
  nova_group?: number;
  additives_tags?: string[];
  ingredients_tags?: string[];
  ingredients_text?: string;
  ingredients_text_es?: string;
  ingredients_n?: number;
  ingredients_analysis_tags?: string[];
  allergens_tags?: string[];
  traces_tags?: string[];
  categories_tags?: string[];
  nutriments?: Record<string, number | string | undefined>;
};

export type Punto = { t: string; d?: string; menos?: number };
export type Resultado = {
  score: number;
  nivel: "excelente" | "bueno" | "aveces" | "no" | "sin-datos";
  titulo: string;
  malos: Punto[];
  buenos: Punto[];
  avisos: string[]; // lo que Cecy le pidió evitar
  pocosDatos: boolean;
};

const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Aditivos con evidencia de daño o de alerta de una agencia de salud. Puntos que se restan y por qué.
const ADITIVOS: { e: string[]; nombre: string; menos: number; d: string }[] = [
  { e: ["e171"], nombre: "Dióxido de titanio (E171)", menos: 20, d: "La EFSA dejó de considerarlo seguro en 2021 y está prohibido en la Unión Europea." },
  { e: ["e249", "e250", "e251", "e252"], nombre: "Nitritos o nitratos (E249 a E252)", menos: 20, d: "Forman nitrosaminas; las carnes procesadas con ellos son cancerígenas (grupo 1 de la OMS)." },
  { e: ["e102", "e104", "e110", "e122", "e124", "e129"], nombre: "Colorantes artificiales", menos: 10, d: "En Europa llevan aviso porque pueden afectar la atención y la actividad en niños." },
  { e: ["e150c", "e150d"], nombre: "Colorante caramelo (E150c/E150d)", menos: 5, d: "Puede contener 4-MEI, un compuesto en revisión por su posible riesgo." },
  { e: ["e320", "e321"], nombre: "Conservadores BHA o BHT (E320/E321)", menos: 10, d: "El BHA es posible cancerígeno (OMS, grupo 2B)." },
  { e: ["e466", "e433", "e435", "e436", "e471", "e472e", "e473", "e475", "e476", "e481", "e482"], nombre: "Emulsionantes", menos: 8, d: "Estudios grandes (NutriNet-Santé 2023) los relacionan con más riesgo cardiovascular y dañan la flora intestinal." },
  { e: ["e407", "e407a"], nombre: "Carragenina (E407)", menos: 8, d: "Relacionada con inflamación intestinal y, en estudios grandes, con más riesgo de diabetes tipo 2." },
  { e: ["e338", "e339", "e340", "e341", "e343", "e450", "e451", "e452"], nombre: "Fosfatos añadidos", menos: 5, d: "Se absorben casi por completo; en exceso dañan riñón y vasos sanguíneos." },
];

const ART = ["e950", "e951", "e952", "e954", "e955", "e961", "e962", "e969"]; // acesulfame, aspartame, ciclamato, sacarina, sucralosa...
const NAT = ["e960", "e960a", "e960b", "e960c", "e960d"]; // stevia y monk fruit
const POLIOLES = ["e420", "e421", "e953", "e965", "e966", "e967", "e968"]; // sorbitol, manitol, isomalt, maltitol, lactitol, xilitol, eritritol

// Azúcares añadidos (azúcares libres según la OMS), en las etiquetas de ingredientes de Open Food Facts y en texto de varios idiomas.
const AZUCAR_TAG = /^en:(sugar|cane-sugar|brown-sugar|raw-cane-sugar|white-sugar|beet-sugar|coconut-sugar|caramelised-sugar|invert-sugar|sucrose|dextrose|glucose|fructose|maltose|glucose-syrup|glucose-fructose-syrup|fructose-glucose-syrup|fructose-syrup|corn-syrup|high-fructose-corn-syrup|rice-syrup|agave-syrup|maple-syrup|date-syrup|golden-syrup|invert-sugar-syrup|sugar-syrup|syrup|honey|molasses|cane-molasses|treacle|caramel|malt-extract|barley-malt-extract|concentrated-fruit-juice|fruit-juice-concentrate|concentrated-apple-juice|concentrated-grape-juice|apple-juice-concentrate|grape-juice-concentrate)$/;
const AZUCAR_TXT = /\b(azucar|azucares|jarabe|sirope|miel|dextrosa|glucosa|fructosa|sacarosa|maltosa|melaza|piloncillo|panela|sugar|syrup|dextrose|glucose|fructose|sucrose|honey|molasses|zucker|sirup|honig|traubenzucker|sucre|sirop|miel|zucchero|sciroppo)\b/;
const SIN_AZUCAR_TXT = /sin azucar|sugar[- ]free|zuckerfrei|sans sucre/;

const UPF_TXT = /\b(aroma|aromas|saborizante|saborizantes|flavou?r(ing)?s?|arome|natural flavou?rs?|jarabe de maiz|maltodextrin[ae]?|proteina aislada|protein isolate|isolat|almidon modificado|modified starch|starke modifiziert|amidon modifie)\b/;
const HIDROGENADO = /hydrogenat|hidrogenad|gehartet|hydrogene/;

type Ctx = { tags: string[]; add: Set<string>; txt: string; cats: string[] };

function bebida(p: ProductoOFF) {
  return (p.categories_tags ?? []).some((c) => /beverages|drinks|bebidas|getranke|boissons/.test(c));
}
const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);

/** Grupos de "lo que Cecy te pidió evitar" que se pueden revisar con los alérgenos de la etiqueta. */
const ALERGENOS: Record<string, { tags: string[]; nombre: string }> = {
  gluten: { tags: ["en:gluten"], nombre: "Gluten" },
  cacahuate: { tags: ["en:peanuts"], nombre: "Cacahuate" },
  nueces: { tags: ["en:nuts"], nombre: "Nueces" },
  soya: { tags: ["en:soybeans"], nombre: "Soya" },
  huevo: { tags: ["en:eggs"], nombre: "Huevo" },
  mariscos: { tags: ["en:crustaceans", "en:molluscs"], nombre: "Mariscos" },
  pescado: { tags: ["en:fish"], nombre: "Pescado" },
  "pescado-azul": { tags: ["en:fish"], nombre: "Pescado" },
};

export function nombreProducto(p: ProductoOFF) {
  return (p.product_name_es || p.product_name || "").trim() || "Producto sin nombre";
}

/** Calificación del producto. `evitar` = grupos del plan (lib/paciente.ts EVITAR). */
export function calificar(p: ProductoOFF, evitar: string[] = []): Resultado {
  const c: Ctx = {
    tags: p.ingredients_tags ?? [],
    add: new Set((p.additives_tags ?? []).map((t) => t.replace(/^en:/, "").toLowerCase())),
    txt: n(p.ingredients_text_es || p.ingredients_text || ""),
    cats: p.categories_tags ?? [],
  };
  const nut = p.nutriments ?? {};
  const malos: Punto[] = [];
  const buenos: Punto[] = [];
  const tieneIngredientes = c.tags.length > 0 || c.txt.length > 0;
  const nova = p.nova_group;
  const beb = bebida(p);

  // Avisos personales: no cambian la calificación, pero se ven primero.
  const avisos: string[] = [];
  const alerg = new Set([...(p.allergens_tags ?? []), ...(p.traces_tags ?? [])]);
  for (const g of evitar) {
    const a = ALERGENOS[g];
    if (a && a.tags.some((t) => alerg.has(t)) && !avisos.includes(a.nombre)) avisos.push(a.nombre);
  }

  // Alcohol: no vale la pena, punto.
  const alcohol = num(nut["alcohol_100g"]);
  if ((alcohol > 0.5) || c.cats.includes("en:alcoholic-beverages")) {
    return { score: 5, nivel: "no", titulo: "Mejor no", malos: [{ t: "Tiene alcohol", d: "No aporta nada bueno y frena la quema de grasa." }], buenos: [], avisos, pocosDatos: false };
  }

  if (!tieneIngredientes && !nova) {
    return { score: 0, nivel: "sin-datos", titulo: "Faltan datos", malos: [], buenos: [], avisos, pocosDatos: true };
  }

  // 1) Grasas trans
  const trans = num(nut["trans-fat_100g"]);
  if (c.tags.some((t) => /hydrogenated/.test(t) && !/non-hydrogenated/.test(t)) || HIDROGENADO.test(c.txt) || trans > 0.2)
    malos.push({ t: "Grasa hidrogenada o trans", d: "La grasa más dañina para el corazón; la OMS pide eliminarla.", menos: 40 });

  // 2) Azúcar añadida
  const azTags = c.tags.filter((t) => AZUCAR_TAG.test(t));
  const azTxt = !azTags.length && AZUCAR_TXT.test(c.txt.replace(SIN_AZUCAR_TXT, ""));
  const azucarAnadida = azTags.length > 0 || azTxt;
  const azucares = num(nut["sugars_100g"]);
  if (azucarAnadida) {
    const alto = beb ? azucares > 5 : azucares > 22.5;
    malos.push({ t: alto ? "Mucha azúcar añadida" : "Azúcar añadida", d: alto ? `${Math.round(azucares)} g de azúcar por cada 100 ${beb ? "ml" : "g"}. La OMS recomienda menos de 25 g de azúcar libre al día.` : "Aunque sea poca, suma a las 25 g de azúcar libre que la OMS recomienda como máximo al día.", menos: alto ? 30 : 15 });
  } else if (tieneIngredientes) buenos.push({ t: "Sin azúcar añadida" });

  // 3) Edulcorantes
  const art = ART.filter((e) => c.add.has(e));
  const nat = NAT.filter((e) => c.add.has(e)) .length > 0 || /stevia|steviol|monk fruit|fruta del monje|luo han/.test(c.txt);
  const pol = POLIOLES.filter((e) => c.add.has(e)).length > 0 || /eritritol|erythritol|maltitol|sorbitol|xilitol|xylitol/.test(c.txt);
  if (art.length || /sucralos|aspartam|acesulfam|sacarina|saccharin|ciclamato|cyclamat/.test(c.txt))
    malos.push({ t: "Edulcorante artificial", d: "Sucralosa, aspartame o acesulfame. La OMS (2023) recomienda no usarlos para bajar de peso; mantienen el gusto por lo dulce.", menos: 15 });
  else if (nat) malos.push({ t: "Stevia o fruta del monje", d: "Son de origen natural y mejor opción que los artificiales, pero siguen siendo edulcorantes.", menos: 5 });
  if (pol) malos.push({ t: "Polialcoholes (eritritol, maltitol...)", d: "Pueden inflamar y dar diarrea; el eritritol se estudia por su relación con coágulos.", menos: 5 });
  if (!art.length && !nat && !pol && !azucarAnadida && tieneIngredientes) buenos.push({ t: "Sin edulcorantes" });

  // Refrescos, aunque sean "zero": la costumbre de tomar refresco es la que queremos cambiar.
  if (c.cats.some((x) => /^en:(sodas|carbonated-soft-drinks|colas|energy-drinks|soft-drinks)$/.test(x)))
    malos.push({ t: "Refresco o bebida energética", d: "Mejor agua natural, mineral o con fruta. Los refrescos, aun sin azúcar, se relacionan con más antojos de dulce.", menos: 15 });

  // 4) Aditivos con evidencia
  let menosAd = 0;
  const adMalos: Punto[] = [];
  for (const a of ADITIVOS) if (a.e.some((e) => c.add.has(e))) { adMalos.push({ t: a.nombre, d: a.d, menos: a.menos }); menosAd += a.menos; }
  if (adMalos.length) {
    const tope = 35;
    if (menosAd > tope) { const k = tope / menosAd; adMalos.forEach((x) => (x.menos = Math.round((x.menos ?? 0) * k))); }
    malos.push(...adMalos);
  }
  if (c.add.size === 0 && tieneIngredientes) buenos.push({ t: "Sin aditivos" });

  // 5) Ultraprocesado
  const upf = nova === 4 || (!nova && (UPF_TXT.test(c.txt) || art.length > 0 || c.add.size >= 3));
  if (upf) malos.push({ t: "Ultraprocesado", d: "Hecho con ingredientes industriales que no tendrías en tu cocina. Comer muchos ultraprocesados se relaciona con más peso, diabetes y enfermedad cardiovascular.", menos: 25 });
  else if (nova === 1 || nova === 2) buenos.push({ t: "Natural o mínimamente procesado" });
  else if (nova === 3) buenos.push({ t: "Procesado sencillo" });

  // 6) Harina refinada
  const refinada = c.tags.some((t) => /^en:(wheat-flour|white-wheat-flour|refined-wheat-flour|corn-starch|rice-flour|white-rice)$/.test(t)) && !c.tags.some((t) => /wholemeal|whole-wheat|wholegrain|whole-grain|integral/.test(t));
  if (refinada) malos.push({ t: "Harina refinada", d: "Sin la fibra del grano entero; sube rápido la glucosa.", menos: 5 });

  // 7) Aceite de palma
  if ((p.ingredients_analysis_tags ?? []).includes("en:palm-oil") || /aceite de palma|palm oil|palmol|huile de palme|palmfett|palmkern/.test(c.txt))
    malos.push({ t: "Aceite de palma", d: "Muy alto en grasa saturada y su producción daña los bosques.", menos: 5 });

  // 8) Sal y grasa saturada (semáforo del Reino Unido). Sin castigar grasa de lácteos, nueces, huevo, carne o pescado naturales.
  const sal = num(nut["salt_100g"]);
  if (sal > (beb ? 0.75 : 1.5)) malos.push({ t: "Mucha sal", d: `${sal.toFixed(1)} g de sal por cada 100 ${beb ? "ml" : "g"}. Lo recomendado es menos de 5 g al día.`, menos: 10 });
  const sat = num(nut["saturated-fat_100g"]);
  const grasaNatural = c.cats.some((x) => /dairies|cheeses|yogurts|milks|nuts|seeds|eggs|meats|fishes|seafood/.test(x));
  if (sat > (beb ? 2.5 : 5) && (nova ?? 3) >= 3 && !grasaNatural) malos.push({ t: "Mucha grasa saturada", d: `${sat.toFixed(1)} g por cada 100 ${beb ? "ml" : "g"}.`, menos: 10 });

  // Lo bueno que suma
  let mas = 0;
  const fibra = num(nut["fiber_100g"]);
  if (fibra >= 6) { buenos.push({ t: "Alto en fibra" }); mas += 5; }
  const prot = num(nut["proteins_100g"]), kcal = num(nut["energy-kcal_100g"]);
  if (prot > 0 && kcal > 0 && (prot * 4) / kcal >= 0.25 && !upf) buenos.push({ t: "Buena proteína" });
  if (p.ingredients_n && p.ingredients_n <= 5 && !upf) buenos.push({ t: `Solo ${p.ingredients_n} ingrediente${p.ingredients_n === 1 ? "" : "s"}` });

  const score = Math.max(0, Math.min(100, 100 - malos.reduce((s, x) => s + (x.menos ?? 0), 0) + mas));
  const nivel = score >= 90 ? "excelente" : score >= 75 ? "bueno" : score >= 50 ? "aveces" : "no";
  const titulo = { excelente: "¡Excelente!", bueno: "Vale la pena", aveces: "De vez en cuando", no: "Mejor no" }[nivel];
  malos.sort((a, b) => (b.menos ?? 0) - (a.menos ?? 0));
  return { score, nivel, titulo, malos, buenos, avisos, pocosDatos: !tieneIngredientes };
}

const CAMPOS = "code,product_name,product_name_es,brands,quantity,image_front_small_url,image_front_url,nova_group,additives_tags,ingredients_tags,ingredients_text,ingredients_text_es,ingredients_n,ingredients_analysis_tags,allergens_tags,traces_tags,categories_tags,nutriments";

/** Busca el código en Open Food Facts (base mundial, gratis). Prueba también con el 0 delante para los UPC de EE.UU. y Canadá. */
export async function buscarProducto(codigo: string): Promise<ProductoOFF | null> {
  const limpio = codigo.replace(/\D/g, "");
  if (limpio.length < 8) return null;
  const intentos = [limpio];
  if (limpio.length === 12) intentos.push("0" + limpio);
  if (limpio.length === 13 && limpio.startsWith("0")) intentos.push(limpio.slice(1));
  for (const c of intentos) {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${c}.json?lc=es&fields=${CAMPOS}`);
    if (!r.ok && r.status !== 404) throw new Error(`Open Food Facts ${r.status}`);
    const j = await r.json().catch(() => null);
    if (j?.status === 1 && j.product) return { ...j.product, code: c } as ProductoOFF;
  }
  return null;
}
