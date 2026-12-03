import type { Prisma } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { TarjetaStand } from "@/components/public/tarjeta-stand";
import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import {
  IconoCalendario,
  IconoEnlaceExterno,
  IconoFlechaIzquierda,
  IconoGrilla,
  IconoReloj,
  IconoTienda,
  IconoUbicacion,
  IconoUsuarios,
} from "@/components/ui/iconos";
import { ImagenPortada } from "@/components/ui/imagen";
import {
  deLaFeria,
  EDICIONES_PUBLICAS,
  etapaDeEdicion,
  FERIANTES_VISIBLES,
  type EtapaEdicion,
} from "@/lib/consultas";
import { prisma } from "@/lib/db";
import {
  formatearNumero,
  formatearRangoFechas,
  hoyEnZona,
  truncar,
} from "@/lib/format";
import { mapaDeEdicion } from "@/lib/geo";
import { lugarDeEdicion, resumenHorario } from "@/lib/horarios";
import { CATEGORIAS_FERIA, type TonoBadge } from "@/lib/labels";
import { urlPublica } from "@/lib/media";

/**
 * Etiquetas de la etapa derivada.
 *
 * No se reusan `ESTADOS_EDICION` ni `TONO_ESTADO_EDICION`: ésos nombran el enum
 * de la base, que acá sólo decide si la edición se publica. Al vecino
 * «Publicada» no le dice nada —si la está viendo, está publicada—; lo que le
 * sirve saber es si es la que viene o la que está pasando ahora.
 */
const ETIQUETA_ETAPA: Record<EtapaEdicion, string> = {
  PROXIMA: "Próxima",
  EN_CURSO: "En curso",
  FINALIZADA: "Finalizada",
};

const TONO_ETAPA: Record<EtapaEdicion, TonoBadge> = {
  PROXIMA: "azul",
  EN_CURSO: "verde",
  FINALIZADA: "neutro",
};

/**
 * Cuántos feriantes se muestran en la página de la feria.
 *
 * Una feria del padrón tiene más de doscientos: acá va una muestra y el resto
 * en el directorio, que ya está paginado y filtra por esta misma feria.
 */
const FERIANTES_A_LA_VISTA = 12;

async function obtenerFeria(slug: string) {
  return prisma.feria.findFirst({
    where: { slug, activa: true },
    include: {
      ediciones: {
        where: EDICIONES_PUBLICAS,
        orderBy: { fechaInicio: "asc" },
        // Sólo para contar los puestos ocupados de cada edición: quiénes son
        // los feriantes se consulta aparte, con `deLaFeria`.
        include: { stands: { select: { vendedorId: true } } },
      },
    },
  });
}

/**
 * Los feriantes de la feria: el total y la muestra que entra en la página.
 *
 * Sólo los que ya entraron al sitio (`FERIANTES_VISIBLES`), igual que el
 * catálogo: «Ver los N en el catálogo» tiene que llevar a esos mismos N.
 */
async function obtenerFeriantes(slug: string) {
  const where: Prisma.VendedorWhereInput = {
    ...FERIANTES_VISIBLES,
    ...deLaFeria({ slug }),
  };

  const [total, muestra] = await Promise.all([
    prisma.vendedor.count({ where }),
    prisma.vendedor.findMany({
      where,
      select: {
        slug: true,
        emprendimiento: true,
        rubro: true,
        descripcion: true,
        imagenPortada: true,
        logo: true,
        _count: {
          select: { productos: { where: { disponible: true, publicado: true } } },
        },
      },
      orderBy: [{ emprendimiento: "asc" }, { id: "asc" }],
      take: FERIANTES_A_LA_VISTA,
    }),
  ]);

  return { total, muestra };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const feria = await prisma.feria.findFirst({
    where: { slug, activa: true },
    select: { nombre: true, descripcion: true, imagen: true },
  });

  if (!feria) return { title: "Feria no encontrada" };

  // Sin descripción cargada se arma una con el nombre. No se ve en la página
  // —ahí no hay nada que repetir—; es la que muestran los buscadores y la
  // vista previa al compartir el link. Ojo: devolver `description: undefined`
  // no hereda la del sitio, deja la página sin meta descripción, y el
  // `openGraph` de acá reemplaza entero al del layout.
  const descripcion = feria.descripcion
    ? truncar(feria.descripcion, 155)
    : `${feria.nombre}: fechas, lugar y feriantes de esta feria municipal de San Miguel de Tucumán.`;
  // La ruta guardada no es una dirección del sitio: sin `urlPublica` la vista
  // previa apuntaba a una imagen que daba 404 (arreglado el 3/12/2026).
  const imagen = urlPublica(feria.imagen);

  return {
    title: feria.nombre,
    description: descripcion,
    openGraph: {
      title: feria.nombre,
      description: descripcion,
      ...(imagen ? { images: [imagen] } : {}),
    },
  };
}

export default async function PaginaFeria({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const feria = await obtenerFeria(slug);

  if (!feria) notFound();

  const feriantes = await obtenerFeriantes(feria.slug);

  // Un solo `hoy` para toda la página: el mismo que decide qué ediciones siguen
  // en pie y el que después calcula la etiqueta de cada una.
  const hoy = hoyEnZona();
  const vigentes = feria.ediciones.filter(
    (edicion) => etapaDeEdicion(edicion, hoy) !== "FINALIZADA",
  );
  const proxima = vigentes[0];

  // Sin dirección no hay botón de mapa: buscar «A confirmar» en Google Maps
  // manda a cualquier lado. Las ferias del padrón se crearon con la dirección
  // vacía donde la base del municipio no la traía, y el formulario del panel
  // obliga a cargarla en cuanto alguien edita la feria.
  //
  // Si la próxima edición se hace en otro lado (`EdicionFeria.lugar`), «Dónde
  // es» dice ése: es adonde tiene que ir el vecino. Las coordenadas son del
  // lugar de siempre, así que en ese caso el mapa busca por la dirección.
  const donde = proxima ? lugarDeEdicion(proxima, feria) : feria.direccion;
  const mapa = mapaDeEdicion(proxima, feria);

  return (
    <div>
      {/* ------------------------------ Portada ----------------------------- */}
      <div className="relative">
        <ImagenPortada
          src={feria.imagen}
          alt={feria.nombre}
          icono={IconoTienda}
          prioridad
          sizes="100vw"
          className="h-56 w-full sm:h-72 lg:h-80"
        />
        {feria.imagen && (
          <div
            className="paleta-original absolute inset-0 bg-gradient-to-t from-slate-900/70 to-transparent"
            aria-hidden="true"
          />
        )}

        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
            <Badge tono="celeste" className="bg-superficie/95">
              {CATEGORIAS_FERIA[feria.categoria]}
            </Badge>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl">
              {feria.nombre}
            </h1>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/ferias"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-municipal-700"
        >
          <IconoFlechaIzquierda className="size-4" />
          Volver a las ferias
        </Link>

        <div className="mt-6 grid gap-10 lg:grid-cols-3">
          {/* ---------------------------- Contenido --------------------------- */}
          <div className="lg:col-span-2">
            {/* Vacía en las ferias del padrón hasta que la Dirección la cargue:
                ver la tarjeta. Sin ella, la página arranca por las fechas. */}
            {feria.descripcion && (
              <section className="mb-10">
                <h2 className="sr-only">Sobre la feria</h2>
                <p className="text-lg whitespace-pre-line text-slate-700">
                  {feria.descripcion}
                </p>
              </section>
            )}

            {/* ---------------------------- Ediciones -------------------------- */}
            <section>
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                Fechas
              </h2>

              {vigentes.length === 0 ? (
                <EstadoVacio
                  icono={IconoCalendario}
                  className="mt-4"
                  titulo="Sin fechas confirmadas"
                  descripcion="Todavía no hay una próxima edición publicada para esta feria."
                />
              ) : (
                <ul className="mt-4 space-y-3">
                  {vigentes.map((edicion) => {
                    const ocupados = edicion.stands.filter(
                      (stand) => stand.vendedorId !== null,
                    ).length;
                    const etapa = etapaDeEdicion(edicion, hoy);
                    const horario = resumenHorario(edicion);
                    // La aclaración va aparte sólo si los días y horas ya
                    // ocupan la línea principal; si no, ya es esa línea.
                    const aclaracion =
                      horario !== edicion.horario ? edicion.horario : null;
                    const lugar = edicion.lugar?.trim() || null;

                    return (
                      <li
                        key={edicion.id}
                        className="rounded-xl border border-slate-200 bg-superficie p-5 shadow-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            {edicion.nombre && (
                              <p className="text-sm font-medium text-municipal-600">
                                {edicion.nombre}
                              </p>
                            )}
                            <p className="mt-0.5 text-lg font-semibold text-slate-900">
                              {formatearRangoFechas(
                                edicion.fechaInicio,
                                edicion.fechaFin,
                              )}
                            </p>
                          </div>
                          <Badge
                            tono={TONO_ETAPA[etapa]}
                            conPunto={etapa === "EN_CURSO"}
                          >
                            {ETIQUETA_ETAPA[etapa]}
                          </Badge>
                        </div>

                        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                          {horario && (
                            <div className="flex items-center gap-2">
                              <dt className="sr-only">Horario</dt>
                              <IconoReloj className="size-4 shrink-0 text-slate-400" />
                              <dd>{horario}</dd>
                            </div>
                          )}
                          {lugar && (
                            <div className="flex items-center gap-2">
                              <dt className="sr-only">Lugar</dt>
                              <IconoUbicacion className="size-4 shrink-0 text-slate-400" />
                              <dd>{lugar}</dd>
                            </div>
                          )}
                          {/* Sin stands numerados no hay nada que contar:
                              «0 de 0 ocupados» es ruido. */}
                          {edicion.stands.length > 0 && (
                            <div className="flex items-center gap-2">
                              <dt className="sr-only">Stands</dt>
                              <IconoGrilla className="size-4 shrink-0 text-slate-400" />
                              <dd>
                                {ocupados} de {edicion.stands.length} stands
                                ocupados
                              </dd>
                            </div>
                          )}
                        </dl>
                        {aclaracion && (
                          <p className="mt-2 text-sm text-slate-500">
                            {aclaracion}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* --------------------------- Participantes ------------------------ */}
            <section className="mt-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Feriantes que participan
                  {feriantes.total > 0 && (
                    <span className="ml-2 text-base font-medium text-slate-500">
                      {formatearNumero(feriantes.total)}
                    </span>
                  )}
                </h2>
                {feriantes.total > 0 && (
                  <Link
                    href={`/stands?feria=${feria.slug}`}
                    className="text-sm font-medium text-municipal-600 transition-colors hover:text-municipal-700"
                  >
                    {feriantes.total > feriantes.muestra.length
                      ? `Ver los ${formatearNumero(feriantes.total)} en el catálogo`
                      : "Ver en el catálogo"}
                  </Link>
                )}
              </div>

              {feriantes.total === 0 ? (
                <EstadoVacio
                  icono={IconoUsuarios}
                  className="mt-4"
                  titulo="Todavía no hay feriantes en el sitio"
                  descripcion="Los feriantes de esta feria van a aparecer acá a medida que entren al sitio."
                />
              ) : (
                <div className="mt-4 grid gap-5 sm:grid-cols-2">
                  {feriantes.muestra.map((vendedor) => (
                    <TarjetaStand
                      key={vendedor.slug}
                      stand={{
                        slug: vendedor.slug,
                        emprendimiento: vendedor.emprendimiento,
                        rubro: vendedor.rubro,
                        descripcion: vendedor.descripcion,
                        imagenPortada: vendedor.imagenPortada,
                        logo: vendedor.logo,
                        cantidadProductos: vendedor._count.productos,
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* ----------------------------- Barra lateral ---------------------- */}
          <aside className="lg:col-span-1">
            <div className="sticky top-24 space-y-4 rounded-xl border border-slate-200 bg-superficie p-5 shadow-sm">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <IconoUbicacion className="size-4 text-municipal-500" />
                  Dónde es
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  {donde || "Lugar a confirmar"}
                </p>
                <p className="text-sm text-slate-500">
                  San Miguel de Tucumán, Tucumán
                </p>
              </div>

              {mapa && (
                <BotonLink
                  href={mapa}
                  externo
                  variante="contorno"
                  ancho
                  tamanio="md"
                >
                  Ver en Google Maps
                  <IconoEnlaceExterno className="size-4" />
                </BotonLink>
              )}

              {proxima && (
                <div className="border-t border-slate-100 pt-4">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <IconoCalendario className="size-4 text-municipal-500" />
                    {/* Si la primera edición de la lista arranca hoy o antes, no
                        es «la próxima»: es la que el vecino puede ir a ver hoy
                        mismo, y llamarla próxima lo manda a esperar. */}
                    {etapaDeEdicion(proxima, hoy) === "EN_CURSO"
                      ? "Está pasando ahora"
                      : "Próxima fecha"}
                  </h2>
                  <p className="mt-2 text-sm font-medium text-slate-900">
                    {formatearRangoFechas(proxima.fechaInicio, proxima.fechaFin)}
                  </p>
                  <p className="text-sm text-slate-600">
                    {resumenHorario(proxima)}
                  </p>
                </div>
              )}

              <div className="rounded-lg bg-acento-50 p-3 ring-1 ring-acento-300">
                <p className="text-xs text-acento-900">
                  La entrada es libre y gratuita. Las compras se hacen
                  directamente con cada feriante.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
