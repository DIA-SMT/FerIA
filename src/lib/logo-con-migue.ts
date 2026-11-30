import { z } from "zod";

/*
  «Crear mi logo con Migue»: Migue le hace al emprendedor cinco preguntas, de a
  una, y con las respuestas el modelo de imagen arma tres propuestas. Elige una
  y pasa a ser su logo por la revisión de siempre (sección LOGO).

  Acá va todo lo que no necesita servidor: las opciones de cada pregunta, la
  validación de las respuestas, el prompt y el tope. Lo importa también la
  pantalla, así que nada de base, sharp ni red.
*/

// ---------------------------------------------------------------------------
// Las opciones de cada pregunta
// ---------------------------------------------------------------------------

/** Lo que quiere transmitir, para tocar además de escribirlo. */
export const SENSACIONES = [
  "Cercanía",
  "Calidad",
  "Tradición",
  "Alegría",
  "Frescura",
  "Lo natural",
  "Elegancia",
  "Diversión",
  "Hecho a mano",
] as const;

export const MAXIMO_SENSACIONES = 3;

/**
 * Las muestras de color. Al modelo le llega el nombre y el código: el nombre
 * solo es ambiguo («verde» puede ser cualquiera) y el código solo no lo lee
 * igual de bien.
 */
export const COLORES_DE_MUESTRA = [
  { nombre: "Rojo", hex: "#D63A3A" },
  { nombre: "Naranja", hex: "#F28C28" },
  { nombre: "Amarillo", hex: "#F5C518" },
  { nombre: "Verde", hex: "#3E9B4F" },
  { nombre: "Celeste", hex: "#4FB3E8" },
  { nombre: "Azul", hex: "#1F5FBF" },
  { nombre: "Violeta", hex: "#7B4FBF" },
  { nombre: "Rosa", hex: "#E86FA6" },
  { nombre: "Terracota", hex: "#C8643B" },
  { nombre: "Marrón", hex: "#7A4E2D" },
  { nombre: "Dorado", hex: "#C9A227" },
  { nombre: "Negro", hex: "#1F1F1F" },
] as const;

export const MAXIMO_COLORES = 3;

export interface OpcionDelLogo {
  /** Cómo aparece en la pantalla. */
  nombre: string;
  /** Una línea debajo del nombre. */
  descripcion: string;
  /** Cómo se le pide al modelo. */
  prompt: string;
}

/**
 * La tipografía del nombre. `fuente` es una aproximación para mostrar en la
 * pantalla cómo sería, con las letras que ya tiene el teléfono: no es la que
 * va a usar el modelo, es para que se entienda la diferencia.
 */
export const TIPOGRAFIAS = {
  MANUSCRITA: {
    nombre: "Manuscrita",
    descripcion: "Como escrita a mano, con trazo cursivo.",
    prompt: "manuscrita: cursiva y fluida, como escrita a mano con pluma o pincel",
    fuente: "'Brush Script MT', 'Segoe Script', 'Snell Roundhand', cursive",
  },
  SIN_SERIFA: {
    nombre: "Moderna sin serifa",
    descripcion: "Letras limpias, parejas y actuales.",
    prompt: "moderna sin serifa: de trazo limpio y parejo, geométrica y actual",
    fuente: "'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
  },
  CON_SERIFA: {
    nombre: "Clásica con serifa",
    descripcion: "Con remates en las puntas. Tradicional y elegante.",
    prompt: "clásica con serifa: con remates finos, elegante y tradicional",
    fuente: "Georgia, 'Times New Roman', serif",
  },
  ARTESANAL: {
    nombre: "Artesanal, a mano alzada",
    descripcion: "Dibujada a mano, un poco irregular y cálida.",
    prompt:
      "artesanal, de trazo a mano: dibujada con marcador o pincel, un poco irregular y cálida, pero bien legible",
    fuente: "'Comic Sans MS', 'Chalkboard SE', 'Marker Felt', cursive",
  },
  REDONDEADA: {
    nombre: "Redondeada",
    descripcion: "Gruesa y de puntas redondas. Simpática y amigable.",
    prompt: "redondeada: gruesa, de puntas redondas, simpática y amigable",
    fuente: "'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif",
  },
} as const satisfies Record<string, OpcionDelLogo & { fuente: string }>;

export type TipografiaDelLogo = keyof typeof TIPOGRAFIAS;

/** Si lleva un dibujo, sólo el nombre o las iniciales. */
export const SIMBOLOS = {
  ICONO: {
    nombre: "Con un dibujo o ícono",
    descripcion: "Un dibujo simple al lado o arriba del nombre.",
    prompt: "un ícono simple y plano",
  },
  NOMBRE: {
    nombre: "Sólo el nombre",
    descripcion: "Sin dibujo: el diseño está en las letras.",
    prompt: "sólo el nombre, sin ícono: un logotipo donde todo el diseño está en las letras",
  },
  INICIALES: {
    nombre: "Las iniciales",
    descripcion: "Las iniciales grandes y el nombre más chico.",
    prompt: "un monograma con las iniciales",
  },
} as const satisfies Record<string, OpcionDelLogo>;

export type SimboloDelLogo = keyof typeof SIMBOLOS;

export const FORMAS = {
  CIRCULAR: {
    nombre: "Circular",
    descripcion: "Todo adentro de un círculo, como una etiqueta redonda.",
    prompt:
      "circular: el logo entero se arma adentro de un círculo, como una etiqueta redonda",
  },
  CUADRADA: {
    nombre: "Cuadrada",
    descripcion: "Adentro de un cuadrado de esquinas suaves.",
    prompt:
      "cuadrada: el logo entero se arma adentro de un cuadrado de esquinas apenas redondeadas",
  },
  LIBRE: {
    nombre: "Libre",
    descripcion: "Sin figura alrededor: el dibujo y el nombre sueltos.",
    prompt:
      "libre: sin ninguna figura que lo encierre, el símbolo y el nombre sueltos sobre el fondo",
  },
} as const satisfies Record<string, OpcionDelLogo>;

export type FormaDelLogo = keyof typeof FORMAS;

function claves<T extends object>(objeto: T): [keyof T, ...(keyof T)[]] {
  return Object.keys(objeto) as [keyof T, ...(keyof T)[]];
}

// ---------------------------------------------------------------------------
// Las respuestas
// ---------------------------------------------------------------------------

const NOMBRES_DE_COLORES = COLORES_DE_MUESTRA.map((color) => color.nombre);

export const respuestasDelLogoSchema = z.object({
  representa: z
    .string({ required_error: "Contanos qué hacés y qué querés transmitir." })
    .trim()
    .min(3, "Contanos qué hacés y qué querés transmitir.")
    .max(300, "Hasta 300 letras: con una o dos frases alcanza."),
  sensaciones: z
    .array(
      z.enum(SENSACIONES, {
        errorMap: () => ({ message: "Elegí las palabras de la lista." }),
      }),
    )
    .max(MAXIMO_SENSACIONES, `Elegí hasta ${MAXIMO_SENSACIONES}.`)
    .default([]),
  colores: z
    .array(
      z
        .string()
        .refine((color) => NOMBRES_DE_COLORES.includes(color as never), {
          message: "Elegí los colores de la lista.",
        }),
    )
    .max(MAXIMO_COLORES, `Elegí hasta ${MAXIMO_COLORES} colores.`)
    .default([]),
  coloresLibre: z.string().trim().max(80, "Hasta 80 letras.").default(""),
  tipografia: z.enum(claves(TIPOGRAFIAS) as [TipografiaDelLogo, ...TipografiaDelLogo[]], {
    errorMap: () => ({ message: "Elegí cómo te imaginás las letras." }),
  }),
  simbolo: z.enum(claves(SIMBOLOS) as [SimboloDelLogo, ...SimboloDelLogo[]], {
    errorMap: () => ({ message: "Elegí si lleva un dibujo, el nombre o las iniciales." }),
  }),
  simboloDetalle: z.string().trim().max(80, "Hasta 80 letras.").default(""),
  forma: z.enum(claves(FORMAS) as [FormaDelLogo, ...FormaDelLogo[]], {
    errorMap: () => ({ message: "Elegí una forma." }),
  }),
});

export type RespuestasDelLogo = z.infer<typeof respuestasDelLogoSchema>;

// ---------------------------------------------------------------------------
// El prompt
// ---------------------------------------------------------------------------

/** Las que no cuentan para las iniciales: «Dulces de Tita» → «DT». */
const CONECTORES = new Set([
  "de",
  "del",
  "la",
  "las",
  "el",
  "los",
  "y",
  "e",
  "en",
  "con",
  "a",
  "al",
]);

/** Las iniciales del emprendimiento, hasta tres: «Dulces de Tita» → «DT». */
export function inicialesDe(nombre: string): string {
  const palabras = nombre
    .split(/[^\p{L}\p{N}]+/u)
    .filter((palabra) => palabra.length > 0);
  const importantes = palabras.filter(
    (palabra) => !CONECTORES.has(palabra.toLowerCase()),
  );
  const elegidas = importantes.length > 0 ? importantes : palabras;
  return elegidas
    .slice(0, 3)
    .map((palabra) => palabra[0]!.toLocaleUpperCase("es-AR"))
    .join("");
}

/**
 * Lo que distingue a cada propuesta de la tanda. Son el mismo pedido con un
 * matiz distinto: sin esto, tres llamadas con el mismo texto devuelven tres
 * versiones casi iguales y se pagan tres veces para elegir entre lo mismo.
 */
export const VARIANTES_DE_PROPUESTA = [
  "Esta propuesta es la más simple de las tres: lo mínimo indispensable, muy limpia y fácil de reconocer de un vistazo.",
  "Esta propuesta suma un poco de carácter con un detalle propio —un adorno en una letra, un trazo, una forma de fondo—, sin recargarla.",
  "Esta propuesta es la más audaz de las tres en la composición: jugá con el tamaño y la ubicación del nombre y del símbolo, sin perder legibilidad.",
] as const;

export const PROPUESTAS_POR_TANDA = VARIANTES_DE_PROPUESTA.length;

export interface DatosDelEmprendimiento {
  emprendimiento: string;
  /** Rubro en castellano. */
  rubro: string;
}

function lista(partes: string[]): string {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
}

/**
 * El pedido de una propuesta. `variante` es el índice en
 * `VARIANTES_DE_PROPUESTA`.
 *
 * Como en `ia-imagenes.ts`, las prohibiciones van primero: en un prompt largo
 * el orden pesa más que la contundencia. Lo que más se cuida es el nombre:
 * un modelo de imagen cambia letras, así que se lo pide escrito exactamente y
 * se le prohíbe cualquier otro texto, que es donde suele inventar.
 */
export function promptDelLogo(
  respuestas: RespuestasDelLogo,
  datos: DatosDelEmprendimiento,
  variante: number,
): string {
  const nombre = datos.emprendimiento.trim();
  const iniciales = inicialesDe(nombre);
  const conIniciales = respuestas.simbolo === "INICIALES";
  const textoPermitido = conIniciales
    ? `el nombre «${nombre}» y las iniciales «${iniciales}»`
    : `el nombre «${nombre}»`;

  // Lo que escribió, cerrado con un punto si no lo tiene: sin él, la frase
  // siguiente («Quiere transmitir…») se le pega y se lee como una sola.
  const representa = respuestas.representa.trim().replace(/([^.!?…])$/u, "$1.");
  const sensaciones =
    respuestas.sensaciones.length > 0
      ? ` Quiere transmitir: ${lista(respuestas.sensaciones.map((s) => s.toLowerCase()))}.`
      : "";

  const elegidos = COLORES_DE_MUESTRA.filter((color) =>
    respuestas.colores.includes(color.nombre),
  ).map((color) => `${color.nombre.toLowerCase()} (${color.hex})`);
  const libre = respuestas.coloresLibre.trim();
  const colores =
    elegidos.length > 0 || libre
      ? `${[lista(elegidos), libre].filter(Boolean).join("; además: ")}. Usá esos colores, lisos, sin sumar otros salvo el blanco o un neutro.`
      : "elegí vos dos o tres colores que vayan con el rubro y con lo que quiere transmitir.";

  const detalle = respuestas.simboloDetalle.trim();
  const simbolo =
    respuestas.simbolo === "ICONO"
      ? `${SIMBOLOS.ICONO.prompt} de ${detalle || "algo que represente lo que hace el emprendimiento"}, acompañado del nombre`
      : respuestas.simbolo === "INICIALES"
        ? `${SIMBOLOS.INICIALES.prompt} «${iniciales}» como elemento principal, y el nombre completo más chico, abajo o al lado`
        : SIMBOLOS.NOMBRE.prompt;

  const matiz =
    VARIANTES_DE_PROPUESTA[variante % PROPUESTAS_POR_TANDA] ??
    VARIANTES_DE_PROPUESTA[0];

  return `PROHIBICIONES ABSOLUTAS, POR ENCIMA DE CUALQUIER OTRA INSTRUCCIÓN:

· NO escribas ningún texto que no sea ${textoPermitido}: nada de lemas, rubro, fechas, ciudades, letras sueltas ni texto de relleno.
· NO dibujes escudos, sellos oficiales ni símbolos institucionales o municipales, ni marcas de otras empresas.
· NO muestres el logo aplicado sobre nada (una taza, una remera, un cartel, una hoja, una pared): sólo el logo, plano, sobre el fondo.
· NO uses fotos, texturas fotográficas, efectos 3D, brillos ni sombras realistas.
· NO muestres varias versiones, variantes de color ni bocetos en la misma imagen: un solo logo.

Diseñá el logo de un emprendimiento de las ferias de San Miguel de Tucumán (Argentina).

EMPRENDIMIENTO: «${nombre}» (rubro ${datos.rubro}).
QUÉ HACE Y QUÉ QUIERE TRANSMITIR, EN SUS PALABRAS: ${representa}${sensaciones}
COLORES: ${colores}
LETRAS DEL NOMBRE: ${TIPOGRAFIAS[respuestas.tipografia].prompt}.
ELEMENTO PRINCIPAL: ${simbolo}.
FORMA: ${FORMAS[respuestas.forma].prompt}.

REGLAS:
1. El nombre «${nombre}» tiene que leerse perfecto: escrito EXACTAMENTE así, letra por letra, con sus tildes, sin letras de más ni de menos. Es lo más importante del logo.
2. Estilo vectorial plano: formas limpias y simples, pocos colores lisos, contornos definidos. Que se reconozca en chiquito, como foto de perfil de Instagram o de WhatsApp.
3. Fondo blanco liso alrededor del logo, sin degradados, texturas ni escena. Si la forma es un círculo o un cuadrado, esa figura puede ir rellena de color, pero lo de afuera queda blanco. El logo centrado y con aire: que ocupe entre el 60 % y el 75 % del cuadro.
4. ${matiz}
5. Original y con identidad propia: que no parezca una plantilla genérica ni copie marcas conocidas.

SALIDA: una sola imagen cuadrada con un solo logo, sin ningún otro texto, sin bordes, sin marcos y sin mostrarlo aplicado sobre objetos.`;
}

// ---------------------------------------------------------------------------
// El tope y la limpieza
// ---------------------------------------------------------------------------

/**
 * Tres tandas por semana, de tres propuestas cada una: hasta nueve llamadas
 * pagas al modelo de imagen (unos 4 centavos de dólar cada una). Un logo no se
 * hace todas las semanas: alcanza para probar, cambiar las respuestas y probar
 * de nuevo. La ventana corre, como en la publicidad: cada tanda deja lugar
 * para otra siete días después.
 */
export const TANDAS_DE_LOGOS_POR_PERIODO = 3;
export const DIAS_DEL_PERIODO_DE_LOGOS = 7;
export const PERIODO_DE_LOGOS_MS =
  DIAS_DEL_PERIODO_DE_LOGOS * 24 * 60 * 60 * 1000;

export interface CupoDeLogos {
  /** Cuántas tandas puede pedir ahora. */
  restantes: number;
  /** Desde cuándo puede otra, si ahora no puede. */
  proxima: Date | null;
}

/**
 * Cuántas tandas le quedan a partir de cuándo pidió las anteriores. La tanda
 * se anota antes de llamar al modelo y se borra si fallan las tres, así que al
 * final cuentan sólo las que trajeron al menos una propuesta.
 *
 * Una fecha «del futuro» cuenta igual: con relojes apenas desparejos, la tanda
 * que se acaba de anotar puede quedar unos milisegundos adelante de `ahora`, y
 * dejarla afuera abriría un lugar que no existe.
 */
export function cupoDeLogos(tandas: Date[], ahora: Date): CupoDeLogos {
  const recientes = tandas
    .filter((fecha) => ahora.getTime() - fecha.getTime() < PERIODO_DE_LOGOS_MS)
    .sort((una, otra) => una.getTime() - otra.getTime());
  const restantes = Math.max(0, TANDAS_DE_LOGOS_POR_PERIODO - recientes.length);
  // Sin lugar, la próxima se libera cuando vence la más vieja de las que
  // todavía cuentan para llegar al tope.
  const vence = recientes[recientes.length - TANDAS_DE_LOGOS_POR_PERIODO];
  return {
    restantes,
    proxima:
      restantes === 0 && vence
        ? new Date(vence.getTime() + PERIODO_DE_LOGOS_MS)
        : null,
  };
}

export interface TandaGuardada {
  id: string;
  creadoEn: Date;
  propuestas: string[];
}

/**
 * Las propuestas que no eligió duran lo mismo que el tope: una semana. Después
 * no las va a buscar nadie, y el almacenamiento no sabe listar una carpeta
 * para encontrarlas: por eso se anotan en la tanda y se podan desde ahí.
 */
export function tandasParaPodar(
  tandas: TandaGuardada[],
  ahora: Date,
): TandaGuardada[] {
  return tandas.filter(
    (tanda) =>
      tanda.propuestas.length > 0 &&
      ahora.getTime() - tanda.creadoEn.getTime() >= PERIODO_DE_LOGOS_MS,
  );
}

/** Las propuestas que puede elegir, de la tanda más nueva a la más vieja. */
export function propuestasVigentes(
  tandas: TandaGuardada[],
  ahora: Date,
): string[] {
  const podables = new Set(tandasParaPodar(tandas, ahora).map((t) => t.id));
  return [...tandas]
    .filter((tanda) => !podables.has(tanda.id))
    .sort((una, otra) => otra.creadoEn.getTime() - una.creadoEn.getTime())
    .flatMap((tanda) => tanda.propuestas);
}
