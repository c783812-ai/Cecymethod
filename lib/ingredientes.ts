// "¿Qué es esto?": explicación corta de ingredientes raros de la etiqueta (español, inglés, alemán y francés).
export type Explicacion = { n: string; d: string; malo?: boolean };

const LISTA: [RegExp, Explicacion][] = [
  [/maltodextrin/, { n: "Maltodextrina", d: "Almidón muy procesado (de maíz, papa o trigo). Sube la glucosa incluso más rápido que el azúcar.", malo: true }],
  [/jarabe de maiz|corn syrup|glukosesirup|glucose-fructose|fructose-glucose|sirop de glucose|jarabe de glucosa|isoglucose/, { n: "Jarabe de glucosa o de maíz", d: "Azúcar líquida industrial. Cuenta como azúcar añadida.", malo: true }],
  [/dextrosa|dextrose|traubenzucker/, { n: "Dextrosa", d: "Otro nombre de la glucosa: es azúcar añadida.", malo: true }],
  [/almidon modificado|modified (corn |food )?starch|starke modifiziert|modifizierte starke|amidon modifie/, { n: "Almidón modificado", d: "Almidón alterado en laboratorio para espesar. Típico de ultraprocesados.", malo: true }],
  [/proteina aislada|protein isolate|isolat de proteine|proteinisolat/, { n: "Proteína aislada", d: "Proteína separada de su alimento en la industria. No es dañina, pero indica un producto ultraprocesado." }],
  [/goma xantana|xanthan|xanthane/, { n: "Goma xantana (E415)", d: "Espesante hecho por fermentación. Se considera seguro; en algunas personas da gases." }],
  [/goma guar|guar/, { n: "Goma guar (E412)", d: "Fibra de una semilla que espesa. Segura y hasta ayuda a la digestión." }],
  [/goma gellan|gellan/, { n: "Goma gellan (E418)", d: "Espesante por fermentación, común en bebidas vegetales. Se considera seguro." }],
  [/goma (de )?garrofin|algarrobo|locust bean|johannisbrot|caroube/, { n: "Goma garrofín (E410)", d: "Fibra de la semilla del algarrobo que espesa. Segura." }],
  [/pectina|pectin/, { n: "Pectina (E440)", d: "Fibra natural de la fruta que gelifica. Segura." }],
  [/carragen|carrageen|carraghenan/, { n: "Carragenina (E407)", d: "Espesante de algas. Se relaciona con inflamación intestinal; mejor evitarla.", malo: true }],
  [/carboximetilcelulosa|carboxymethyl|carmelosa/, { n: "Carboximetilcelulosa (E466)", d: "Emulsionante que en estudios daña la capa que protege el intestino.", malo: true }],
  [/polisorbato|polysorbat/, { n: "Polisorbato 80 (E433)", d: "Emulsionante que altera la flora intestinal en estudios.", malo: true }],
  [/mono ?y ?digliceridos|mono- ?(and|und|et) ?digly|monoglicerido/, { n: "Mono y diglicéridos (E471)", d: "Emulsionante industrial. Un estudio grande lo relaciona con más riesgo cardiovascular.", malo: true }],
  [/lecitina|lecithin|lecithine/, { n: "Lecitina (E322)", d: "Emulsionante de soya o girasol. Se considera seguro." }],
  [/sucralos/, { n: "Sucralosa (E955)", d: "Edulcorante artificial 600 veces más dulce que el azúcar. La OMS no lo recomienda para bajar de peso.", malo: true }],
  [/aspartam/, { n: "Aspartame (E951)", d: "Edulcorante artificial; la OMS lo clasificó como posible cancerígeno (2B).", malo: true }],
  [/acesulfam/, { n: "Acesulfame K (E950)", d: "Edulcorante artificial, casi siempre junto con sucralosa o aspartame.", malo: true }],
  [/stevi|steviol|rebaudios/, { n: "Stevia (E960)", d: "Edulcorante de una planta. Mejor que los artificiales, pero sigue siendo edulcorante." }],
  [/eritritol|erythrit/, { n: "Eritritol (E968)", d: "Polialcohol sin calorías. Puede inflamar y se estudia su relación con coágulos.", malo: true }],
  [/maltitol|sorbitol|xilitol|xylit|isomalt/, { n: "Polialcoholes (maltitol, sorbitol, xilitol)", d: "Endulzan con menos calorías, pero en cantidad dan gases y diarrea.", malo: true }],
  [/inulina|inulin|chicory|achicoria|chicoree/, { n: "Inulina o fibra de achicoria", d: "Fibra prebiótica que alimenta a tu flora. Buena, aunque al inicio da gases." }],
  [/polidextrosa|polydextros/, { n: "Polidextrosa (E1200)", d: "Fibra sintética para dar volumen sin calorías. Indica producto procesado." }],
  [/aroma|saborizante|flavou?r|arome/, { n: "Aromas o saborizantes", d: "Mezclas de laboratorio para dar sabor, aunque digan \"naturales\". Señal de ultraprocesado." }],
  [/glutamato|glutamat|\bmsg\b/, { n: "Glutamato monosódico (E621)", d: "Potenciador de sabor. Es seguro en cantidades normales, pero aparece en botanas y sopas instantáneas." }],
  [/nitrito|nitrite|nitrit\b|nitrat/, { n: "Nitritos o nitratos (E249 a E252)", d: "Conservadores de carnes frías. Forman compuestos cancerígenos.", malo: true }],
  [/benzoato|benzoat/, { n: "Benzoato de sodio (E211)", d: "Conservador. Con vitamina C puede formar benceno; mejor no tomarlo a diario." }],
  [/sorbato|sorbat/, { n: "Sorbato de potasio (E202)", d: "Conservador contra hongos. Se considera seguro." }],
  [/acido citrico|citric acid|citronensaure|acide citrique/, { n: "Ácido cítrico (E330)", d: "El ácido del limón; da acidez y conserva. Seguro." }],
  [/acido ascorbico|ascorbic|ascorbinsaure|acide ascorbique/, { n: "Ácido ascórbico (E300)", d: "Es vitamina C, usada como antioxidante. Segura." }],
  [/fosfato|phosphat|acido fosforico|phosphoric/, { n: "Fosfatos", d: "Se absorben casi completos y en exceso dañan riñón y vasos sanguíneos.", malo: true }],
  [/hidrogenad|hydrogenat|gehartet/, { n: "Grasa hidrogenada", d: "Contiene grasas trans, las más dañinas para el corazón.", malo: true }],
  [/\bpalma\b|palm oil|palmfett|palmol|huile de palme|palmiste/, { n: "Aceite de palma", d: "Muy alto en grasa saturada. Típico de galletas y untables.", malo: true }],
  [/dioxido de titanio|titanium dioxide|titandioxid|dioxyde de titane/, { n: "Dióxido de titanio (E171)", d: "Blanqueador prohibido en la Unión Europea desde 2022.", malo: true }],
  [/rojo allura|allura|rojo 40|red 40|tartrazin|amarillo 5|yellow 5|amarillo 6|yellow 6|sunset yellow/, { n: "Colorantes artificiales", d: "Solo dan color. En Europa llevan aviso por su efecto en la atención de los niños.", malo: true }],
  [/caramelo (iv|4)|e ?150d|caramel (iv|colou?r)/, { n: "Colorante caramelo (E150d)", d: "Colorante café de refrescos; puede traer 4-MEI, en revisión." , malo: true }],
  [/suero de leche|whey|molke|lactoserum/, { n: "Suero de leche", d: "La parte líquida de la leche, rica en proteína. Natural." }],
  [/levadura|yeast|hefe|levure/, { n: "Levadura", d: "Hongo que hace crecer el pan. Natural." }],
  [/gluten de trigo|wheat gluten|weizengluten/, { n: "Gluten de trigo", d: "Proteína del trigo añadida para dar textura. Evítalo si tu plan dice sin gluten." }],
  [/cultivos|cultures|kulturen|ferments/, { n: "Cultivos lácticos", d: "Bacterias buenas que fermentan la leche (como en el yogur). Buenas para tu intestino." }],
];

const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Ingredientes de la etiqueta que vale la pena explicar, primero los que conviene evitar. */
export function explicaciones(texto: string): Explicacion[] {
  const t = n(texto);
  const out: Explicacion[] = [];
  for (const [r, e] of LISTA) if (r.test(t) && !out.some((x) => x.n === e.n)) out.push(e);
  return out.sort((a, b) => Number(!!b.malo) - Number(!!a.malo));
}
