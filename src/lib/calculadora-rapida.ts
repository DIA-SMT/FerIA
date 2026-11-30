import { redondearPrecio } from "@/lib/costos";

/*
  La calculadora rápida de «Precios y costos» (pedido del 30/11/2026).

  Las fichas de costos, con Migue o a mano, arman la cuenta entera: insumos,
  tiempo, lo que cuesta ir a la feria. Esto es lo otro: la cuenta en el
  momento, con dos números y dos deslizadores, para contestar «¿a cuánto lo
  vendo?» o «¿me conviene hacer un 15 % de descuento?» sin cargar nada.

  El margen es sobre el precio de venta, no sobre el costo: de cada $100 que
  cobra, cuántos le quedan. Es como se habla de margen en un comercio, y es
  distinto del «le ganás» de las fichas, que va sobre el costo; por eso la
  pantalla lo dice con esas palabras.

  No guarda nada ni toca la base: corre entera en el navegador.
*/

export const MARGEN_MAXIMO = 90;
export const DESCUENTO_MAXIMO = 70;

export interface CuentaRapida {
  costoTotal: number;
  precioSugerido: number;
  /** El sugerido llevado a un número que se cobra sin vuelto raro. */
  precioRedondeado: number;
  gananciaPorUnidad: number;
  precioPromocional: number;
  /** Lo que queda por unidad con el descuento. Negativo es que pierde. */
  resultadoPromocional: number;
  /** Lo que deja de ganar por unidad por el descuento. */
  resignado: number;
}

/** Dos decimales, que es lo que tiene la plata. */
function centavos(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * Lee un importe como lo escribe alguien en Argentina: «3500», «3.500»,
 * «3.500,50», «$ 1200». Devuelve `null` si no es un número o es negativo.
 *
 * El punto solo es de miles cuando separa grupos de tres («3.500», «12.000»),
 * y si no, es decimal («3.5»): un celular con el teclado en inglés lo pone
 * así.
 */
export function leerImporte(texto: string): number | null {
  const limpio = texto.replace(/[$\s]/g, "");
  if (!limpio) return null;
  let normal: string;
  if (limpio.includes(",")) {
    normal = limpio.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) {
    normal = limpio.replace(/\./g, "");
  } else {
    normal = limpio;
  }
  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  const numero = Number(normal);
  return Number.isFinite(numero) ? numero : null;
}

/** La cuenta. `margen` y `descuento` en porcentaje (30 es 30 %). */
export function calcularRapido({
  costo,
  gastos,
  margen,
  descuento,
}: {
  costo: number;
  gastos: number;
  margen: number;
  descuento: number;
}): CuentaRapida {
  const costoTotal = centavos(Math.max(0, costo) + Math.max(0, gastos));
  const margenAcotado = Math.min(Math.max(margen, 0), MARGEN_MAXIMO) / 100;
  const descuentoAcotado =
    Math.min(Math.max(descuento, 0), DESCUENTO_MAXIMO) / 100;

  const precioSugerido = centavos(costoTotal / (1 - margenAcotado));
  const precioPromocional = centavos(precioSugerido * (1 - descuentoAcotado));
  return {
    costoTotal,
    precioSugerido,
    precioRedondeado: redondearPrecio(precioSugerido),
    gananciaPorUnidad: centavos(precioSugerido - costoTotal),
    precioPromocional,
    resultadoPromocional: centavos(precioPromocional - costoTotal),
    resignado: centavos(precioSugerido - precioPromocional),
  };
}
