"use server";

import { prisma } from "@/lib/db";
import { esMarcaDeRecorrido, NO_MOSTRAR_MAS } from "@/lib/recorridos";
import { obtenerSesion } from "@/lib/session";

/*
  Lo que vio cada cuenta de los recorridos guiados (ver `src/lib/recorridos.ts`).

  Si falla no pasa nada grave: el recorrido vuelve a aparecer la próxima vez y
  se saltea con un toque. Por eso no se le avisa nada a quien lo estaba viendo.
*/

async function cambiarVistos(
  cambiar: (vistos: string[]) => string[],
): Promise<void> {
  const sesion = await obtenerSesion();
  if (!sesion) return;

  const usuario = await prisma.usuario.findUnique({
    where: { id: sesion.id },
    select: { recorridosVistos: true },
  });
  if (!usuario) return;

  const nuevos = cambiar(usuario.recorridosVistos);
  if (
    nuevos.length === usuario.recorridosVistos.length &&
    nuevos.every((valor, indice) => valor === usuario.recorridosVistos[indice])
  ) {
    return;
  }

  await prisma.usuario.update({
    where: { id: sesion.id },
    data: { recorridosVistos: { set: nuevos } },
  });
}

/** Lo terminó o lo salteó: no vuelve a arrancar solo. */
export async function marcarRecorridoVisto(id: string): Promise<void> {
  if (typeof id !== "string" || !esMarcaDeRecorrido(id)) return;
  await cambiarVistos((vistos) =>
    vistos.includes(id) ? vistos : [...vistos, id],
  );
}

/** «No mostrar más»: ninguno arranca solo, pero siguen en «Ayuda». */
export async function noMostrarMasRecorridos(): Promise<void> {
  await marcarRecorridoVisto(NO_MOSTRAR_MAS);
}

/** Desde «Ayuda»: que vuelvan a arrancar solos los que todavía no vio. */
export async function volverAMostrarRecorridos(): Promise<void> {
  await cambiarVistos((vistos) =>
    vistos.filter((valor) => valor !== NO_MOSTRAR_MAS),
  );
}
