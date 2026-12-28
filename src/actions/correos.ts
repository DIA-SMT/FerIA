"use server";

import { enviarCorreo, hayCorreo } from "@/lib/correo";
import {
  correoCargarProductos,
  empezarEnvioCargarProductos,
  estadoDelEnvio,
  resumenCargarProductos,
  type EstadoEnvio,
} from "@/lib/correos-a-feriantes";
import { requerirAdmin } from "@/lib/session";

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Manda el correo de prueba a una dirección, sin anotarlo como enviado. */
export async function enviarPruebaCargarProductos(
  para: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sesion = await requerirAdmin();
  const destino = para.trim().toLowerCase();
  if (!CORREO_VALIDO.test(destino) || destino.length > 160) {
    return { ok: false, error: "Escribí una dirección de correo válida." };
  }
  if (!hayCorreo()) {
    return { ok: false, error: "Falta configurar la casilla de envío." };
  }
  try {
    await enviarCorreo(
      correoCargarProductos({
        para: destino,
        nombre: sesion.nombre,
        emprendimiento: "Tu emprendimiento",
      }),
    );
    return { ok: true };
  } catch (error) {
    console.error(
      "[correo] falló la prueba:",
      error instanceof Error ? error.message : error,
    );
    return {
      ok: false,
      error:
        "Gmail no aceptó el correo. Revisá que la contraseña de aplicación esté bien cargada.",
    };
  }
}

/** Arranca el envío a todos los que faltan. */
export async function enviarCargarProductosATodos(): Promise<
  { ok: true; estado: EstadoEnvio } | { ok: false; error: string }
> {
  await requerirAdmin();
  if (!hayCorreo()) {
    return { ok: false, error: "Falta configurar la casilla de envío." };
  }
  const estado = await empezarEnvioCargarProductos();
  return { ok: true, estado };
}

/** Cómo va el envío, y los números para la tarjeta. */
export async function consultarEnvioCargarProductos(): Promise<{
  estado: EstadoEnvio;
  pendientes: number;
  enviados: number;
}> {
  await requerirAdmin();
  const estado = estadoDelEnvio();
  const resumen = await resumenCargarProductos();
  return { estado, ...resumen };
}
