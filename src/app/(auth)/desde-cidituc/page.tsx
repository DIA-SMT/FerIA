import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { entrarDesdeCidituc } from "@/actions/cidituc";
import {
  EscenaIngreso,
  TarjetaIngreso,
} from "@/components/auth/escena-ingreso";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { fichaPorDocumento } from "@/lib/cidituc-feriante";
import { COOKIE_PENDIENTE, leerPendiente } from "@/lib/cidituc-pendiente";
import { nombreDePila } from "@/lib/nombre-de-pila";

export const metadata: Metadata = {
  title: "Entrar desde CiDiTuc",
  robots: { index: false, follow: false },
};

/**
 * Donde aterriza quien tocó el botón de FerIA en CiDiTuc
 * (`/auth/cidituc/acceso`): un saludo con su nombre y un clic para entrar.
 *
 * El nombre es la medida de seguridad, no un adorno: si alguien le mandó a
 * esta persona un enlace armado con su propia cuenta, acá ve un nombre que no
 * es el suyo antes de entrar. Ver `cidituc-pendiente.ts`.
 */
export default async function PaginaDesdeCidituc() {
  const persona = await leerPendiente(
    (await cookies()).get(COOKIE_PENDIENTE)?.value,
  );

  if (!persona) redirect("/ingresar?error=cidituc-acceso-vencido");

  // Sólo para elegir las palabras: quien no tiene ficha no tiene stand al que
  // entrar, va a pedir el alta.
  const tieneFicha = (await fichaPorDocumento(persona.documento)) !== null;
  const pila = nombreDePila(persona.nombre);

  return (
    <EscenaIngreso>
      <TarjetaIngreso>
        <h1 className="text-[38px] leading-tight font-extrabold tracking-tight text-municipal-950 sm:text-[44px]">
          {pila ? `Hola, ${pila}` : "Hola"}
        </h1>
        <p className="mt-2 text-base text-slate-600 sm:text-[17px]">
          {tieneFicha
            ? "Ya te reconocimos por CiDiTuc."
            : "Todavía no tenés un stand en las ferias municipales. Si tenés un emprendimiento, podés pedir el alta."}
        </p>

        <form action={entrarDesdeCidituc} className="mt-7">
          <BotonEnvio
            tamanio="lg"
            ancho
            textoEnviando="Entrando…"
            className="h-14 rounded-xl font-bold shadow-lg shadow-municipal-500/30"
          >
            {tieneFicha ? "Entrar a mi stand" : "Pedir el alta"}
          </BotonEnvio>
        </form>

        <p className="mt-6 text-sm text-slate-600">
          {pila ? `¿No sos ${pila}?` : "¿Es otra cuenta?"}{" "}
          {/* Un enlace y no `Link`: es una ruta que redirige a CiDiTuc, que
              ahí pide CUIL y clave. */}
          <a
            href="/auth/cidituc/ingresar"
            className="font-medium text-municipal-600 transition-colors hover:text-municipal-700"
          >
            Ingresá con tu CiDiTuc
          </a>
        </p>
      </TarjetaIngreso>
    </EscenaIngreso>
  );
}
