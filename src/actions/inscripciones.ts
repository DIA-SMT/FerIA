"use server";

import { revalidatePath } from "next/cache";

import { edicionesVigentes } from "@/lib/consultas";
import { HAY_CUPOS_PRESENCIALES } from "@/lib/cupos";
import { prisma } from "@/lib/db";
import { requerirVendedorAprobado } from "@/lib/session";

/*
  «Anotarme» de «Mis ferias»: el feriante se anota para una fecha de feria, y
  la Dirección elige entre los anotados a quién le da stand. Ver `Inscripcion`
  en el esquema.

  Las dos acciones salen en silencio cuando algo no cuadra —la edición ya
  terminó, se despublicó, doble click, pestaña vieja—: son carreras, y el
  resultado se ve en la pantalla al refrescar, donde la tarjeta muestra el
  estado real.
*/

function revalidarInscripciones(): void {
  revalidatePath("/mi-stand/ferias");
  revalidatePath("/admin/ediciones/[id]", "page");
  revalidatePath("/admin/ferias");
}

/**
 * Anota al feriante para una edición publicada que todavía no terminó.
 *
 * No hace falta estar habilitado en la feria: lo decidió Lucas el 30/11/2026,
 * para que cualquier feriante con el alta vea las próximas fechas y se pueda
 * sumar. El alta sí hace falta, y `requerirVendedorAprobado` la exige.
 */
export async function anotarmeEnEdicion(datos: FormData): Promise<void> {
  const { vendedor } = await requerirVendedorAprobado();

  // Sin cupos el botón no se muestra (ver `cupos.ts`). Esto frena la pestaña
  // que quedó abierta de antes.
  if (!HAY_CUPOS_PRESENCIALES) return;

  const edicionId = String(datos.get("edicionId") ?? "");
  if (!edicionId) return;

  const edicion = await prisma.edicionFeria.findFirst({
    where: { id: edicionId, ...edicionesVigentes(), feria: { activa: true } },
    select: { id: true },
  });
  if (!edicion) return;

  // `upsert` y no `create`: un doble click no tiene que romper contra el
  // índice único.
  await prisma.inscripcion.upsert({
    where: {
      vendedorId_edicionId: { vendedorId: vendedor.id, edicionId: edicion.id },
    },
    create: { vendedorId: vendedor.id, edicionId: edicion.id },
    update: {},
  });

  revalidarInscripciones();
}

/**
 * Cancela la inscripción del feriante a una edición.
 *
 * Si ya tiene stand asignado no se cancela desde acá: el lugar lo dio la
 * Dirección y un click no tiene que cambiar un mapa armado sin que nadie se
 * entere (lo mismo que con bajarse de una feria). La pantalla, en ese caso,
 * ni siquiera ofrece el botón.
 */
export async function cancelarInscripcion(datos: FormData): Promise<void> {
  const { vendedor } = await requerirVendedorAprobado();

  const edicionId = String(datos.get("edicionId") ?? "");
  if (!edicionId) return;

  const conStand = await prisma.stand.findFirst({
    where: { edicionId, vendedorId: vendedor.id },
    select: { id: true },
  });
  if (conStand) return;

  // `deleteMany` filtra por el feriante de la sesión: nadie cancela la
  // inscripción de otro, y si ya no estaba no pasa nada.
  await prisma.inscripcion.deleteMany({
    where: { vendedorId: vendedor.id, edicionId },
  });

  revalidarInscripciones();
}
