"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  vincularFeriante,
  type ResultadoVinculo,
} from "@/lib/cidituc-feriante";
import { COOKIE_PENDIENTE, leerPendiente } from "@/lib/cidituc-pendiente";
import { borradoCookie } from "@/lib/cookies";

/**
 * El clic de «Entrar» en `/desde-cidituc`: abre la sesión de quien llegó desde
 * el botón de FerIA en CiDiTuc.
 *
 * A partir de acá es el mismo camino que el callback del ingreso: encontrar o
 * crear la cuenta, engancharle la ficha del padrón y abrir la sesión.
 */
export async function entrarDesdeCidituc(): Promise<void> {
  const almacen = await cookies();
  const persona = await leerPendiente(almacen.get(COOKIE_PENDIENTE)?.value);

  // De un solo uso, pase lo que pase. Con los mismos atributos con que se
  // escribió, o el navegador ignora el borrado.
  almacen.delete(borradoCookie(COOKIE_PENDIENTE));

  if (!persona) redirect("/ingresar?error=cidituc-acceso-vencido");

  let vinculo: ResultadoVinculo;
  try {
    vinculo = await vincularFeriante(persona);
  } catch (causa) {
    console.error("[cidituc] falló el vínculo con la ficha:", causa);
    redirect("/ingresar?error=cidituc-sin-cuenta");
  }

  if (!vinculo.ok) redirect(`/ingresar?error=cidituc-${vinculo.motivo}`);

  // Sin ficha va a la encuesta, el alta de feriante, como en el callback.
  redirect(vinculo.tieneFicha ? "/mi-stand" : "/encuesta");
}
