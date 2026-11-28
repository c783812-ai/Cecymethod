// Marcas que pasan las reglas del escáner (lib/escaner.ts): sin azúcar añadida, sin edulcorantes, sin aditivos dañinos, no ultraprocesadas.
// Lista inicial para revisar con Cecy. `ing` = lo que debe decir la etiqueta, para que la paciente lo confirme.
// Países con los códigos de lib/alimentos.ts (EU = Francia y resto de Europa).

export type Marca = { n: string; ing: string; paises: string[] };
export type CatMarcas = { cat: string; ic: string; xs: Marca[] };

const EUR = ["DE", "CH", "EU", "ES", "UK"];

export const MARCAS: CatMarcas[] = [
  { cat: "Yogur natural", ic: "🥛", xs: [
    { n: "Fage Total (0 %, 2 % o 5 %) natural", ing: "leche, cultivos", paises: [...EUR, "US", "CA", "AE", "MX"] },
    { n: "Arla Skyr natural", ing: "leche descremada, cultivos", paises: ["DE", "UK", "CH", "EU"] },
    { n: "Siggi's Plain 0 %", ing: "leche descremada, cultivos", paises: ["US", "CA"] },
  ] },
  { cat: "Avena", ic: "🌾", xs: [
    { n: "Quaker Avena tradicional / Old Fashioned", ing: "avena integral", paises: ["MX", "US", "CA", "AE"] },
    { n: "Bob's Red Mill Old Fashioned Rolled Oats", ing: "avena integral", paises: ["US", "CA", "AE"] },
    { n: "Kölln Blütenzarte Köllnflocken", ing: "avena integral", paises: ["DE", "CH", "EU"] },
    { n: "Scott's Porage Oats", ing: "avena integral", paises: ["UK"] },
  ] },
  { cat: "Pan y tortillas", ic: "🫓", xs: [
    { n: "Tortillas de maíz de tortillería", ing: "maíz nixtamalizado, agua, cal", paises: ["MX", "US"] },
    { n: "Mestemacher pan de centeno integral", ing: "centeno integral, agua, sal, levadura", paises: [...EUR, "US", "CA"] },
    { n: "Food for Life Ezekiel 4:9", ing: "granos germinados, agua, gluten, levadura, sal", paises: ["US", "CA", "AE"] },
  ] },
  { cat: "Leguminosas", ic: "🫘", xs: [
    { n: "Verde Valle frijol, lenteja o garbanzo (secos)", ing: "solo la leguminosa", paises: ["MX"] },
    { n: "Eden Organic frijoles en lata", ing: "frijol, agua, alga kombu", paises: ["US", "CA"] },
    { n: "Alnatura garbanzos o lentejas en lata", ing: "leguminosa, agua, sal", paises: ["DE", "CH", "EU"] },
    { n: "Luengo legumbres secas", ing: "solo la legumbre", paises: ["ES"] },
  ] },
  { cat: "Tomate y salsas", ic: "🍅", xs: [
    { n: "Mutti Passata", ing: "tomate, sal", paises: [...EUR, "US", "CA", "AE"] },
    { n: "Rao's Marinara", ing: "tomate, aceite de oliva, cebolla, sal, ajo, albahaca, pimienta, orégano", paises: ["US", "CA"] },
  ] },
  { cat: "Atún y pescado en lata", ic: "🐟", xs: [
    { n: "Ortiz bonito del norte en aceite de oliva", ing: "bonito, aceite de oliva, sal", paises: ["ES", "EU", "UK", "CH", "DE"] },
    { n: "Rio Mare atún al natural", ing: "atún, agua, sal", paises: [...EUR, "AE"] },
    { n: "Wild Planet atún albacora", ing: "atún, sal de mar", paises: ["US", "CA"] },
    { n: "Dolores atún en agua libre de soya", ing: "atún, agua, sal (revisa que no diga caldo de soya)", paises: ["MX"] },
  ] },
  { cat: "Crema de cacahuate o almendra", ic: "🥜", xs: [
    { n: "Smucker's Natural (sin sal o con sal)", ing: "cacahuate (y sal)", paises: ["US", "CA"] },
    { n: "Crazy Richard's 100 % Peanuts", ing: "cacahuate", paises: ["US", "CA"] },
    { n: "Meridian Smooth sin sal", ing: "cacahuate", paises: ["UK", "AE"] },
    { n: "Alnatura o dmBio Erdnussmus / Mandelmus", ing: "cacahuate o almendra", paises: ["DE", "CH", "EU"] },
  ] },
  { cat: "Snacks", ic: "🍫", xs: [
    { n: "Larabar Cashew Cookie", ing: "nuez de la india, dátil", paises: ["US", "CA"] },
    { n: "Nakd barras de dátil y nuez", ing: "dátil, nueces", paises: ["UK", "EU"] },
  ] },
];

export function marcasPara(pais: string) {
  return MARCAS.map((c) => ({ ...c, xs: pais ? c.xs.filter((m) => m.paises.includes(pais)) : c.xs })).filter((c) => c.xs.length);
}
