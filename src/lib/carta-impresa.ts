import type { EstiloDeImagen } from "@prisma/client";

import { agruparPorSeccion, claveDeSeccion, mover } from "@/lib/catalogo";
import { formatearMoneda } from "@/lib/format";
import { cupoDePublicidad, type CupoDePublicidad } from "@/lib/publicidad";

/*
  «Carta para imprimir»: la carta de un gastronómico en PDF, para imprimir en
  una hoja A4 apaisada, doble faz, y doblarla al medio. Pedido de Lucas del
  2/12/2026.

  Quedan cuatro caras del tamaño de un A5:

      afuera:  [ contratapa | tapa      ]
      adentro: [ izquierda  | derecha   ]

  La tapa lleva el logo, el nombre y la ilustración; adentro van las secciones
  de la carta con sus precios; la contratapa, un QR al stand, el WhatsApp y el
  Instagram.

  La IA diseña y el sitio escribe. La IA mira el logo y elige el estilo y los
  colores, y dibuja la ilustración de la tapa; los nombres de los platos y los
  precios los pone el sitio, tal cual están en la carta. Un modelo de imagen
  cambia letras e inventa números, y una carta con un precio mal impreso es
  peor que no tener carta.

  Este archivo no toca la base ni arma el PDF: son las reglas, para poder
  probarlas. El PDF está en `carta-pdf.tsx`; los datos, en
  `carta-del-feriante.ts`.
*/

// ---------------------------------------------------------------------------
// Estilos
// ---------------------------------------------------------------------------

/** Las familias registradas en `carta-pdf.tsx`, con los pesos que tienen. */
export type FamiliaDeCarta =
  "Lora" | "Playfair" | "Montserrat" | "Inter" | "Bitter" | "Baloo";

export interface PaletaDeCarta {
  /** El papel. Siempre claro: se imprime, y un fondo oscuro gasta tóner. */
  fondo: string;
  /** Los platos y las descripciones. */
  texto: string;
  /** El nombre en la tapa y los títulos de sección: el color de la marca. */
  titulos: string;
  /** Filetes, puntos guía y detalles. */
  acento: string;
}

export interface EstiloDeCarta {
  titulos: { familia: FamiliaDeCarta; peso: number; mayusculas: boolean };
  /** El nombre de cada plato. */
  plato: { familia: FamiliaDeCarta; peso: number };
  /** Las descripciones y los textos chicos. */
  texto: { familia: FamiliaDeCarta; peso: number };
  /** Los colores cuando no hay logo del que sacarlos. */
  paleta: PaletaDeCarta;
  /** Cómo se dibuja la ilustración de la tapa, para el prompt. */
  ilustracion: string;
}

/**
 * Uno por cada estilo de imagen del emprendedor (`estilos-de-imagen.ts`), con
 * el mismo clima. La IA elige uno mirando el logo; sin IA, va el que el
 * emprendedor ya eligió para sus imágenes.
 */
export const ESTILOS_DE_CARTA: Record<EstiloDeImagen, EstiloDeCarta> = {
  CALIDO: {
    titulos: { familia: "Lora", peso: 700, mayusculas: false },
    plato: { familia: "Lora", peso: 700 },
    texto: { familia: "Lora", peso: 400 },
    paleta: {
      fondo: "#FBF6EE",
      texto: "#2B2118",
      titulos: "#8A3B12",
      acento: "#C9822B",
    },
    ilustracion:
      "acuarela cálida y luminosa, pinceladas sueltas sobre papel texturado, colores vivos pero naturales",
  },
  MINIMALISTA: {
    titulos: { familia: "Montserrat", peso: 600, mayusculas: true },
    plato: { familia: "Inter", peso: 600 },
    texto: { familia: "Inter", peso: 400 },
    paleta: {
      fondo: "#FFFFFF",
      texto: "#1E1E1E",
      titulos: "#1E1E1E",
      acento: "#9AA3AD",
    },
    ilustracion:
      "ilustración de línea fina y trazo continuo, formas simples, mucho espacio libre y dos o tres colores planos",
  },
  FESTIVO: {
    titulos: { familia: "Baloo", peso: 800, mayusculas: false },
    plato: { familia: "Baloo", peso: 600 },
    texto: { familia: "Inter", peso: 400 },
    paleta: {
      fondo: "#FFF9F0",
      texto: "#2A1E3B",
      titulos: "#C2255C",
      acento: "#F08C00",
    },
    ilustracion:
      "ilustración plana y alegre tipo afiche, colores vivos, formas redondeadas y clima de celebración",
  },
  RUSTICO: {
    titulos: { familia: "Bitter", peso: 700, mayusculas: false },
    plato: { familia: "Bitter", peso: 700 },
    texto: { familia: "Bitter", peso: 400 },
    paleta: {
      fondo: "#F3EBDD",
      texto: "#2E2419",
      titulos: "#5B3A1E",
      acento: "#8C6A43",
    },
    ilustracion:
      "grabado tipo xilografía sobre papel kraft, tintas en tonos tierra, textura de madera y de campo",
  },
  ELEGANTE: {
    titulos: { familia: "Playfair", peso: 700, mayusculas: false },
    plato: { familia: "Lora", peso: 700 },
    texto: { familia: "Lora", peso: 400 },
    paleta: {
      fondo: "#FCFAF5",
      texto: "#1F1B16",
      titulos: "#1F1B16",
      acento: "#B08D57",
    },
    ilustracion:
      "ilustración fina a tinta, tipo grabado de época, detalles delicados y paleta sobria",
  },
};

// ---------------------------------------------------------------------------
// Colores que se puedan leer impresos
// ---------------------------------------------------------------------------

const HEX = /^#[0-9a-f]{6}$/i;

export function esHex(valor: unknown): valor is string {
  return typeof valor === "string" && HEX.test(valor);
}

function canales(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function aHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((canal) =>
      Math.round(Math.min(255, Math.max(0, canal)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`.toUpperCase();
}

/** Luminancia relativa, como la define WCAG 2. */
export function luminancia(hex: string): number {
  const [r, g, b] = canales(hex).map((canal) => {
    const c = canal / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre dos colores: de 1 (iguales) a 21 (negro y blanco). */
export function contraste(uno: string, otro: string): number {
  const [claro, oscuro] = [luminancia(uno), luminancia(otro)].sort(
    (a, b) => b - a,
  ) as [number, number];
  return (claro + 0.05) / (oscuro + 0.05);
}

/** `t` de `desde` hacia `hacia`: con 0 queda igual, con 1 es `hacia`. */
export function mezclar(desde: string, hacia: string, t: number): string {
  const a = canales(desde);
  const b = canales(hacia);
  return aHex([0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as never);
}

/** Lo acerca a `hacia` de a poco hasta que cumpla, sin pasarse de más. */
function corregir(
  color: string,
  hacia: string,
  cumple: (color: string) => boolean,
): string {
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const probado = mezclar(color, hacia, t);
    if (cumple(probado)) return probado;
  }
  return hacia;
}

/**
 * La paleta que propone la IA o que sale del logo, llevada a algo que se lea
 * en papel. No se descarta un color de la marca por quedar flojo: se oscurece
 * hasta que alcanza, así sigue siendo «su» color.
 *
 * - El fondo, claro (luminancia 0,8 o más): se imprime, y en una impresora
 *   hogareña un fondo oscuro sale manchado y se come el tóner.
 * - El texto, contraste 7 con el fondo: las descripciones van en letra chica.
 * - Los títulos, 4,5: van grandes, pero son el nombre del lugar.
 * - El acento, 1,8: son filetes y puntitos; sólo tiene que verse.
 */
export function paletaLegible(
  propuesta: Partial<Record<keyof PaletaDeCarta, unknown>> | null | undefined,
  base: PaletaDeCarta,
): PaletaDeCarta {
  const tomar = (clave: keyof PaletaDeCarta) => {
    const valor = propuesta?.[clave];
    return esHex(valor) ? valor.toUpperCase() : base[clave];
  };

  const fondo = corregir(
    tomar("fondo"),
    "#FFFFFF",
    (color) => luminancia(color) >= 0.8,
  );
  const alcanza = (minimo: number) => (color: string) =>
    contraste(color, fondo) >= minimo;

  return {
    fondo,
    texto: corregir(tomar("texto"), "#000000", alcanza(7)),
    titulos: corregir(tomar("titulos"), "#000000", alcanza(4.5)),
    acento: corregir(tomar("acento"), "#000000", alcanza(1.8)),
  };
}

/**
 * El gris de las descripciones: el texto mezclado con el fondo, pero sin bajar
 * de contraste 4,5, que en letra chica impresa ya es el mínimo.
 */
export function colorApagado(paleta: PaletaDeCarta): string {
  for (let t = 0.4; t > 0; t -= 0.05) {
    const color = mezclar(paleta.texto, paleta.fondo, t);
    if (contraste(color, paleta.fondo) >= 4.5) return color;
  }
  return paleta.texto;
}

function saturacion(hex: string): number {
  const [r, g, b] = canales(hex).map((canal) => canal / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

/**
 * La paleta sin IA, con los colores medidos en el logo (`colores-del-logo.ts`,
 * del más usado al menos usado): los títulos van con el primero que tenga
 * color —el negro de una letra no es el color de la marca—, y el acento con el
 * siguiente. Sin colores, la del estilo.
 */
export function paletaDesdeLosColores(
  colores: readonly string[],
  base: PaletaDeCarta,
): PaletaDeCarta {
  const validos = colores.filter(esHex);
  if (validos.length === 0) return paletaLegible(null, base);
  const titulos =
    validos.find((color) => saturacion(color) > 0.25) ?? validos[0]!;
  const acento =
    validos.find((color) => color !== titulos && saturacion(color) > 0.15) ??
    mezclar(titulos, base.fondo, 0.45);
  return paletaLegible({ ...base, titulos, acento }, base);
}

// ---------------------------------------------------------------------------
// Las secciones de adentro
// ---------------------------------------------------------------------------

export interface PlatoDeCarta {
  nombre: string;
  descripcion: string | null;
  precio: number | null;
  seccion: string | null;
}

export interface SeccionDeCarta {
  /** Para elegir cuáles van: la misma clave con que se filtra la carta online. */
  clave: string;
  /** Nula cuando ningún plato tiene sección: la carta va sin títulos. */
  nombre: string | null;
  platos: PlatoDeCarta[];
}

/** La carta agrupada como se ve online: el orden es el que eligió el feriante. */
export function seccionesDeCarta(
  platos: readonly PlatoDeCarta[],
): SeccionDeCarta[] {
  return agruparPorSeccion(platos).map((grupo) => ({
    clave: claveDeSeccion(grupo.seccion),
    nombre: grupo.seccion,
    platos: grupo.items,
  }));
}

// ---------------------------------------------------------------------------
// El armado: qué platos van y en qué grupo
// ---------------------------------------------------------------------------

/*
  La carta impresa la arma el feriante aparte de las secciones del stand
  (pedido del 2/12/2026): elige qué platos van y los pone en grupos con el
  nombre que quiera, en el orden que quiera. Se guarda sólo eso —los ids de los
  platos—; los nombres y los precios salen siempre del plato.

  Un plato que no está en ningún grupo ni entre los que dejó afuera es nuevo:
  lo cargó después de armarla. No va hasta que lo ponga, y la pantalla le
  avisa: una carta impresa es una elección, no un volcado del catálogo.
*/

export interface GrupoDeCarta {
  /** Para la pantalla: el nombre se puede repetir o estar vacío. */
  id: string;
  /** Vacío: el grupo va sin título. */
  nombre: string;
  /** Los ids de los platos, en orden. */
  platos: string[];
}

export interface ArmadoDeCarta {
  grupos: GrupoDeCarta[];
  /** Los platos que eligió no poner. */
  fuera: string[];
}

export const MAXIMO_DE_GRUPOS = 30;
export const LARGO_DEL_NOMBRE_DE_GRUPO = 60;

/** La primera vez: como la carta del stand, con todo adentro. */
export function armadoInicial(
  platos: ReadonlyArray<{ id: string; seccion: string | null }>,
): ArmadoDeCarta {
  return {
    grupos: agruparPorSeccion(platos).map((grupo, indice) => ({
      id: `g${indice + 1}`,
      nombre: grupo.seccion ?? "",
      platos: grupo.items.map((plato) => plato.id),
    })),
    fuera: [],
  };
}

/**
 * Lo guardado o lo que manda la pantalla, limpio: sin platos que ya no están
 * (los borró o los despublicó), sin el mismo plato dos veces y con nombres
 * cortos. Lo que no tiene forma de armado vuelve vacío.
 */
export function armadoSaneado(
  valor: { grupos?: unknown; fuera?: unknown } | null | undefined,
  idsDePlatos: readonly string[],
): ArmadoDeCarta {
  const existen = new Set(idsDePlatos);
  const usados = new Set<string>();
  const idsDeGrupos = new Set<string>();
  // Un plato va en un solo lugar: el primero donde aparece.
  const tomar = (lista: unknown): string[] =>
    (Array.isArray(lista) ? lista : []).filter((id): id is string => {
      if (typeof id !== "string" || !existen.has(id) || usados.has(id)) {
        return false;
      }
      usados.add(id);
      return true;
    });

  const grupos = (Array.isArray(valor?.grupos) ? valor.grupos : [])
    .slice(0, MAXIMO_DE_GRUPOS)
    .filter(
      (grupo): grupo is Record<string, unknown> =>
        typeof grupo === "object" && grupo !== null,
    )
    .map((grupo, indice) => {
      let id =
        typeof grupo.id === "string" && /^[\w-]{1,40}$/.test(grupo.id)
          ? grupo.id
          : `g${indice + 1}`;
      while (idsDeGrupos.has(id)) id = `${id}-${indice + 1}`;
      idsDeGrupos.add(id);
      return {
        id,
        nombre:
          typeof grupo.nombre === "string"
            ? grupo.nombre
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, LARGO_DEL_NOMBRE_DE_GRUPO)
            : "",
        platos: tomar(grupo.platos),
      };
    });

  return { grupos, fuera: tomar(valor?.fuera) };
}

/** Los que cargó después de armarla: ni en un grupo ni afuera. */
export function platosNuevos(
  armado: ArmadoDeCarta,
  idsDePlatos: readonly string[],
): string[] {
  const ubicados = new Set([
    ...armado.grupos.flatMap((grupo) => grupo.platos),
    ...armado.fuera,
  ]);
  return idsDePlatos.filter((id) => !ubicados.has(id));
}

/*
  Las movidas de la pantalla. Devuelven un armado nuevo: el de antes no se
  toca, porque es el estado de React.
*/

/** El destino «No va». Con dos puntos, que un id de grupo no puede tener. */
export const FUERA = ":fuera";

/** Lo saca de donde esté y lo pone al final de `destino` (un grupo o `FUERA`). */
export function ponerPlato(
  armado: ArmadoDeCarta,
  plato: string,
  destino: string,
): ArmadoDeCarta {
  const sin = (lista: string[]) => lista.filter((id) => id !== plato);
  const existe = armado.grupos.some((grupo) => grupo.id === destino);
  return {
    grupos: armado.grupos.map((grupo) => ({
      ...grupo,
      platos:
        grupo.id === destino
          ? [...sin(grupo.platos), plato]
          : sin(grupo.platos),
    })),
    fuera: existe ? sin(armado.fuera) : [...sin(armado.fuera), plato],
  };
}

/** Cambia de lugar un plato dentro de su grupo. */
export function moverEnElGrupo(
  armado: ArmadoDeCarta,
  grupo: string,
  desde: number,
  hasta: number,
): ArmadoDeCarta {
  return {
    ...armado,
    grupos: armado.grupos.map((otro) =>
      otro.id === grupo
        ? { ...otro, platos: mover(otro.platos, desde, hasta) }
        : otro,
    ),
  };
}

export function moverGrupo(
  armado: ArmadoDeCarta,
  desde: number,
  hasta: number,
): ArmadoDeCarta {
  return { ...armado, grupos: mover(armado.grupos, desde, hasta) };
}

export function renombrarGrupo(
  armado: ArmadoDeCarta,
  grupo: string,
  nombre: string,
): ArmadoDeCarta {
  return {
    ...armado,
    grupos: armado.grupos.map((otro) =>
      otro.id === grupo
        ? { ...otro, nombre: nombre.slice(0, LARGO_DEL_NOMBRE_DE_GRUPO) }
        : otro,
    ),
  };
}

/** Un grupo vacío al final, con el primer id libre. */
export function agregarGrupo(armado: ArmadoDeCarta): {
  armado: ArmadoDeCarta;
  id: string;
} {
  const usados = new Set(armado.grupos.map((grupo) => grupo.id));
  let numero = armado.grupos.length + 1;
  while (usados.has(`g${numero}`)) numero += 1;
  const id = `g${numero}`;
  return {
    armado: {
      ...armado,
      grupos: [...armado.grupos, { id, nombre: "", platos: [] }],
    },
    id,
  };
}

/** Saca el grupo; sus platos pasan a «No va», para que no se pierdan. */
export function quitarGrupo(
  armado: ArmadoDeCarta,
  grupo: string,
): ArmadoDeCarta {
  const quitado = armado.grupos.find((otro) => otro.id === grupo);
  return {
    grupos: armado.grupos.filter((otro) => otro.id !== grupo),
    fuera: [...armado.fuera, ...(quitado?.platos ?? [])],
  };
}

/** Las secciones del PDF, en el orden del armado. Los grupos vacíos no van. */
export function seccionesDelArmado(
  armado: ArmadoDeCarta,
  platos: ReadonlyMap<string, PlatoDeCarta>,
): SeccionDeCarta[] {
  return armado.grupos
    .map((grupo) => ({
      clave: grupo.id,
      nombre: grupo.nombre.trim() || null,
      platos: grupo.platos
        .map((id) => platos.get(id))
        .filter((plato): plato is PlatoDeCarta => plato !== undefined),
    }))
    .filter((seccion) => seccion.platos.length > 0);
}

/**
 * La descripción para la carta impresa: la primera oración, y si es larga, la
 * parte que entra cortada entre palabras. La descripción del stand online
 * puede ser un párrafo; en papel, al lado de un precio, sobra.
 */
export function descripcionCorta(
  texto: string | null | undefined,
  maximo = 110,
): string | null {
  const limpio = texto?.replace(/\s+/g, " ").trim();
  if (!limpio) return null;
  const oracion = limpio.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? limpio;
  if (oracion.length <= maximo) return oracion;
  const cortado = oracion.slice(0, maximo + 1);
  const espacio = cortado.lastIndexOf(" ");
  return `${(espacio > maximo * 0.6 ? cortado.slice(0, espacio) : oracion.slice(0, maximo)).replace(/[\s,;:.-]+$/, "")}…`;
}

/** «$ 6.750»; con centavos sólo si los tiene. */
export function precioDeCarta(precio: number | null): string | null {
  if (precio === null || !Number.isFinite(precio) || precio <= 0) return null;
  return formatearMoneda(precio, { centavos: !Number.isInteger(precio) });
}

/**
 * Cuánto ocupa una sección, a ojo: un renglón por plato, más los de la
 * descripción, más el título. Sirve sólo para repartir parejo entre las dos
 * caras de adentro; si entra o no lo dice el PDF armado (`carta-pdf.tsx`).
 */
export function pesoDeSeccion(seccion: SeccionDeCarta): number {
  const platos = seccion.platos.reduce((suma, plato) => {
    const descripcion = descripcionCorta(plato.descripcion);
    return (
      suma + 1 + (descripcion ? Math.ceil(descripcion.length / 60) * 0.8 : 0)
    );
  }, 0);
  return platos + (seccion.nombre ? 2.4 : 0);
}

/**
 * En qué sección empieza la cara derecha de adentro, para que las dos queden
 * parejas y ninguna sección quede partida. `null` si hay una sola sección: ahí
 * la carta corre sola de una cara a la otra.
 */
export function corteParejo(
  secciones: readonly SeccionDeCarta[],
): number | null {
  if (secciones.length < 2) return null;
  const pesos = secciones.map(pesoDeSeccion);
  const total = pesos.reduce((a, b) => a + b, 0);
  let mejor = 1;
  let menorDiferencia = Number.POSITIVE_INFINITY;
  let izquierda = 0;
  for (let corte = 1; corte < secciones.length; corte++) {
    izquierda += pesos[corte - 1]!;
    const diferencia = Math.abs(total - 2 * izquierda);
    if (diferencia < menorDiferencia) {
      menorDiferencia = diferencia;
      mejor = corte;
    }
  }
  return mejor;
}

// ---------------------------------------------------------------------------
// La hoja
// ---------------------------------------------------------------------------

/**
 * Qué cara va en cada mitad de cada lado de la hoja, con los números de página
 * del PDF de caras sueltas: 0 la tapa, 1 y 2 adentro, 3 la contratapa.
 *
 * Doblada al medio con la tapa adelante, al abrirla la cara izquierda de
 * adentro es el dorso de la tapa. Por eso, impresa doble faz girando por el
 * borde corto, afuera va la contratapa a la izquierda y la tapa a la derecha.
 */
export const CARAS_DE_LA_HOJA = [
  { izquierda: 3, derecha: 0 },
  { izquierda: 1, derecha: 2 },
] as const;

/** Medidas en puntos PDF (1/72 de pulgada). */
export const A4_APAISADA = { ancho: 841.89, alto: 595.28 } as const;
export const A5 = { ancho: 419.53, alto: 595.28 } as const;

/**
 * La ilustración de la tapa ocupa todo el ancho con esta proporción, así entra
 * sin recortes. El texto es lo que se le pide al modelo de imagen.
 */
export const PROPORCION_DE_LA_ILUSTRACION = {
  texto: "5:4",
  valor: 5 / 4,
} as const;

// ---------------------------------------------------------------------------
// El cupo de «Diseñar con IA»
// ---------------------------------------------------------------------------

/**
 * Tres diseños cada 30 días por feriante (pedido del 2/12/2026): menos que la
 * imagen publicitaria, porque una carta se imprime y dura semanas. La ventana
 * corre como la de la publicidad: cada diseño deja lugar para otro 30 días
 * después de hecho.
 */
export const DISENOS_POR_PERIODO = 3;
export const DIAS_DEL_PERIODO_DE_DISENO = 30;
export const PERIODO_DE_DISENO_MS =
  DIAS_DEL_PERIODO_DE_DISENO * 24 * 60 * 60 * 1000;

/** El cupo a partir de cuándo hizo los diseños del período. */
export function cupoDeDisenos(hechos: Date[], ahora: Date): CupoDePublicidad {
  return cupoDePublicidad(hechos, ahora, {
    cuantas: DISENOS_POR_PERIODO,
    periodoMs: PERIODO_DE_DISENO_MS,
  });
}
