"use server";

import {
  esSemillaValida,
  POR_TANDA,
  productosDeDescubri,
  type ProductoDelFeed,
} from "@/lib/descubri-datos";

/**
 * La tanda siguiente de «Descubrí»: la pide el feed cuando el vecino se acerca
 * al final de lo que ya tiene. Es pública, como la página, y no devuelve nada
 * que no esté ya en los stands.
 *
 * `desde` es cuántos ya tiene, y `semilla` el día con el que empezó (ver
 * `semillaDeHoy`). Con datos que no tienen sentido devuelve una lista vacía,
 * que para el feed es «no hay más».
 */
export async function masDeDescubri(
  semilla: string,
  desde: number,
): Promise<ProductoDelFeed[]> {
  if (
    typeof semilla !== "string" ||
    !esSemillaValida(semilla) ||
    !Number.isInteger(desde) ||
    desde < 0 ||
    desde > 10_000
  ) {
    return [];
  }
  const lista = await productosDeDescubri(semilla);
  return lista.slice(desde, desde + POR_TANDA);
}
