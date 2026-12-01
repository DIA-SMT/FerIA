import { prisma } from "@/lib/db";
import { inicioDelDiaEnZona } from "@/lib/format";
import { FOTOS_IA_POR_DIA } from "@/lib/fotos-producto";

/*
  El tope de «Mejorar imagen con IA»: 5 por feriante y por día de Tucumán.
  Se cuenta en la tabla `fotos_mejoradas` y no en memoria, porque el proceso
  se reinicia con cada despliegue y el contador se vaciaba solo.
*/

/** Cuántas fotos puede mejorar con IA en lo que queda del día. */
export async function fotosIARestantes(
  vendedorId: string,
  ahora: Date = new Date(),
): Promise<number> {
  const hechas = await prisma.fotoMejorada.count({
    where: { vendedorId, creadoEn: { gte: inicioDelDiaEnZona(ahora) } },
  });
  return Math.max(0, FOTOS_IA_POR_DIA - hechas);
}

export type ReservaDeFotoIA =
  { ok: true; id: string; restantes: number } | { ok: false };

/**
 * Mira el tope y, si hay lugar, anota la mejora **antes** de llamar al modelo.
 *
 * Contar primero y anotar al final dejaba pasar pedidos simultáneos (dos
 * pestañas, un doble toque): todos contaban antes de que alguno anotara, y con
 * una mejora libre salían varias, pagadas. Acá se cuenta y se anota en una
 * sola transacción con la fila del emprendedor bloqueada (`FOR UPDATE`), como
 * en la publicidad y en los logos: el segundo pedido espera, cuenta la del
 * primero y se queda sin lugar.
 *
 * `restantes` es lo que le queda contando ésta. Si la mejora falla,
 * `liberarFotoMejorada` borra la reserva: lo que falla no cuenta.
 */
export async function reservarFotoMejorada(
  vendedorId: string,
  ahora: Date = new Date(),
): Promise<ReservaDeFotoIA> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "vendedores" WHERE "id" = ${vendedorId} FOR UPDATE
    `;
    const hechas = await tx.fotoMejorada.count({
      where: { vendedorId, creadoEn: { gte: inicioDelDiaEnZona(ahora) } },
    });
    if (hechas >= FOTOS_IA_POR_DIA) return { ok: false as const };
    // Con el mismo reloj con el que se cuenta (ver `reservarTandaDeLogos`).
    const fila = await tx.fotoMejorada.create({
      data: { vendedorId, creadoEn: ahora },
      select: { id: true },
    });
    return {
      ok: true as const,
      id: fila.id,
      restantes: FOTOS_IA_POR_DIA - hechas - 1,
    };
  });
}

/** Devuelve el lugar de una mejora que falló. */
export async function liberarFotoMejorada(id: string): Promise<void> {
  await prisma.fotoMejorada.deleteMany({ where: { id } });
}
