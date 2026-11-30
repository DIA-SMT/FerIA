import { prisma } from "@/lib/db";
import { ordenSaneado, ORDEN_DEL_CATALOGO } from "@/lib/catalogo";

/*
  El lugar de cada ítem en el catálogo de su feriante (`Producto.orden`). La
  parte que habla con la base; la que no, en `src/lib/catalogo.ts`.
*/

/** El lugar para uno nuevo: al final, para no desacomodar lo que ya ordenó. */
export async function lugarAlFinal(vendedorId: string): Promise<number> {
  const { _max } = await prisma.producto.aggregate({
    where: { vendedorId },
    _max: { orden: true },
  });
  return (_max.orden ?? -1) + 1;
}

/**
 * Guarda el orden que eligió el feriante. Los borradores no entran: no los ve
 * nadie más, y van siempre primero en su stand hasta que los manda.
 *
 * Va en una sola sentencia y no con un `update` por producto por dos motivos:
 * es una sola ida a la base aunque el catálogo tenga cincuenta, y no toca
 * `actualizadoEn`, que Prisma pisaría en cada `update`. Cambiar el lugar no es
 * cambiar el producto.
 */
export async function guardarOrden(
  vendedorId: string,
  pedido: readonly string[],
): Promise<void> {
  const actuales = await prisma.producto.findMany({
    where: { vendedorId, borrador: false },
    orderBy: ORDEN_DEL_CATALOGO,
    select: { id: true },
  });
  const ids = ordenSaneado(
    pedido,
    actuales.map((producto) => producto.id),
  );
  if (ids.length === 0) return;

  await prisma.$executeRaw`
    UPDATE "productos" AS p
    SET "orden" = (o."lugar" - 1)::INTEGER
    FROM unnest(${ids}::TEXT[]) WITH ORDINALITY AS o("id", "lugar")
    WHERE p."id" = o."id" AND p."vendedorId" = ${vendedorId}
  `;
}
