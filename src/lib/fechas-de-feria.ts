import type { EstadoEdicion } from "@prisma/client";

import type { EtapaEdicion } from "@/lib/consultas";
import { formatearRangoFechas } from "@/lib/format";
import type { TonoBadge } from "@/lib/labels";

/**
 * Las fechas de una feria, como las ve quien administra el sitio.
 *
 * En la base cada fecha es una `EdicionFeria` con un `estado` de cuatro
 * valores, pero dos de ellos —«En curso» y «Finalizada»— ya los dicen las
 * fechas: el sitio público los deriva con `etapaDeEdicion` y no mira lo
 * guardado. Lo único que de verdad decide una persona es si la fecha se
 * muestra o no. Por eso el panel pregunta sólo eso y calcula el resto.
 *
 * Sin nada de la base adentro: el formulario, que es de cliente, también lo
 * usa. Por eso la etapa llega calculada en lugar de importar `consultas.ts`.
 */

/** Los estados guardados que se muestran en el sitio (ver `EDICIONES_PUBLICAS`). */
export function fechaVisible(estado: EstadoEdicion): boolean {
  return estado === "PUBLICADA" || estado === "EN_CURSO";
}

/**
 * El estado a guardar según la respuesta a «¿Se ve en el sitio?».
 *
 * Si la respuesta no cambia lo que ya estaba, se conserva el valor guardado:
 * una fecha vieja marcada «En curso» o «Finalizada» se sigue comportando
 * igual aunque alguien la abra y la guarde sin tocar nada.
 */
export function estadoSegunVisibilidad(
  seVe: boolean,
  anterior?: EstadoEdicion,
): EstadoEdicion {
  if (anterior && fechaVisible(anterior) === seVe) return anterior;
  return seVe ? "PUBLICADA" : "BORRADOR";
}

export interface SituacionDeFecha {
  texto: string;
  tono: TonoBadge;
  conPunto: boolean;
}

/** Lo que dice el cartelito de una fecha en el panel. */
export function situacionDeFecha(
  etapa: EtapaEdicion,
  estado: EstadoEdicion,
): SituacionDeFecha {
  if (etapa === "FINALIZADA")
    return { texto: "Terminó", tono: "neutro", conPunto: false };
  if (!fechaVisible(estado))
    return { texto: "No se ve en el sitio", tono: "amarillo", conPunto: false };
  if (etapa === "EN_CURSO")
    return { texto: "Pasando ahora", tono: "verde", conPunto: true };
  return { texto: "Se ve en el sitio", tono: "azul", conPunto: false };
}

/**
 * Cómo se nombra una fecha: su nombre si lo tiene y, si no, los días.
 *
 * «Edición sin nombre» no le decía nada a nadie; los días son lo que la
 * distingue de las otras fechas de la misma feria.
 */
export function nombreDeFecha(edicion: {
  nombre: string | null;
  fechaInicio: Date;
  fechaFin: Date;
}): string {
  if (edicion.nombre) return edicion.nombre;
  const rango = formatearRangoFechas(edicion.fechaInicio, edicion.fechaFin);
  return rango.charAt(0).toUpperCase() + rango.slice(1);
}

/** «1 anotado», «3 anotados». */
export function contar(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}
