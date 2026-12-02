import { NextResponse, type NextRequest } from "next/server";

import { hayIAConfigurada } from "@/lib/ai";
import { prisma } from "@/lib/db";
import {
  nombreMirandoLaFoto,
  reservarUnaMirada,
} from "@/lib/ia-nombre-de-foto";
import { abrirArchivo, ferianteDeLaSesion } from "@/lib/imagen-del-feriante";
import { RUBROS } from "@/lib/labels";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Migue mira la foto de un borrador sin nombre y le propone uno (ver
 * `src/lib/ia-nombre-de-foto.ts`). Lo pide cada fila de «Borradores» al
 * aparecer, recién subida.
 *
 * Es una ruta y no una acción de servidor porque Next corre las acciones de
 * a una por pestaña: con una acción, cada foto que Migue mira demoraría la
 * subida de la siguiente. Así las dos cosas van a la vez.
 *
 * Contesta `{ nombre }`: el que quedó guardado, o `null` si no tocó nada
 * (ya tenía nombre, Migue no supo, se acabó el tope o la IA no anda).
 */
export async function POST(peticion: NextRequest): Promise<Response> {
  const feriante = await ferianteDeLaSesion();
  if (!feriante) return NextResponse.json({ nombre: null }, { status: 404 });
  if (!hayIAConfigurada()) return NextResponse.json({ nombre: null });

  const cuerpo = (await peticion.json().catch(() => null)) as {
    id?: unknown;
  } | null;
  const id = cuerpo?.id;
  if (typeof id !== "string" || id.length === 0 || id.length > 40) {
    return NextResponse.json({ nombre: null }, { status: 400 });
  }

  const producto = await prisma.producto.findFirst({
    where: { id, vendedorId: feriante.id, borrador: true },
    select: { nombre: true, imagenes: true },
  });
  if (!producto) return NextResponse.json({ nombre: null }, { status: 404 });
  if (producto.nombre.trim()) return NextResponse.json({ nombre: null });

  const foto = await abrirArchivo(producto.imagenes[0]);
  if (!foto || !reservarUnaMirada(feriante.id)) {
    return NextResponse.json({ nombre: null });
  }

  const nombre = await nombreMirandoLaFoto(foto, RUBROS[feriante.rubro]);
  if (!nombre) return NextResponse.json({ nombre: null });

  // Sólo si sigue sin nombre: si el feriante escribió uno mientras Migue
  // miraba, gana el suyo.
  const { count } = await prisma.producto.updateMany({
    where: { id, vendedorId: feriante.id, borrador: true, nombre: "" },
    data: { nombre },
  });
  return NextResponse.json({ nombre: count > 0 ? nombre : null });
}
