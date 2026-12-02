import Link from "next/link";

import {
  anotarmeEnEdicion,
  cancelarInscripcion,
} from "@/actions/inscripciones";
import {
  CirculoDeCategoria,
  FechaEnLinea,
} from "@/components/public/agenda-portada";
import { Badge } from "@/components/ui/badge";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { BotonEnvio } from "@/components/ui/boton-envio";
import {
  IconoReloj,
  IconoTienda,
  IconoUbicacion,
} from "@/components/ui/iconos";
import { ImagenPortada } from "@/components/ui/imagen";
import { HAY_CUPOS_PRESENCIALES } from "@/lib/cupos";
import { formatearFechaLarga } from "@/lib/format";
import { horarioDeTarjeta, lugarDeEdicion } from "@/lib/horarios";
import type { fechasDeFeria } from "@/lib/mis-ferias";

export type FechaDeFeria = Awaited<
  ReturnType<typeof fechasDeFeria>
>["tarjetas"][number];

/**
 * Una fecha de feria: la foto, cuándo, dónde, y lo que el feriante puede
 * hacer, que depende de en qué anda con ella:
 *
 * - sin anotarse: «Anotarme», sólo si hay cupos (ver `cupos.ts`). Sin cupos
 *   la tarjeta queda con la fecha y el lugar, y nada más: los lugares los
 *   asigna la Dirección;
 * - anotado y sin stand: «Anotado», con la opción de cancelar;
 * - con stand: el número. Ya no se cancela desde acá (ver
 *   `cancelarInscripcion`).
 */
export function TarjetaFechaDeFeria({
  tarjeta,
  hoy,
  conRecorrido,
}: {
  tarjeta: FechaDeFeria;
  hoy: Date;
  /** La primera lleva la marca del recorrido guiado. */
  conRecorrido: boolean;
}) {
  const { edicion, anotado, stand } = tarjeta;
  const { feria } = edicion;

  // En una edición larga (la misma regla que `finDelEvento`: termina más de
  // una semana después del próximo día que abre) la tarjeta dice ese próximo
  // día; anotarse es para todas sus fechas, así que se aclara hasta cuándo va.
  const larga =
    edicion.fechaFin.getTime() >
    tarjeta.desde.getTime() + 6 * 24 * 60 * 60 * 1000;
  const cuando = [
    horarioDeTarjeta(tarjeta),
    larga ? `hasta el ${formatearFechaLarga(edicion.fechaFin)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-superficie shadow-sm sm:flex-row">
      {/* `alt` vacío: el nombre de la feria va escrito al lado. */}
      <ImagenPortada
        src={feria.imagen}
        alt=""
        icono={IconoTienda}
        sizes="(max-width: 640px) 100vw, 224px"
        className="aspect-[2/1] sm:aspect-auto sm:min-h-40 sm:w-56 sm:shrink-0"
      />

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 space-y-2">
          <FechaEnLinea tarjeta={tarjeta} hoy={hoy} />
          <div className="flex min-w-0 items-center gap-2.5">
            <CirculoDeCategoria
              categoria={feria.categoria}
              className="size-8"
            />
            <h2 className="min-w-0 text-lg font-bold tracking-tight text-slate-900">
              <Link
                href={`/ferias/${feria.slug}`}
                className="transition-colors hover:text-municipal-700"
              >
                {feria.nombre}
              </Link>
            </h2>
          </div>
          {cuando && (
            <p className="flex items-start gap-1.5 text-sm text-slate-600">
              <IconoReloj className="mt-0.5 size-4 shrink-0 text-slate-400" />
              <span className="first-letter:uppercase">{cuando}</span>
            </p>
          )}
          <p className="flex items-start gap-1.5 text-sm text-slate-600">
            <IconoUbicacion className="mt-0.5 size-4 shrink-0 text-municipal-500" />
            <span>{lugarDeEdicion(edicion, feria) || "Lugar a confirmar"}</span>
          </p>
        </div>

        {(stand !== null || anotado || HAY_CUPOS_PRESENCIALES) && (
          <div
            className="shrink-0"
            data-recorrido={conRecorrido ? "ferias-anotarme" : undefined}
          >
            {stand !== null ? (
              <div className="flex flex-col items-start gap-1 md:items-end">
                <Badge tono="amarillo">Stand {stand}</Badge>
                <p className="text-xs text-slate-500">Lugar confirmado</p>
              </div>
            ) : anotado ? (
              <div className="flex flex-col items-start gap-1 md:items-end">
                <Badge tono="verde" conPunto>
                  Anotado
                </Badge>
                <p className="text-xs text-slate-500">
                  La Dirección te confirma el lugar.
                </p>
                <BotonConfirmar
                  accion={cancelarInscripcion}
                  campos={{ edicionId: edicion.id }}
                  variante="fantasma"
                  tamanio="sm"
                  className="-ml-3 text-slate-500 hover:text-red-700 md:-mr-3 md:ml-0"
                  confirmacion={`¿Cancelar tu inscripción a ${feria.nombre}?`}
                >
                  Cancelar
                </BotonConfirmar>
              </div>
            ) : (
              <form action={anotarmeEnEdicion}>
                <input type="hidden" name="edicionId" value={edicion.id} />
                <BotonEnvio>Anotarme</BotonEnvio>
              </form>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
