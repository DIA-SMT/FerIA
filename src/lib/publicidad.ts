/**
 * Lo que comparten la acción que genera la imagen publicitaria, su ruta y la
 * pantalla de «Compartir». Aparte porque la acción es `"use server"` —sólo
 * puede exportar funciones— y `ia-publicidad.ts` usa sharp y el cliente de IA,
 * que no pueden ir al navegador.
 */

export type FormatoPublicidad = "publicacion" | "historia";

/** Con más de tres productos la escena se amontona y la IA los cambia más. */
export const MAXIMO_PRODUCTOS_PUBLICIDAD = 3;

/**
 * Tres imágenes cada tres días por feriante: cada escena es una llamada paga
 * al modelo de imagen (unos 4,5 centavos de dólar). La ventana corre: cada
 * imagen deja lugar para otra tres días después de generada.
 */
export const PUBLICIDADES_POR_PERIODO = 3;
export const DIAS_DEL_PERIODO = 3;

export const UN_PERIODO_MS = DIAS_DEL_PERIODO * 24 * 60 * 60 * 1000;

export interface CupoDePublicidad {
  /** Cuántas puede generar ahora. */
  restantes: number;
  /** Desde cuándo puede generar otra, si ahora no puede. */
  proxima: Date | null;
}

/**
 * El cupo a partir de cuándo generó las del período. Por defecto, el de la
 * imagen publicitaria; la carta para imprimir pasa el suyo.
 */
export function cupoDePublicidad(
  generadas: Date[],
  ahora: Date,
  {
    cuantas = PUBLICIDADES_POR_PERIODO,
    periodoMs = UN_PERIODO_MS,
  }: { cuantas?: number; periodoMs?: number } = {},
): CupoDePublicidad {
  const recientes = generadas
    .filter((fecha) => ahora.getTime() - fecha.getTime() < periodoMs)
    .sort((una, otra) => una.getTime() - otra.getTime());
  const restantes = Math.max(0, cuantas - recientes.length);
  // Si no le quedan, la próxima se libera cuando vence la más vieja de las
  // que cuentan.
  const vence = recientes[recientes.length - cuantas];
  return {
    restantes,
    proxima:
      restantes === 0 && vence ? new Date(vence.getTime() + periodoMs) : null,
  };
}

// ---------------------------------------------------------------------------
// El logo del emprendedor en la imagen publicitaria
// ---------------------------------------------------------------------------

/**
 * Dónde va el logo y qué tan grande, en cada formato.
 *
 * Arriba a la derecha en los dos, al costado del título, que se angosta para
 * dejarle lugar (`apartarTitulo`). Abajo está la tarjeta con el nombre y el
 * WhatsApp, y no se toca.
 *
 * En la historia baja un poco (`arriba`): en una historia de Instagram o un
 * estado de WhatsApp, la aplicación pone arriba de todo la barra de avance, la
 * foto y el nombre de la cuenta a la izquierda, y los tres puntos y la cruz a
 * la derecha, que en una esquina pegada al borde caerían encima del logo.
 * Más abajo de 140 queda libre de esa franja y todavía arriba de la escena,
 * que en la historia empieza pasando los 340.
 *
 * Más grande en la historia: se mira a pantalla completa y el alto es 1920,
 * contra 1350 de la publicación.
 */
const LOGO_POR_FORMATO: Record<
  FormatoPublicidad,
  { lado: number; margen: number; arriba: number }
> = {
  publicacion: { lado: 136, margen: 40, arriba: 40 },
  historia: { lado: 168, margen: 48, arriba: 140 },
};

/** El aire entre el recuadro del logo y el título. */
const AIRE_CON_EL_TITULO = 20;

export interface LogoEnLaPublicidad {
  /** Lado del recuadro blanco, en píxeles. */
  lado: number;
  /** Esquina superior izquierda del recuadro. */
  x: number;
  y: number;
  /** Redondeo de las esquinas del recuadro. */
  radio: number;
  /** Aire blanco entre el borde del recuadro y el logo. */
  relleno: number;
  /**
   * Cuánto se aparta el título de cada costado de la imagen para no pasar por
   * debajo del logo. Va igual de los dos lados, así el título sigue centrado.
   */
  apartarTitulo: number;
}

/** El lugar del logo en una imagen de `ancho` píxeles (1080 en las dos). */
export function logoEnLaPublicidad(
  formato: FormatoPublicidad,
  ancho: number,
): LogoEnLaPublicidad {
  const { lado, margen, arriba } = LOGO_POR_FORMATO[formato];
  return {
    lado,
    x: ancho - margen - lado,
    y: arriba,
    radio: Math.round(lado * 0.22),
    relleno: Math.round(lado * 0.09),
    apartarTitulo: margen + lado + AIRE_CON_EL_TITULO,
  };
}

/** «el jueves 27 de noviembre a las 14:20», en la hora de Tucumán. */
export function cuandoPuedeOtra(fecha: Date): string {
  const partes = new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Argentina/Tucuman",
  }).format(fecha);
  const hora = new Intl.DateTimeFormat("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Argentina/Tucuman",
  }).format(fecha);
  return `el ${partes.replace(",", "")} a las ${hora}`;
}

/**
 * El título partido en palabras, para que la imagen lo corte entre palabras y
 * nunca deje el emoji del final solo en un renglón: va pegado a la última
 * palabra, con un espacio común. (Con un espacio que no corta, el generador
 * de la imagen dejaba de reconocer el emoji y dibujaba un cuadradito.)
 */
export function palabrasDelTitular(texto: string): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  const ultima = palabras.at(-1);
  if (
    palabras.length >= 2 &&
    ultima &&
    /^(?:\p{Extended_Pictographic}|️|‍)+$/u.test(ultima)
  ) {
    palabras.splice(-2, 2, `${palabras.at(-2)} ${ultima}`);
  }
  return palabras;
}
