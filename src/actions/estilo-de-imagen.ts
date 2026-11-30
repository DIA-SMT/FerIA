"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/db";
import {
  esEstiloDeImagen,
  ESTILOS_DE_IMAGEN,
} from "@/lib/estilos-de-imagen";
import {
  ejecutarAccion,
  estadoDeError,
  estadoDeExito,
  type EstadoFormulario,
} from "@/lib/form";
import { requerirVendedorAprobado } from "@/lib/session";

/**
 * Guarda el estilo de sus imágenes con IA.
 *
 * Se aplica en el momento, sin pasar por la revisión de la Dirección: es una
 * preferencia de cómo le arma las imágenes la IA, y por sí sola no publica
 * nada. Lo que sí se publica —una foto de producto mejorada— pasa igual por la
 * revisión de siempre.
 */
export async function elegirEstiloDeImagen(
  estilo: string,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();
    if (!esEstiloDeImagen(estilo)) {
      return estadoDeError("No conocemos ese estilo. Elegí uno de la lista.");
    }

    if (vendedor.estiloDeImagen !== estilo) {
      await prisma.vendedor.update({
        where: { id: vendedor.id },
        data: { estiloDeImagen: estilo },
      });
      revalidatePath("/mi-stand/compartir");
    }

    return estadoDeExito(
      `Listo: tus imágenes con IA van a salir con el estilo «${ESTILOS_DE_IMAGEN[estilo].nombre}».`,
    );
  });
}
