import { NextResponse } from "next/server";

import { consultarPerfil, hayIngresoCidituc } from "@/lib/cidituc";
import {
  COOKIE_PENDIENTE,
  DURACION_PENDIENTE,
  firmarPendiente,
} from "@/lib/cidituc-pendiente";
import { atributosCookie } from "@/lib/cookies";
import { redireccionRelativa } from "@/lib/redireccion";

/**
 * Entrada desde el botón de FerIA en CiDiTuc.
 *
 * Es la dirección que DITEC carga en el botón, así que **moverla es pedirles
 * que la cambien**.
 *
 * Quien ya está adentro de CiDiTuc y toca el botón llega acá con el token en
 * `?auth=`: así abre el inicio de CiDiTuc todos los sistemas externos
 * (`src/hooks/useAbrirOpcion.js` del repo `ditec-desarrollo/derivador`). Lo
 * manda dos veces —`?auth=X&auth=X`— y con una barra antes del `?`, que Next
 * saca con una redirección relativa que conserva la query. Se lee el primero.
 *
 * No abre la sesión: valida el token, deja firmada la persona que probó y
 * manda a `/desde-cidituc`, donde la persona confirma con un clic. El porqué
 * está en `cidituc-pendiente.ts`.
 *
 * Como el callback, termina siempre en una redirección a una URL limpia: el
 * token sale de la barra de direcciones y no se guarda.
 */
export const runtime = "nodejs";

function aIngresar(motivo: string): NextResponse {
  return redireccionRelativa(
    `/ingresar?${new URLSearchParams({ error: motivo })}`,
  );
}

export async function GET(request: Request): Promise<NextResponse> {
  if (!hayIngresoCidituc()) {
    return NextResponse.json({ error: "no habilitado" }, { status: 404 });
  }

  const token = new URL(request.url).searchParams.get("auth");
  if (!token) return aIngresar("cidituc-sin-token");

  const perfil = await consultarPerfil(token);
  if (!perfil.ok) return aIngresar(`cidituc-${perfil.motivo}`);

  let pendiente: string;
  try {
    pendiente = await firmarPendiente(perfil.persona);
  } catch (causa) {
    console.error("[cidituc] no se pudo firmar el acceso:", causa);
    return aIngresar("cidituc-sesion");
  }

  const respuesta = redireccionRelativa("/desde-cidituc");
  respuesta.cookies.set(COOKIE_PENDIENTE, pendiente, {
    ...atributosCookie(),
    maxAge: DURACION_PENDIENTE,
  });

  return respuesta;
}
