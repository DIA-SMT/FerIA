import { prisma } from "@/lib/db";
import { carpetaDelVendedor } from "@/lib/fotos-producto";
import {
  cupoDeLogos,
  PERIODO_DE_LOGOS_MS,
  propuestasVigentes,
  tandasParaPodar,
  type CupoDeLogos,
} from "@/lib/logo-con-migue";
import { almacenamiento } from "@/lib/storage";

/*
  Lo de «Crear mi logo con Migue» que toca la base y el almacenamiento: el
  tope, las propuestas guardadas y su poda. Las cuentas están en
  `logo-con-migue.ts`, que es puro y tiene sus pruebas; acá se lee, se anota y
  se borra.
*/

/** Dónde se guardan las propuestas: en la carpeta del emprendedor. */
export function carpetaDePropuestas(vendedorId: string): string {
  return `${carpetaDelVendedor(vendedorId)}/logo-propuestas`;
}

function desde(ahora: Date): Date {
  return new Date(ahora.getTime() - PERIODO_DE_LOGOS_MS);
}

/** Cuántas tandas le quedan y desde cuándo puede otra. */
export async function consultarCupoDeLogos(
  vendedorId: string,
  ahora = new Date(),
): Promise<CupoDeLogos> {
  const tandas = await prisma.tandaDeLogos.findMany({
    where: { vendedorId, creadoEn: { gt: desde(ahora) } },
    select: { creadoEn: true },
  });
  return cupoDeLogos(
    tandas.map((tanda) => tanda.creadoEn),
    ahora,
  );
}

export type ReservaDeTanda =
  | { ok: true; tandaId: string }
  | { ok: false; cupo: CupoDeLogos };

/**
 * Mira el tope y, si hay lugar, anota la tanda **antes** de llamar al modelo.
 *
 * Contar primero y anotar al final dejaba pasar dos pedidos simultáneos (dos
 * pestañas, un doble toque): los dos contaban antes de que el otro anotara, y
 * con una tanda libre salían dos. Acá se cuenta y se anota en una sola
 * transacción con la fila del emprendedor bloqueada (`FOR UPDATE`): el segundo
 * pedido espera a que el primero anote, lo cuenta y se queda sin lugar.
 *
 * La tanda se anota vacía y las propuestas se le suman a medida que se
 * guardan (`anotarPropuesta`). Si fallan todas, `cerrarTanda` la borra: lo
 * que falla no cuenta para el tope.
 */
export async function reservarTandaDeLogos(
  vendedorId: string,
  ahora = new Date(),
): Promise<ReservaDeTanda> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "vendedores" WHERE "id" = ${vendedorId} FOR UPDATE
    `;
    const tandas = await tx.tandaDeLogos.findMany({
      where: { vendedorId, creadoEn: { gt: desde(ahora) } },
      select: { creadoEn: true },
    });
    const cupo = cupoDeLogos(
      tandas.map((tanda) => tanda.creadoEn),
      ahora,
    );
    if (cupo.restantes === 0) return { ok: false, cupo };

    // `creadoEn` con el mismo reloj con el que se cuenta: si se dejara el de
    // la base y estuviera un poco adelantado, la tanda recién anotada podría
    // quedar fuera de la próxima cuenta.
    const tanda = await tx.tandaDeLogos.create({
      data: { vendedorId, creadoEn: ahora },
      select: { id: true },
    });
    return { ok: true, tandaId: tanda.id };
  });
}

/**
 * Suma una propuesta a su tanda apenas se guarda el archivo. Si el proceso se
 * corta antes de terminar la tanda, el archivo igual queda anotado y la poda
 * lo encuentra.
 */
export async function anotarPropuesta(
  tandaId: string,
  ruta: string,
): Promise<void> {
  await prisma.tandaDeLogos.update({
    where: { id: tandaId },
    data: { propuestas: { push: ruta } },
  });
}

/**
 * Termina la tanda: con las propuestas que salieron, en el orden de las
 * variantes; sin ninguna, la borra y no cuenta para el tope.
 */
export async function cerrarTanda(
  tandaId: string,
  rutas: string[],
): Promise<void> {
  if (rutas.length === 0) {
    await prisma.tandaDeLogos.deleteMany({ where: { id: tandaId } });
    return;
  }
  await prisma.tandaDeLogos.updateMany({
    where: { id: tandaId },
    data: { propuestas: rutas },
  });
}

/** Borra los archivos de esas tandas y las deja vacías (cuentan para el tope). */
async function vaciar(tandas: Array<{ id: string; propuestas: string[] }>) {
  if (tandas.length === 0) return;
  await Promise.all(
    tandas.flatMap((tanda) =>
      tanda.propuestas.map((ruta) => almacenamiento.eliminar(ruta)),
    ),
  );
  await prisma.tandaDeLogos.updateMany({
    where: { id: { in: tandas.map((tanda) => tanda.id) } },
    data: { propuestas: [] },
  });
}

function tandasConPropuestas(vendedorId: string) {
  return prisma.tandaDeLogos.findMany({
    where: { vendedorId, propuestas: { isEmpty: false } },
    select: { id: true, creadoEn: true, propuestas: true },
  });
}

/**
 * Las propuestas que todavía puede elegir, de la más nueva a la más vieja.
 * De paso poda las suyas que pasaron la semana.
 */
export async function propuestasDelEmprendedor(
  vendedorId: string,
  ahora = new Date(),
): Promise<string[]> {
  const tandas = await tandasConPropuestas(vendedorId);
  await vaciar(tandasParaPodar(tandas, ahora));
  return propuestasVigentes(tandas, ahora);
}

/**
 * ¿Es una de sus propuestas vigentes? La ruta llega del navegador: se compara
 * con lo anotado en sus tandas, así que no puede ser la de otro emprendedor
 * ni cualquier archivo del almacenamiento.
 */
export async function esPropuestaDelEmprendedor(
  vendedorId: string,
  ruta: string,
  ahora = new Date(),
): Promise<boolean> {
  if (typeof ruta !== "string" || ruta.length === 0) return false;
  const tandas = await tandasConPropuestas(vendedorId);
  return propuestasVigentes(tandas, ahora).includes(ruta);
}

/** Borra todas sus propuestas: ya eligió, y las otras no las va a usar. */
export async function borrarPropuestas(vendedorId: string): Promise<void> {
  await vaciar(await tandasConPropuestas(vendedorId));
}

/** Cuántas tandas se podan por vez: es limpieza, no tiene que demorar a nadie. */
const TANDAS_POR_PODA = 50;

/**
 * Borra las propuestas que nadie eligió en una semana, de **todos** los
 * emprendedores, no sólo de quien la dispara: el que pidió propuestas y
 * abandonó la página puede no volver nunca, y sus archivos quedarían para
 * siempre. No hay un proceso programado: corre cuando alguien entra a
 * «Crear mi logo con Migue» o a «Compartir», o pide propuestas, como la poda
 * de los borradores. A este volumen es una consulta sobre un índice.
 */
export async function podarPropuestasVencidas(
  ahora = new Date(),
): Promise<number> {
  const vencidas = await prisma.tandaDeLogos.findMany({
    where: {
      propuestas: { isEmpty: false },
      creadoEn: { lte: desde(ahora) },
    },
    select: { id: true, propuestas: true },
    take: TANDAS_POR_PODA,
  });
  await vaciar(vencidas);
  return vencidas.length;
}

/** La poda, sin que un error de limpieza tumbe la pantalla que la disparó. */
export async function podarPropuestasSinFrenar(): Promise<void> {
  try {
    await podarPropuestasVencidas();
  } catch (error) {
    console.error("[logos] no se pudieron borrar las propuestas vencidas", error);
  }
}
