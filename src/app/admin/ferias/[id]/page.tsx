import Link from "next/link";
import { notFound } from "next/navigation";

import { eliminarFeria } from "@/actions/ferias";
import { EncabezadoPagina } from "@/components/admin/encabezado-pagina";
import { BarraOcupacion } from "@/components/admin/graficos";
import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import {
  IconoCalendario,
  IconoChevronAbajo,
  IconoEnlaceExterno,
  IconoInfo,
  IconoLapiz,
  IconoMas,
  IconoTacho,
} from "@/components/ui/iconos";
import { ImagenPortada } from "@/components/ui/imagen";
import { Tarjeta, TarjetaCuerpo } from "@/components/ui/tarjeta";
import { etapaDeEdicion } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { contar, nombreDeFecha, situacionDeFecha } from "@/lib/fechas-de-feria";
import { formatearMoneda, formatearRangoFechas, hoyEnZona } from "@/lib/format";
import { linkGoogleMaps } from "@/lib/geo";
import { resumenHorario } from "@/lib/horarios";
import { CATEGORIAS_FERIA } from "@/lib/labels";
import { hayCanon } from "@/lib/modulo-canon";

export const metadata = { title: "Feria" };

/**
 * Una feria en el panel: sus fechas y, para cada una, ir a asignar stands.
 *
 * Arriba lo que viene, cada fecha con sus dos botones; las pasadas, plegadas
 * debajo; y lo que se usa poco —coordenadas, borrar la feria— al final.
 */
export default async function PaginaDetalleFeria({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const hoy = hoyEnZona();

  const feria = await prisma.feria.findUnique({
    where: { id },
    include: {
      ediciones: {
        orderBy: { fechaInicio: "asc" },
        include: {
          _count: { select: { stands: true } },
          stands: {
            where: { vendedorId: { not: null } },
            select: { vendedorId: true },
          },
          inscripciones: { select: { vendedorId: true } },
        },
      },
    },
  });

  if (!feria) notFound();

  const mostrarCanon = hayCanon();
  const fechas = feria.ediciones.map((edicion) => {
    const conStand = new Set(edicion.stands.map((s) => s.vendedorId));
    return {
      ...edicion,
      etapa: etapaDeEdicion(edicion, hoy),
      asignados: edicion.stands.length,
      sinStand: edicion.inscripciones.filter(
        (inscripcion) => !conStand.has(inscripcion.vendedorId),
      ).length,
    };
  });
  const proximas = fechas.filter((fecha) => fecha.etapa !== "FINALIZADA");
  // Las pasadas, de la más reciente a la más vieja.
  const pasadas = fechas
    .filter((fecha) => fecha.etapa === "FINALIZADA")
    .reverse();

  const mapa = linkGoogleMaps(feria.latitud, feria.longitud);
  const cargarFecha = `/admin/ferias/${feria.id}/ediciones/nueva`;

  return (
    <>
      <EncabezadoPagina
        titulo={feria.nombre}
        descripcion={feria.direccion}
        migas={[
          { href: "/admin/ferias", texto: "Ferias" },
          { texto: feria.nombre },
        ]}
        acciones={
          <>
            <BotonLink
              href={`/ferias/${feria.slug}`}
              externo
              variante="contorno"
              tamanio="sm"
            >
              Ver en el sitio
              <IconoEnlaceExterno className="size-4" />
            </BotonLink>
            <BotonLink
              href={`/admin/ferias/${feria.id}/editar`}
              variante="contorno"
              tamanio="sm"
            >
              <IconoLapiz className="size-4" />
              Editar datos
            </BotonLink>
            <BotonLink href={cargarFecha} tamanio="sm">
              <IconoMas className="size-4" />
              Cargar fecha
            </BotonLink>
          </>
        }
      />

      {!feria.activa && (
        <p className="mb-5 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <IconoInfo className="mt-0.5 size-4 shrink-0 text-slate-500" />
          <span>
            Esta feria está <strong>inactiva</strong>: no aparece en el sitio,
            aunque tenga fechas. Para mostrarla, entrá a{" "}
            <Link
              href={`/admin/ferias/${feria.id}/editar`}
              className="font-medium text-municipal-600 underline hover:text-municipal-700"
            >
              Editar datos
            </Link>{" "}
            y marcá «Feria activa».
          </span>
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* ------------------------------ Fechas ------------------------------ */}
        <div className="space-y-5 lg:col-span-2">
          <section aria-labelledby="proximas-fechas">
            <h2
              id="proximas-fechas"
              className="mb-3 text-base font-semibold text-slate-900"
            >
              Próximas fechas
            </h2>

            {proximas.length === 0 ? (
              <Tarjeta>
                <EstadoVacio
                  icono={IconoCalendario}
                  titulo="Sin fechas próximas"
                  descripcion="Mientras no tenga una fecha cargada, la feria no aparece en el inicio del sitio."
                  accion={
                    <BotonLink href={cargarFecha} tamanio="sm">
                      <IconoMas className="size-4" />
                      Cargar fecha
                    </BotonLink>
                  }
                />
              </Tarjeta>
            ) : (
              <ul className="space-y-3">
                {proximas.map((fecha) => {
                  const situacion = situacionDeFecha(fecha.etapa, fecha.estado);
                  const horario = resumenHorario(fecha);
                  return (
                    <li key={fecha.id}>
                      <Tarjeta>
                        <TarjetaCuerpo className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-semibold text-slate-900">
                                {nombreDeFecha(fecha)}
                              </h3>
                              <p className="mt-0.5 text-sm text-slate-600">
                                {[
                                  // Con nombre propio, los días van acá abajo.
                                  fecha.nombre &&
                                    formatearRangoFechas(
                                      fecha.fechaInicio,
                                      fecha.fechaFin,
                                    ),
                                  horario,
                                  fecha.lugar && `En ${fecha.lugar}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <Badge
                              tono={situacion.tono}
                              tamanio="sm"
                              conPunto={situacion.conPunto}
                            >
                              {situacion.texto}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                            <span className="flex items-center gap-2">
                              <BarraOcupacion
                                ocupados={fecha.asignados}
                                total={fecha._count.stands}
                              />
                              stands asignados
                            </span>
                            {fecha.sinStand > 0 && (
                              <span className="font-medium text-acento-800">
                                {contar(fecha.sinStand, "anotado", "anotados")}{" "}
                                sin stand
                              </span>
                            )}
                            {mostrarCanon && (
                              <span className="text-slate-500">
                                Canon: {formatearMoneda(fecha.montoCanon)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <BotonLink
                              href={`/admin/ediciones/${fecha.id}`}
                              tamanio="sm"
                            >
                              Asignar stands
                            </BotonLink>
                            <BotonLink
                              href={`/admin/ediciones/${fecha.id}/editar`}
                              variante="contorno"
                              tamanio="sm"
                            >
                              <IconoLapiz className="size-4" />
                              Editar
                            </BotonLink>
                          </div>
                        </TarjetaCuerpo>
                      </Tarjeta>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {pasadas.length > 0 && (
            <details className="group rounded-xl border border-slate-200 bg-superficie">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-slate-700 sm:px-5 [&::-webkit-details-marker]:hidden">
                Fechas pasadas ({pasadas.length})
                <IconoChevronAbajo className="size-4 text-slate-400 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {pasadas.map((fecha) => (
                  <li key={fecha.id}>
                    <Link
                      href={`/admin/ediciones/${fecha.id}`}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm hover:bg-slate-50 sm:px-5"
                    >
                      <span className="text-slate-800">
                        {nombreDeFecha(fecha)}
                        {fecha.nombre && (
                          <span className="text-slate-500">
                            {" "}
                            ·{" "}
                            {formatearRangoFechas(
                              fecha.fechaInicio,
                              fecha.fechaFin,
                            )}
                          </span>
                        )}
                      </span>
                      <span className="text-slate-500">
                        {contar(
                          fecha.asignados,
                          "stand asignado",
                          "stands asignados",
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        {/* ------------------------------- La feria ----------------------------- */}
        <div className="space-y-5">
          <Tarjeta className="overflow-hidden">
            <ImagenPortada
              src={feria.imagen}
              alt={feria.nombre}
              sizes="(max-width: 1024px) 100vw, 33vw"
              className="aspect-[16/9] w-full"
            />
            <TarjetaCuerpo className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge tono="celeste">
                  {CATEGORIAS_FERIA[feria.categoria]}
                </Badge>
                {!feria.activa && <Badge tono="neutro">Inactiva</Badge>}
              </div>

              <p className="text-sm whitespace-pre-line text-slate-600">
                {feria.descripcion}
              </p>

              <p className="border-t border-slate-100 pt-3 text-sm">
                {mapa ? (
                  <a
                    href={mapa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-municipal-600 hover:text-municipal-700"
                  >
                    Ver la ubicación en el mapa
                    <IconoEnlaceExterno className="size-3.5" />
                  </a>
                ) : (
                  <span className="text-slate-500">
                    Sin ubicación en el mapa: se carga en «Editar datos».
                  </span>
                )}
              </p>
            </TarjetaCuerpo>
          </Tarjeta>

          <details className="group rounded-xl border border-red-200 bg-superficie">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-red-700 sm:px-5 [&::-webkit-details-marker]:hidden">
              Eliminar feria
              <IconoChevronAbajo className="size-4 text-red-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-3 border-t border-red-100 px-4 py-4 sm:px-5">
              <p className="text-sm text-slate-600">
                {mostrarCanon
                  ? "Se borran también sus fechas, sus stands y los pagos de canon."
                  : "Se borran también sus fechas y sus stands."}{" "}
                Si sólo querés que deje de verse, desmarcá «Feria activa» en
                «Editar datos».
              </p>
              <BotonConfirmar
                accion={eliminarFeria}
                campos={{ feriaId: feria.id }}
                confirmacion={`¿Eliminar "${feria.nombre}"? Se van a borrar ${contar(feria.ediciones.length, "fecha", "fechas")} y todos sus stands${mostrarCanon ? ", además de los pagos de canon asociados" : ""}. Esta acción no se puede deshacer.`}
                tamanio="md"
              >
                <IconoTacho className="size-4" />
                Eliminar feria
              </BotonConfirmar>
            </div>
          </details>
        </div>
      </div>
    </>
  );
}
