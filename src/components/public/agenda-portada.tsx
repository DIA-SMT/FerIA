import type { CategoriaFeria } from "@prisma/client";
import Link from "next/link";

import { estilosBoton } from "@/components/ui/boton";
import {
  IconoChevronDerecha,
  IconoEnlaceExterno,
  IconoReloj,
  IconoTienda,
  IconoUbicacion,
} from "@/components/ui/iconos";
import {
  COLOR_CATEGORIA,
  ICONOS_CATEGORIA,
} from "@/components/ui/iconos-por-clave";
import { ImagenPortada } from "@/components/ui/imagen";
import { cn } from "@/lib/cn";
import { mapaDeEdicion } from "@/lib/geo";
import {
  abreEnFecha,
  diaDeFecha,
  etiquetaDeFecha,
  etiquetaDeTarjeta,
  horarioDeTarjeta,
  lugarDeEdicion,
  rangoDeLaSemana,
  semanaDe,
  type EdicionConHorario,
  type TarjetaDeAgenda,
} from "@/lib/horarios";
import { DIAS_SEMANA } from "@/lib/labels";

/*
  La agenda de la portada: «Ferias de esta semana» o «Próximas ferias».

  Con ferias esta semana, arriba va la semana entera como un calendario, sólo
  para mirar: qué día hay feria y cuál es hoy. Como los días ya están ahí, las
  tarjetas no repiten la fecha. En «Próximas ferias» no hay semana que mostrar
  y la fecha vuelve a la tarjeta.

  Con una o dos ferias las tarjetas van anchas, con la foto grande y «Cómo
  llegar»; con tres o más, la grilla de cuatro. Hasta el 30/11/2026 era
  siempre la grilla, y con una sola feria la sección quedaba casi vacía.
*/

/** Lo que la portada trae de cada edición para mostrarla. */
export interface EdicionDeLaPortada extends EdicionConHorario {
  id: string;
  lugar: string | null;
  feria: {
    nombre: string;
    slug: string;
    direccion: string;
    categoria: CategoriaFeria;
    imagen: string | null;
    latitud: number | null;
    longitud: number | null;
  };
}

type Tarjeta = TarjetaDeAgenda<EdicionDeLaPortada>;

/** Hasta cuántas tarjetas van anchas; con más, la grilla. */
const MAXIMO_DE_ANCHAS = 2;

export function AgendaDeLaPortada({
  hoy,
  deEstaSemana,
  tarjetas,
  semana,
}: {
  hoy: Date;
  deEstaSemana: boolean;
  tarjetas: Tarjeta[];
  /** Todas las de esta semana, para la franja de los siete días. */
  semana: Tarjeta[];
}) {
  const anchas = tarjetas.length <= MAXIMO_DE_ANCHAS;

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {deEstaSemana ? "Ferias de esta semana" : "Próximas ferias"}
          </h2>
          <p className="mt-1 text-slate-600">
            Organizate y disfrutá de las ferias de tu barrio.
          </p>
        </div>
        <Link
          href="/ferias"
          className="inline-flex items-center gap-1 text-sm font-medium text-municipal-600 transition-colors hover:text-municipal-700"
        >
          Ver todas las ferias
          <IconoChevronDerecha className="size-4" />
        </Link>
      </div>

      {tarjetas.length === 0 ? (
        <p className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-5 text-slate-600">
          Todavía no hay próximas fechas publicadas.
        </p>
      ) : (
        <>
          {deEstaSemana && <SemanaDeFerias hoy={hoy} tarjetas={semana} />}

          <div
            className={cn(
              "mt-6 grid gap-4",
              anchas
                ? tarjetas.length > 1 && "lg:grid-cols-2"
                : "sm:grid-cols-2 xl:grid-cols-4",
            )}
          >
            {tarjetas.map((tarjeta) =>
              anchas ? (
                <TarjetaAncha
                  key={tarjeta.edicion.id}
                  tarjeta={tarjeta}
                  hoy={hoy}
                  conFecha={!deEstaSemana}
                  sola={tarjetas.length === 1}
                />
              ) : (
                <TarjetaChica
                  key={tarjeta.edicion.id}
                  tarjeta={tarjeta}
                  hoy={hoy}
                  conFecha={!deEstaSemana}
                />
              ),
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Cuántas ferias muestra cada día de la semana antes de resumir con «+N». */
const FERIAS_POR_DIA = 3;

/**
 * La semana de lunes a domingo, con las ferias de cada día. Sólo para mirar:
 * los días no son links, para eso están las tarjetas de abajo.
 *
 * En el celular cada día mide unos 45 px, así que ahí van sólo los íconos;
 * los nombres aparecen desde `lg`, donde un día mide más de 130 px.
 */
function SemanaDeFerias({ hoy, tarjetas }: { hoy: Date; tarjetas: Tarjeta[] }) {
  return (
    <div className="mt-8">
      <p className="text-sm font-medium text-slate-500">
        {rangoDeLaSemana(hoy)}
      </p>
      <ol className="mt-3 grid grid-cols-7 gap-1.5 sm:gap-2">
        {semanaDe(hoy).map((fecha) => {
          const paso = fecha.getTime() < hoy.getTime();
          const esHoy = fecha.getTime() === hoy.getTime();
          // Los días que ya pasaron no muestran ferias: ya terminaron.
          const ferias = paso
            ? []
            : tarjetas
                .map((tarjeta) => tarjeta.edicion)
                .filter((edicion) => abreEnFecha(edicion, fecha));
          const etiqueta = etiquetaDeFecha(fecha);
          const sobran = ferias.length - FERIAS_POR_DIA;

          return (
            <li
              key={fecha.toISOString()}
              className={cn(
                "flex min-h-24 min-w-0 flex-col gap-2 rounded-xl p-1.5 ring-1 sm:p-2.5",
                esHoy
                  ? "bg-acento-50 ring-acento-300"
                  : ferias.length > 0
                    ? "bg-municipal-50 ring-municipal-200"
                    : "bg-superficie ring-slate-200",
              )}
            >
              <span className="sr-only">
                {DIAS_SEMANA[diaDeFecha(fecha)]} {etiqueta.numero}
                {esHoy && ", hoy"}
                {ferias.length > 0 &&
                  `: ${ferias.map((edicion) => edicion.feria.nombre).join(", ")}`}
              </span>

              <span
                aria-hidden="true"
                className={cn(
                  "flex flex-col items-center leading-none lg:flex-row lg:items-baseline lg:gap-1.5",
                  paso
                    ? "text-slate-400"
                    : esHoy
                      ? "text-acento-900"
                      : ferias.length > 0
                        ? "text-municipal-700"
                        : "text-slate-500",
                )}
              >
                <span className="text-[11px] font-semibold tracking-wide">
                  {etiqueta.dia}
                </span>
                <span className="mt-1 text-lg font-bold tabular-nums lg:mt-0">
                  {etiqueta.numero}
                </span>
                {esHoy && (
                  <span className="ml-auto hidden text-[11px] font-semibold lg:inline">
                    Hoy
                  </span>
                )}
              </span>

              {ferias.length > 0 && (
                <span
                  aria-hidden="true"
                  className="flex flex-col items-center gap-1 lg:items-stretch"
                >
                  {ferias.slice(0, FERIAS_POR_DIA).map((edicion) => {
                    const Icono = ICONOS_CATEGORIA[edicion.feria.categoria];
                    return (
                      <span
                        key={edicion.id}
                        className="flex min-w-0 items-center gap-1.5"
                      >
                        <span
                          className={cn(
                            "paleta-original flex size-6 shrink-0 items-center justify-center rounded-full text-white",
                            COLOR_CATEGORIA[edicion.feria.categoria],
                          )}
                        >
                          <Icono className="size-3.5" />
                        </span>
                        <span className="hidden truncate text-xs font-medium text-slate-700 lg:inline">
                          {edicion.feria.nombre}
                        </span>
                      </span>
                    );
                  })}
                  {sobran > 0 && (
                    <span className="text-[11px] font-semibold text-municipal-700">
                      +{sobran}
                    </span>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * «5–6 DIC» o «SÁB 5 DIC», para las tarjetas de «Próximas ferias» y las de
 * «Mis ferias» del feriante. En ámbar si arranca hoy, como el día de hoy en
 * la semana.
 */
export function FechaEnLinea({
  tarjeta,
  hoy,
  className,
}: {
  tarjeta: { desde: Date; hasta: Date };
  hoy: Date;
  className?: string;
}) {
  const etiqueta = etiquetaDeTarjeta(tarjeta.desde, tarjeta.hasta);
  const esHoy = tarjeta.desde.getTime() === hoy.getTime();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold tracking-wide tabular-nums",
        esHoy
          ? "bg-acento-100 text-acento-900"
          : "bg-municipal-50 text-municipal-700",
        className,
      )}
    >
      {[etiqueta.dia, etiqueta.numero, etiqueta.mes].filter(Boolean).join(" ")}
    </span>
  );
}

/** El círculo de color con el ícono de la categoría de la feria. */
export function CirculoDeCategoria({
  categoria,
  className,
}: {
  categoria: CategoriaFeria;
  className?: string;
}) {
  const Icono = ICONOS_CATEGORIA[categoria];
  return (
    <span
      className={cn(
        "paleta-original flex shrink-0 items-center justify-center rounded-full text-white",
        COLOR_CATEGORIA[categoria],
        className,
      )}
      aria-hidden="true"
    >
      <Icono className="size-1/2" />
    </span>
  );
}

/**
 * La tarjeta ancha, para cuando hay una o dos ferias: foto grande a la
 * izquierda, y a la derecha los datos completos y dos botones.
 *
 * Toda la tarjeta lleva a la feria —el link es el nombre, estirado con
 * `after:inset-0`—, y «Cómo llegar» va por encima con `z-10`: un `<a>` no
 * puede ir adentro de otro. «Ver la feria» se ve como botón pero es parte de
 * la tarjeta, por eso va oculto para el lector de pantalla, que ya tiene el
 * link en el nombre.
 */
function TarjetaAncha({
  tarjeta,
  hoy,
  conFecha,
  sola,
}: {
  tarjeta: Tarjeta;
  hoy: Date;
  conFecha: boolean;
  sola: boolean;
}) {
  const { edicion } = tarjeta;
  const { feria } = edicion;
  const horario = horarioDeTarjeta(tarjeta);
  const mapa = mapaDeEdicion(edicion, feria);

  return (
    <article
      className={cn(
        "group relative grid min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-superficie shadow-sm transition-all hover:-translate-y-0.5 hover:border-celeste-300 hover:shadow-md",
        sola
          ? "md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
          : "sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]",
      )}
    >
      {/* `alt` vacío: el nombre de la feria va escrito al lado. */}
      <ImagenPortada
        src={feria.imagen}
        alt=""
        icono={IconoTienda}
        sizes={
          sola
            ? "(max-width: 768px) 100vw, 55vw"
            : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
        }
        className={cn(
          "aspect-[16/9]",
          sola ? "md:aspect-auto md:min-h-72" : "sm:aspect-auto sm:min-h-56",
        )}
      />

      <div className="flex min-w-0 flex-col justify-center gap-4 p-5 sm:p-6 lg:p-8">
        {conFecha && (
          <FechaEnLinea tarjeta={tarjeta} hoy={hoy} className="self-start" />
        )}

        <div className="flex min-w-0 items-center gap-3">
          <CirculoDeCategoria
            categoria={feria.categoria}
            className={sola ? "size-11" : "size-10"}
          />
          <h3
            className={cn(
              "min-w-0 font-bold tracking-tight text-slate-900",
              sola ? "text-2xl" : "text-xl",
            )}
          >
            <Link
              href={`/ferias/${feria.slug}`}
              className="outline-none group-hover:text-municipal-700 after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-municipal-500"
            >
              {feria.nombre}
            </Link>
          </h3>
        </div>

        <div className="space-y-1.5 text-sm text-slate-600 sm:text-base">
          {horario && (
            <p className="flex items-start gap-2">
              <IconoReloj className="mt-0.5 size-4 shrink-0 text-slate-400 sm:mt-1" />
              <span>{horario}</span>
            </p>
          )}
          <p className="flex items-start gap-2">
            <IconoUbicacion className="mt-0.5 size-4 shrink-0 text-municipal-500 sm:mt-1" />
            <span>{lugarDeEdicion(edicion, feria) || "Lugar a confirmar"}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <span aria-hidden="true" className={estilosBoton("primario", "md")}>
            Ver la feria
            <IconoChevronDerecha className="size-4" />
          </span>
          {mapa && (
            <a
              href={mapa}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(estilosBoton("contorno", "md"), "relative z-10")}
            >
              Cómo llegar
              <IconoEnlaceExterno className="size-4" />
              <span className="sr-only">
                {" "}
                a {feria.nombre} (se abre Google Maps)
              </span>
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

/** La tarjeta de la grilla, para cuando hay tres ferias o más. */
function TarjetaChica({
  tarjeta,
  hoy,
  conFecha,
}: {
  tarjeta: Tarjeta;
  hoy: Date;
  conFecha: boolean;
}) {
  const { edicion } = tarjeta;
  const { feria } = edicion;
  const horario = horarioDeTarjeta(tarjeta);

  return (
    <Link
      href={`/ferias/${feria.slug}`}
      // `min-w-0` es obligatorio acá, no decorativo: un ítem de grid tiene
      // `min-width: auto`, la dirección de abajo usa `truncate` —o sea
      // `white-space: nowrap`— y entonces su ancho mínimo es el texto entero.
      // Sin esto la tarjeta medía 491 px dentro de una columna de 343 y la
      // portada entera desbordaba a lo ancho en el teléfono.
      className="group flex min-w-0 flex-col rounded-xl border border-slate-200 bg-superficie p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-celeste-300 hover:shadow-md"
    >
      {/* `alt` vacío porque el nombre de la feria va escrito justo abajo:
          anunciarlo dos veces es ruido para quien escucha. */}
      <span className="relative">
        <ImagenPortada
          src={feria.imagen}
          alt=""
          icono={IconoTienda}
          sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
          className="aspect-[16/10] rounded-lg"
        />
        {conFecha && (
          <FechaEnLinea
            tarjeta={tarjeta}
            hoy={hoy}
            className="absolute top-2 left-2 shadow-sm"
          />
        )}
      </span>

      <span className="mt-3 flex min-w-0 items-start gap-2.5">
        <CirculoDeCategoria
          categoria={feria.categoria}
          className="mt-0.5 size-9"
        />

        <span className="min-w-0 flex-1">
          <span className="lineas-2 block font-semibold text-slate-900 group-hover:text-municipal-700">
            {feria.nombre}
          </span>
          {/* El horario se deja envolver en dos líneas en vez de recortarse:
              una feria con horas distintas por día —«de 18 a 24, sábados y
              domingos de 12 a 24»— no entra en una línea de 215 px, y cortada
              deja justo el dato que nadie puede adivinar. La dirección sí se
              recorta: está completa a un clic, en la página de la feria. */}
          {horario && (
            <span className="mt-1 flex items-start gap-1.5 text-sm text-slate-600">
              <IconoReloj className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
              <span className="lineas-2">{horario}</span>
            </span>
          )}
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-slate-500">
            <IconoUbicacion className="size-3.5 shrink-0 text-municipal-500" />
            <span className="truncate">
              {lugarDeEdicion(edicion, feria) || "Lugar a confirmar"}
            </span>
          </span>
        </span>

        <IconoChevronDerecha className="mt-2 size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
