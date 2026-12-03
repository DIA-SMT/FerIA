/*
  Las variantes de un producto: lo que el vecino elige al consultar, en
  grupos con nombre —talle, color, sabor— (pedido del 3/12/2026).

  Empezó el 2/12 como una lista suelta, «Para elegir», que pidió una feriante
  de moños con unos 20 colores. Pero una remera no podía tener talle y color a
  la vez: había que escribir «M negra, M blanca, L negra…». Ahora cada
  producto tiene hasta tres variantes, cada una con sus valores. El vecino
  elige uno de cada una, o de ninguna —consulta igual—, y la consulta por
  WhatsApp sale con lo que eligió: «Remera oversize (Talle M, Color Negro)».

  Son textos y nada más: sin precio, foto ni stock por valor. Si el precio
  cambia según la variante, se carga el más bajo.

  Una variante sin nombre es la lista suelta de antes (la migración pasó así
  las que había): se ve como «Para elegir» y en el mensaje va sólo el valor,
  «Moño liso (Lila)».

  No confundir con las variantes de una foto (`src/lib/fotos-producto.ts`),
  las versiones procesadas de una imagen.

  Este archivo no toca la base: lo usan el formulario, la validación, las
  tarjetas, la revisión y Migue.
*/

import type { Rubro, TipoDeOferta } from "@prisma/client";

/*
  `type` y no `interface`: así entra tal cual en una columna `Json` de Prisma,
  que pide un tipo con firma de índice.
*/
export type VarianteDelProducto = {
  /** «Talle», «Color». Vacío en la que vino de la lista suelta de antes. */
  nombre: string;
  /** «S», «M», «L». Nunca vacía: una variante sin valores no se guarda. */
  valores: string[];
};

/** Cuántas variantes puede tener un producto: talle, color y una más. */
export const MAXIMO_VARIANTES = 3;

/** Cuántos valores puede tener cada variante. */
export const MAXIMO_VALORES = 30;

/** El largo máximo de un valor: «Hello Kitty rosa con brillos» entra. */
export const LARGO_DE_VALOR = 40;

/** El largo máximo del nombre de una variante: «Talle de anillo» entra. */
export const LARGO_DE_NOMBRE = 24;

/** Cuántos valores de cada variante se ven en la tarjeta antes de «+N». */
export const VALORES_A_LA_VISTA = 8;

/** Un texto limpio: sin espacios de más y cortado al largo. */
function limpiar(texto: string, largo: number): string {
  return texto.replace(/\s+/g, " ").trim().slice(0, largo).trim();
}

/** Para comparar sin importar mayúsculas: «rosa» y «Rosa» son el mismo. */
function clave(texto: string): string {
  return texto.toLocaleLowerCase("es");
}

/**
 * Suma a los valores de una variante lo que escribió el feriante. Acepta
 * varios de una vez, separados por coma o en renglones («Rosa, Fucsia, Lila»),
 * que es como los tiene anotados. Los repetidos no se suman, y la lista no
 * pasa del máximo.
 */
export function sumarValores(actuales: string[], escrito: string): string[] {
  const lista = [...actuales];
  const vistos = new Set(lista.map(clave));
  for (const parte of escrito.split(/[,\n]/)) {
    const valor = limpiar(parte, LARGO_DE_VALOR);
    if (!valor || vistos.has(clave(valor))) continue;
    if (lista.length >= MAXIMO_VALORES) break;
    lista.push(valor);
    vistos.add(clave(valor));
  }
  return lista;
}

/**
 * Las variantes tal como vienen de la base, de un cambio en revisión o del
 * formulario —que lo puede mandar cualquiera—, limpias: nombres y valores
 * recortados, sin valores repetidos y sin variantes vacías. Dos con el mismo
 * nombre se juntan en una. Lo que no tiene la forma esperada se ignora.
 *
 * No corta en los máximos: eso lo avisa la validación.
 */
export function leerVariantes(crudo: unknown): VarianteDelProducto[] {
  if (!Array.isArray(crudo)) return [];
  const resultado: VarianteDelProducto[] = [];
  for (const item of crudo) {
    if (!item || typeof item !== "object") continue;
    const { nombre, valores } = item as Record<string, unknown>;
    if (!Array.isArray(valores)) continue;
    const limpio =
      typeof nombre === "string" ? limpiar(nombre, LARGO_DE_NOMBRE) : "";

    const existente = resultado.find((v) => clave(v.nombre) === clave(limpio));
    const lista = existente?.valores ?? [];
    const vistos = new Set(lista.map(clave));
    for (const valor of valores) {
      if (typeof valor !== "string") continue;
      const texto = limpiar(valor, LARGO_DE_VALOR);
      if (!texto || vistos.has(clave(texto))) continue;
      lista.push(texto);
      vistos.add(clave(texto));
    }
    if (!existente && lista.length > 0) {
      resultado.push({ nombre: limpio, valores: lista });
    }
  }
  return resultado;
}

/**
 * Las variantes de un cambio en revisión. Los guardados antes del 3/12/2026
 * traen la lista suelta (`opciones`), que pasa a una variante sin nombre, y
 * los anteriores al 2/12 no traen nada: `undefined`, que al aprobarlos deja
 * las variantes como estaban.
 */
export function variantesDelCambio(datos: {
  variantes?: unknown;
  opciones?: unknown;
}): VarianteDelProducto[] | undefined {
  if (datos.variantes !== undefined) return leerVariantes(datos.variantes);
  if (Array.isArray(datos.opciones)) {
    return leerVariantes([{ nombre: "", valores: datos.opciones }]);
  }
  return undefined;
}

/**
 * Las variantes en una línea, para la revisión y para Migue:
 * «Talle: S, M, L · Color: Negro, Blanco». Vacío si no hay.
 */
export function variantesEnTexto(variantes: VarianteDelProducto[]): string {
  return variantes
    .map(({ nombre, valores }) =>
      nombre ? `${nombre}: ${valores.join(", ")}` : valores.join(", "),
    )
    .join(" · ");
}

/**
 * Lo que eligió el vecino, en el orden de las variantes: «Talle M, Color
 * Negro». `null` si no eligió nada.
 */
export function eleccionEnTexto(
  elegidos: ReadonlyArray<{ nombre: string; valor: string }>,
): string | null {
  if (elegidos.length === 0) return null;
  return elegidos
    .map(({ nombre, valor }) => (nombre ? `${nombre} ${valor}` : valor))
    .join(", ");
}

/** Cómo se nombra el producto con lo elegido: «Remera (Talle M)». */
export function conEleccion(nombre: string, eleccion: string | null): string {
  return eleccion ? `${nombre} (${eleccion})` : nombre;
}

// ---------------------------------------------------------------------------
// Sugerencias según el rubro
// ---------------------------------------------------------------------------

/** Una variante que se ofrece con un toque, con valores para sumar rápido. */
export interface SugerenciaDeVariante {
  nombre: string;
  /** Los que se suman con un toque. Vacía si cada feriante tiene los suyos. */
  valores: string[];
}

const COLOR: SugerenciaDeVariante = { nombre: "Color", valores: [] };
const MODELO: SugerenciaDeVariante = { nombre: "Modelo", valores: [] };
const TAMANIO: SugerenciaDeVariante = {
  nombre: "Tamaño",
  valores: ["Chico", "Mediano", "Grande"],
};

/**
 * Lo que se suele elegir en cada rubro (pedido del 3/12/2026). Son
 * sugerencias y no un límite: siempre está «Otra» para ponerle el nombre que
 * quiera («Aroma», «Estampa»).
 */
const POR_RUBRO: Record<Rubro, SugerenciaDeVariante[]> = {
  GASTRONOMIA: [
    TAMANIO,
    { nombre: "Porción", valores: ["Individual", "Para 2", "Familiar"] },
    { nombre: "Sabor", valores: [] },
    { nombre: "Guarnición", valores: ["Papas fritas", "Ensalada", "Puré"] },
    { nombre: "Relleno", valores: [] },
  ],
  INDUMENTARIA: [
    { nombre: "Talle", valores: ["S", "M", "L", "XL", "XXL"] },
    { nombre: "Talle de niño", valores: ["2", "4", "6", "8", "10", "12"] },
    COLOR,
    MODELO,
  ],
  MARROQUINERIA: [COLOR, TAMANIO, MODELO],
  JOYERIA_Y_BIJOUTERIE: [
    { nombre: "Material", valores: ["Plata", "Acero", "Dorado"] },
    COLOR,
    { nombre: "Talle de anillo", valores: ["14", "16", "18", "20", "22"] },
    { nombre: "Largo", valores: ["40 cm", "45 cm", "50 cm"] },
  ],
  ARTESANIAS: [
    COLOR,
    TAMANIO,
    { nombre: "Material", valores: [] },
    { nombre: "Diseño", valores: [] },
  ],
  DECORACION: [
    COLOR,
    TAMANIO,
    { nombre: "Material", valores: [] },
    { nombre: "Diseño", valores: [] },
  ],
  COSMETICA_NATURAL: [
    { nombre: "Aroma", valores: [] },
    { nombre: "Presentación", valores: ["50 ml", "100 ml", "250 ml"] },
  ],
  PRODUCTOS_REGIONALES: [
    { nombre: "Sabor", valores: [] },
    { nombre: "Presentación", valores: ["250 g", "500 g", "1 kg"] },
  ],
  HUERTA_Y_VIVERO: [
    { nombre: "Variedad", valores: [] },
    { nombre: "Maceta", valores: ["N.º 10", "N.º 12", "N.º 14"] },
  ],
  JUGUETES: [COLOR, MODELO, { nombre: "Personaje", valores: [] }],
  LIBROS_Y_ARTE: [
    { nombre: "Tamaño", valores: ["A4", "A3"] },
    { nombre: "Marco", valores: ["Con marco", "Sin marco"] },
  ],
  OTROS: [COLOR, TAMANIO, MODELO],
};

/** Un servicio se elige por cómo y cuánto, sea del rubro que sea. */
const PARA_SERVICIOS: SugerenciaDeVariante[] = [
  { nombre: "Modalidad", valores: ["Presencial", "Virtual"] },
  { nombre: "Duración", valores: [] },
];

/** Las variantes que se le ofrecen a un producto de este rubro. */
export function sugerenciasDeVariantes(
  rubro: Rubro,
  tipo: TipoDeOferta,
): SugerenciaDeVariante[] {
  return tipo === "SERVICIO" ? PARA_SERVICIOS : POR_RUBRO[rubro];
}

/**
 * La ayuda debajo de «Agregar variantes»: las primeras sugerencias del rubro,
 * «Talle, talle de niño, color…».
 */
export function ejemploDeVariantes(
  sugerencias: SugerenciaDeVariante[],
): string {
  return `${sugerencias
    .slice(0, 3)
    .map(({ nombre }, indice) =>
      indice === 0 ? nombre : nombre.toLocaleLowerCase("es"),
    )
    .join(", ")}…`;
}
