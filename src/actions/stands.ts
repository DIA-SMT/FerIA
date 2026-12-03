"use server";

import { revalidatePath } from "next/cache";

import { planDeCopia, resumenDeCopia } from "@/lib/copiar-stands";
import { prisma } from "@/lib/db";
import { nombreDeFecha } from "@/lib/fechas-de-feria";
import {
  ejecutarAccion,
  estadoDeError,
  estadoDeExito,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { requerirAdmin } from "@/lib/session";
import {
  asignarStandSchema,
  copiarStandsSchema,
  notasStandSchema,
} from "@/lib/validations/stand";

function revalidarStands(edicionId: string): void {
  revalidatePath("/");
  revalidatePath("/ferias");
  revalidatePath("/admin");
  revalidatePath(`/admin/ediciones/${edicionId}`);
  revalidatePath("/mi-stand");
  revalidatePath("/mi-stand/ferias");
}

/**
 * Asigna un feriante a un stand, o lo libera si no viene `vendedorId`.
 *
 * Reglas: sólo se asignan feriantes APROBADOS y un mismo feriante no puede
 * ocupar dos stands de la misma edición (además del índice único en la base,
 * lo validamos acá para poder devolver un mensaje claro).
 *
 * Asignar un stand además **habilita al feriante en esa feria** (su
 * `Postulacion` pasa a ACEPTADA), así figura en la página pública de la feria.
 * Desde el 30/11/2026 el feriante ya no pide la feria: se anota para una fecha
 * y la Dirección le da lugar, y darle lugar es aceptarlo.
 */
export async function asignarStand(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    await requerirAdmin();

    const validacion = asignarStandSchema.safeParse({
      standId: datos.get("standId"),
      vendedorId: datos.get("vendedorId"),
    });
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    const { standId, vendedorId } = validacion.data;

    const stand = await prisma.stand.findUnique({
      where: { id: standId },
      select: {
        id: true,
        numero: true,
        edicionId: true,
        edicion: {
          select: { feriaId: true, feria: { select: { slug: true } } },
        },
      },
    });
    if (!stand) return estadoDeError("El stand no existe.");

    if (vendedorId === null) {
      await prisma.stand.update({
        where: { id: standId },
        data: { vendedorId: null, asignadoEn: null },
      });
      revalidarStands(stand.edicionId);
      return estadoDeExito(`Stand ${stand.numero} liberado.`);
    }

    const vendedor = await prisma.vendedor.findUnique({
      where: { id: vendedorId },
      select: { id: true, estado: true, emprendimiento: true },
    });
    if (!vendedor) return estadoDeError("El feriante no existe.");

    if (vendedor.estado !== "APROBADO") {
      return estadoDeError(
        "Sólo se pueden asignar stands a feriantes aprobados.",
      );
    }

    const yaTieneStand = await prisma.stand.findFirst({
      where: {
        edicionId: stand.edicionId,
        vendedorId,
        id: { not: standId },
      },
      select: { numero: true },
    });

    if (yaTieneStand) {
      return estadoDeError(
        `${vendedor.emprendimiento} ya tiene asignado el stand ${yaTieneStand.numero} en esta edición.`,
      );
    }

    const feriaId = stand.edicion.feriaId;
    const habilitacion = await prisma.postulacion.findUnique({
      where: { vendedorId_feriaId: { vendedorId, feriaId } },
      select: { estado: true },
    });

    await prisma.$transaction([
      prisma.stand.update({
        where: { id: standId },
        data: { vendedorId, asignadoEn: new Date() },
      }),
      // Si ya estaba habilitado no se toca, para no pisar cuándo se decidió.
      ...(habilitacion?.estado === "ACEPTADA"
        ? []
        : [
            prisma.postulacion.upsert({
              where: { vendedorId_feriaId: { vendedorId, feriaId } },
              create: {
                vendedorId,
                feriaId,
                estado: "ACEPTADA",
                revisadoEn: new Date(),
              },
              update: {
                estado: "ACEPTADA",
                motivoRechazo: null,
                revisadoEn: new Date(),
              },
            }),
          ]),
    ]);

    revalidarStands(stand.edicionId);
    revalidatePath(`/ferias/${stand.edicion.feria.slug}`);
    return estadoDeExito(
      `Stand ${stand.numero} asignado a ${vendedor.emprendimiento}.`,
    );
  });
}

export async function guardarNotasStand(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    await requerirAdmin();

    const validacion = notasStandSchema.safeParse({
      standId: datos.get("standId"),
      notas: datos.get("notas"),
    });
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    const stand = await prisma.stand.update({
      where: { id: validacion.data.standId },
      data: { notas: validacion.data.notas },
      select: { edicionId: true },
    });

    revalidarStands(stand.edicionId);
    return estadoDeExito("Notas guardadas.");
  });
}

/** Libera un stand desde la grilla (formulario simple, sin estado). */
export async function liberarStand(datos: FormData): Promise<void> {
  await requerirAdmin();

  const standId = String(datos.get("standId") ?? "");
  if (!standId) return;

  const stand = await prisma.stand.update({
    where: { id: standId },
    data: { vendedorId: null, asignadoEn: null },
    select: { edicionId: true },
  });

  revalidarStands(stand.edicionId);
}

export interface EstadoCopiaStands extends EstadoFormulario {
  /** «Stand 21 · Cerámicas Luna: esta fecha tiene 20 stands.» */
  omitidos?: string[];
}

/**
 * Copia a esta fecha los stands asignados de otra de la misma feria: cada
 * feriante al mismo número, sólo si ese stand está libre acá. Ver
 * `src/lib/copiar-stands.ts`.
 *
 * Igual que `asignarStand`, dar lugar habilita al feriante en la feria. La
 * diferencia es que acá no se reabre a nadie: el que fue rechazado o se bajó
 * de la feria después de la otra fecha queda afuera, con el motivo, y si
 * corresponde se lo asigna a mano.
 */
export async function copiarStands(
  _estado: EstadoCopiaStands,
  datos: FormData,
): Promise<EstadoCopiaStands> {
  let omitidos: string[] = [];

  const estado = await ejecutarAccion(async () => {
    await requerirAdmin();

    const validacion = copiarStandsSchema.safeParse({
      edicionId: datos.get("edicionId"),
      origenId: datos.get("origenId"),
    });
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    const { edicionId, origenId } = validacion.data;
    if (edicionId === origenId) {
      return estadoDeError("Elegí otra fecha para copiar.");
    }

    const [destino, origen] = await Promise.all([
      prisma.edicionFeria.findUnique({
        where: { id: edicionId },
        select: {
          feriaId: true,
          feria: { select: { slug: true } },
          stands: {
            select: {
              id: true,
              numero: true,
              vendedorId: true,
              vendedor: { select: { emprendimiento: true } },
            },
          },
        },
      }),
      prisma.edicionFeria.findUnique({
        where: { id: origenId },
        select: {
          feriaId: true,
          nombre: true,
          fechaInicio: true,
          fechaFin: true,
          stands: {
            where: { vendedorId: { not: null } },
            select: {
              numero: true,
              vendedorId: true,
              vendedor: { select: { emprendimiento: true, estado: true } },
            },
          },
        },
      }),
    ]);

    if (!destino || !origen) return estadoDeError("La fecha no existe.");
    if (origen.feriaId !== destino.feriaId) {
      return estadoDeError(
        "Sólo se copian stands de una fecha de la misma feria.",
      );
    }

    const feriaId = destino.feriaId;
    const ocupados = origen.stands.flatMap((stand) =>
      stand.vendedorId && stand.vendedor
        ? [{ ...stand, vendedorId: stand.vendedorId, vendedor: stand.vendedor }]
        : [],
    );
    const postulaciones = await prisma.postulacion.findMany({
      where: {
        feriaId,
        vendedorId: { in: ocupados.map((stand) => stand.vendedorId) },
      },
      select: { vendedorId: true, estado: true },
    });
    const postulacionDe = new Map(
      postulaciones.map((postulacion) => [
        postulacion.vendedorId,
        postulacion.estado,
      ]),
    );

    const plan = planDeCopia(
      ocupados.map((stand) => {
        const postulacion = postulacionDe.get(stand.vendedorId);
        return {
          numero: stand.numero,
          vendedorId: stand.vendedorId,
          emprendimiento: stand.vendedor.emprendimiento,
          habilitado:
            stand.vendedor.estado === "APROBADO" &&
            postulacion !== "RECHAZADA" &&
            postulacion !== "RETIRADA",
        };
      }),
      destino.stands.map((stand) => ({
        id: stand.id,
        numero: stand.numero,
        vendedorId: stand.vendedorId,
        emprendimiento: stand.vendedor?.emprendimiento ?? null,
      })),
    );

    if (plan.asignar.length > 0) {
      const ahora = new Date();
      await prisma.$transaction(
        async (tx) => {
          for (const { standId, vendedorId } of plan.asignar) {
            // Sólo si sigue libre: si alguien lo asignó mientras tanto, no se
            // pisa y la copia entera se deshace.
            const { count } = await tx.stand.updateMany({
              where: { id: standId, vendedorId: null },
              data: { vendedorId, asignadoEn: ahora },
            });
            if (count === 0) {
              throw new Error(
                "Mientras se copiaba alguien asignó un stand de esta fecha. Probá de nuevo.",
              );
            }
          }
          // Si ya estaba habilitado no se toca, para no pisar cuándo se
          // decidió (igual que en `asignarStand`).
          for (const { vendedorId } of plan.asignar) {
            if (postulacionDe.get(vendedorId) === "ACEPTADA") continue;
            await tx.postulacion.upsert({
              where: { vendedorId_feriaId: { vendedorId, feriaId } },
              create: {
                vendedorId,
                feriaId,
                estado: "ACEPTADA",
                revisadoEn: ahora,
              },
              update: { estado: "ACEPTADA", revisadoEn: ahora },
            });
          }
        },
        { timeout: 20_000 },
      );

      revalidarStands(edicionId);
      revalidatePath(`/ferias/${destino.feria.slug}`);
    }

    omitidos = plan.omitidos.map(
      (omitido) =>
        `Stand ${omitido.numero} · ${omitido.emprendimiento}: ${omitido.motivo}`,
    );
    return estadoDeExito(resumenDeCopia(plan, `«${nombreDeFecha(origen)}»`));
  });

  return estado.ok ? { ...estado, omitidos } : estado;
}
