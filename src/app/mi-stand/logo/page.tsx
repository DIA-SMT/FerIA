import Link from "next/link";

import { Alerta } from "@/components/ui/alerta";
import { IconoFlechaIzquierda } from "@/components/ui/iconos";
import { CrearLogoConMigue } from "@/components/vendedor/crear-logo-con-migue";
import { hayIAConfigurada } from "@/lib/ai";
import { prisma } from "@/lib/db";
import {
  consultarCupoDeLogos,
  podarPropuestasSinFrenar,
  propuestasDelEmprendedor,
} from "@/lib/logos-del-emprendedor";
import { urlPublica } from "@/lib/media";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Crear mi logo con Migue" };

/**
 * Las tres propuestas salen a la vez, así que la acción tarda lo que tarda
 * una (unos 15 segundos, más la cola de OpenRouter). La configuración va acá
 * porque la acción es `"use server"` y no puede declararla.
 */
export const maxDuration = 60;

/**
 * «Crear mi logo con Migue»: se llega desde la cámara del logo en «Mi stand»
 * y desde «Compartir» cuando no tiene logo.
 */
export default async function PaginaCrearLogo() {
  const { vendedor } = await requerirVendedorAprobado();
  const conIA = hayIAConfigurada();

  // Las propuestas que nadie eligió en una semana, de todos: quien pidió y
  // abandonó la página puede no volver nunca.
  await podarPropuestasSinFrenar();

  const [cupo, propuestas, enRevision] = await Promise.all([
    consultarCupoDeLogos(vendedor.id),
    propuestasDelEmprendedor(vendedor.id),
    prisma.cambioDelStand.count({
      where: { vendedorId: vendedor.id, seccion: "LOGO", estado: "PENDIENTE" },
    }),
  ]);
  const logoActual = urlPublica(vendedor.logo);

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/mi-stand"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-municipal-600 hover:text-municipal-700"
      >
        <IconoFlechaIzquierda className="size-4" />
        Volver a Mi stand
      </Link>

      <header className="mt-3 mb-6 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Crear mi logo con Migue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Contestá unas preguntas sobre tu emprendimiento y Migue te propone
            logos para elegir. El que elijas pasa por la revisión de la
            Dirección, como cuando subís uno.
          </p>
        </div>
        {logoActual && (
          <figure className="shrink-0 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoActual}
              alt="Tu logo actual"
              className="size-16 rounded-full bg-white object-cover ring-1 ring-slate-200"
            />
            <figcaption className="mt-1 text-[11px] text-slate-500">
              Tu logo actual
            </figcaption>
          </figure>
        )}
      </header>

      {enRevision > 0 && (
        <Alerta tipo="info" className="mb-6">
          Ya tenés un logo nuevo esperando la revisión. Si elegís otro acá,
          reemplaza al que está esperando.
        </Alerta>
      )}

      {conIA ? (
        <CrearLogoConMigue
          emprendimiento={vendedor.emprendimiento}
          propuestasIniciales={propuestas}
          cupoInicial={{
            restantes: cupo.restantes,
            proxima: cupo.proxima?.toISOString() ?? null,
          }}
        />
      ) : (
        <Alerta tipo="info">
          Por ahora no se pueden crear logos con IA. Podés subir el tuyo desde{" "}
          <Link href="/mi-stand" className="font-medium underline">
            Mi stand
          </Link>
          , con la cámara que está sobre tu logo.
        </Alerta>
      )}
    </div>
  );
}
