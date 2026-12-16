"use client";

import Image from "next/image";
import Link from "next/link";
import {
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";

import { masDeDescubri } from "@/actions/descubri";
import { useLista } from "@/components/lista/estado-lista";
import { EnlaceConsulta } from "@/components/public/enlace-consulta";
import {
  IconoBolsaMas,
  IconoChevronAbajo,
  IconoChevronDerecha,
  IconoChevronIzquierda,
  IconoEnviar,
  IconoTilde,
  IconoWhatsapp,
} from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import type { ProductoDelFeed } from "@/lib/descubri-datos";
import { linkDeProducto } from "@/lib/ficha-de-producto";
import { formatearMoneda, iniciales } from "@/lib/format";
import { urlPublica } from "@/lib/media";
import { linkWhatsapp, mensajeConsultaProducto } from "@/lib/whatsapp";

/** La curva de todas las transiciones: arranca rápido y se asienta suave. */
const CURVA = "ease-[cubic-bezier(0.22,1,0.36,1)]";

/**
 * «Descubrí»: un producto por pantalla, deslizando hacia arriba, como los
 * reels (pedido del 16/12/2026). El orden ya viene mezclado del servidor (ver
 * `src/lib/descubri.ts`), y los productos llegan de a tandas: la primera con
 * la página y las demás a medida que se baja (`masDeDescubri`).
 *
 * **El desplazamiento** es el scroll del navegador con `scroll-snap`, no un
 * carrusel hecho a mano: el dedo, la rueda del mouse y las flechas del teclado
 * ya funcionan, y el navegador se encarga de que cada producto quede entero.
 * Las fotos de un producto se pasan de costado con el mismo mecanismo.
 *
 * **Las transiciones** cuelgan de cuál es la pantalla activa, que sale de un
 * `IntersectionObserver`: la que llega agranda la foto y sube el texto en
 * cascada; la que se va se achica y se apaga. Son transiciones de CSS, así que
 * con «reducir movimiento» del sistema quedan en nada (`motion-reduce`).
 *
 * **El fondo** de cada pantalla es la misma foto, enorme y desenfocada: cada
 * producto tiñe su pantalla con sus colores, y pasar de uno a otro se siente
 * como cambiar de ambiente. Esa copia se pide de 64 px, así que no pesa.
 *
 * Las fotos bajan a medida que se llega a ellas (`next/image` es perezoso):
 * abrir «Descubrí» trae la primera pantalla y poco más.
 *
 * Los colores son `neutral`, blanco y negro a propósito: `slate` se da vuelta
 * en el tema oscuro (`tema-oscuro.css`) y esto se ve igual en los dos temas.
 */
export function FeedDescubri({
  inicial,
  total,
  semilla,
}: {
  /** La primera tanda, que llega con la página. */
  inicial: ProductoDelFeed[];
  /** Cuántos hay en total: sirve para saber si quedan por pedir. */
  total: number;
  /** El día con el que se armó el orden (ver `semillaDeHoy`). */
  semilla: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [productos, setProductos] = useState(inicial);
  const [activa, setActiva] = useState(0);
  const [pidiendo, setPidiendo] = useState(false);
  // Si una tanda vino vacía o falló, no se insiste: se muestra el final.
  const [sinMas, setSinMas] = useState(false);
  const quedan = !sinMas && productos.length < total;

  /**
   * La tanda siguiente se pide cuando faltan pocas pantallas para llegar al
   * final de lo que hay, así llega antes de que se note. Si el vecino baja
   * más rápido que la red, ve la pantalla de «Cargando» en vez del final.
   */
  useEffect(() => {
    if (!quedan || pidiendo || activa < productos.length - 4) return;
    setPidiendo(true);
    masDeDescubri(semilla, productos.length)
      .then((tanda) => {
        if (tanda.length === 0) {
          setSinMas(true);
          return;
        }
        setProductos((previos) => {
          const ya = new Set(previos.map((producto) => producto.id));
          return [...previos, ...tanda.filter((p) => !ya.has(p.id))];
        });
      })
      .catch(() => setSinMas(true))
      .finally(() => setPidiendo(false));
  }, [activa, productos.length, quedan, pidiendo, semilla]);

  // Cada pantalla nueva se suma a lo que se observa: se vuelve a armar el
  // observador cuando llega una tanda.
  useEffect(() => {
    const raiz = contenedor.current;
    if (!raiz) return;
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (entrada.isIntersecting) {
            setActiva(Number((entrada.target as HTMLElement).dataset.indice));
          }
        }
      },
      { root: raiz, threshold: 0.6 },
    );
    raiz
      .querySelectorAll<HTMLElement>("[data-indice]")
      .forEach((pantalla) => observador.observe(pantalla));
    return () => observador.disconnect();
  }, [productos.length, quedan]);

  return (
    <div
      ref={contenedor}
      // El alto de la pantalla menos el encabezado (`h-16`).
      className="h-[calc(100dvh-4rem)] snap-y snap-mandatory overflow-y-auto overscroll-y-contain bg-neutral-950 [scrollbar-width:none] focus-visible:outline-none [&::-webkit-scrollbar]:hidden"
      aria-label="Productos de las ferias"
      aria-busy={pidiendo}
      // Para que las flechas del teclado lo muevan sin tener que hacer click.
      tabIndex={0}
    >
      {productos.map((producto, indice) => (
        <PantallaDeProducto
          key={producto.id}
          producto={producto}
          indice={indice}
          // Sólo cambian dos pantallas por vez: la que llega y la que se va.
          activa={indice === activa}
        />
      ))}

      {quedan ? (
        <PantallaCargando indice={productos.length} />
      ) : (
        <PantallaFinal
          activa={activa === productos.length}
          indice={productos.length}
        />
      )}
    </div>
  );
}

/** La que se ve si se llega al final antes que la tanda siguiente. */
function PantallaCargando({ indice }: { indice: number }) {
  return (
    <section
      data-indice={indice}
      aria-label="Cargando más productos"
      className="flex h-full snap-start items-center justify-center"
    >
      <span className="size-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
    </section>
  );
}

/** Lo que entra con retardo, en cascada, cuando la pantalla se activa. */
function Entra({
  activa,
  retardo,
  className,
  children,
}: {
  activa: boolean;
  retardo: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={
        { transitionDelay: activa ? `${retardo}ms` : "0ms" } as CSSProperties
      }
      className={cn(
        "transition-[opacity,translate] duration-700 motion-reduce:transition-none",
        CURVA,
        activa ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

const PantallaDeProducto = memo(function PantallaDeProducto({
  producto,
  indice,
  activa,
}: {
  producto: ProductoDelFeed;
  indice: number;
  activa: boolean;
}) {
  const { stand } = producto;
  const servicio = producto.tipo === "SERVICIO";
  const logo = urlPublica(stand.logo);
  const fondo = urlPublica(producto.imagenes[0]);
  const primera = indice === 0;

  return (
    <section
      data-indice={indice}
      aria-label={`${producto.nombre}, de ${stand.emprendimiento}`}
      className="relative isolate h-full snap-start snap-always overflow-hidden"
    >
      {/* El ambiente: la foto enorme y desenfocada, oscurecida abajo para que
          el texto se lea. */}
      {fondo && (
        <Image
          src={fondo}
          alt=""
          aria-hidden="true"
          fill
          sizes="64px"
          className="-z-10 scale-150 object-cover opacity-80 blur-3xl saturate-150"
        />
      )}
      <div
        className="absolute inset-0 -z-10 bg-gradient-to-b from-black/25 via-black/35 to-black/85"
        aria-hidden="true"
      />

      <div className="mx-auto flex h-full w-full max-w-md flex-col px-5 pt-5 pb-6">
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div
            className={cn(
              "relative aspect-square w-full max-w-[min(100%,calc(100dvh-20rem))] transition-[scale,opacity] duration-700 motion-reduce:transition-none",
              CURVA,
              activa ? "scale-100 opacity-100" : "scale-[0.9] opacity-50",
            )}
          >
            <FotosDelProducto
              imagenes={producto.imagenes}
              alt={producto.nombre}
              prioridad={primera}
            />
            {primera && (
              <p
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/55 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap text-white ring-1 ring-white/15 backdrop-blur-md transition-opacity duration-500",
                  activa ? "opacity-100" : "opacity-0",
                )}
              >
                <IconoChevronAbajo className="size-4 motion-safe:animate-bounce" />
                Deslizá para ver más
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 text-white">
          <div className="min-w-0 flex-1">
            <Entra activa={activa} retardo={120}>
              <Link
                href={`/stands/${stand.slug}`}
                className="inline-flex max-w-full items-center gap-2 rounded-full bg-white/10 py-1 pr-3.5 pl-1 text-[13px] font-medium text-white/90 ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/20"
              >
                {logo ? (
                  <Image
                    src={logo}
                    alt=""
                    width={24}
                    height={24}
                    className="size-6 shrink-0 rounded-full bg-white object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/90 text-[10px] font-bold text-neutral-900"
                  >
                    {iniciales(stand.emprendimiento)}
                  </span>
                )}
                <span className="truncate">{stand.emprendimiento}</span>
              </Link>
            </Entra>

            <Entra activa={activa} retardo={200}>
              <h2 className="mt-3 line-clamp-2 text-white text-[22px] leading-tight font-bold tracking-tight text-balance">
                {/* `text-white` va en el título y no alcanza con heredarlo:
                    `globals.css` pinta todos los h1–h4 de `slate-900`, y en el
                    tema claro el nombre salía oscuro sobre el fondo oscuro.
                    El nombre abre la ficha en su stand: la descripción y lo
                    que se puede elegir están ahí. */}
                <Link
                  href={linkDeProducto("", stand.slug, producto.id)}
                  className="hover:underline hover:decoration-white/40 hover:underline-offset-4"
                >
                  {producto.nombre}
                </Link>
              </h2>
            </Entra>

            {(producto.precio !== null || servicio) && (
              <Entra
                activa={activa}
                retardo={280}
                className="mt-2 flex items-center gap-2"
              >
                {producto.precio !== null && (
                  <p className="text-lg font-semibold text-white/95 tabular-nums">
                    {formatearMoneda(producto.precio)}
                  </p>
                )}
                {servicio && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium ring-1 ring-white/15">
                    Servicio
                  </span>
                )}
              </Entra>
            )}
            {/* En el celular, la fila deja libre la esquina de la burbuja de
                Migue, que está fija abajo a la derecha. */}
            <Entra
              activa={activa}
              retardo={340}
              className="mt-4 max-md:pr-[4.5rem]"
            >
              <Acciones producto={producto} />
            </Entra>
          </div>
        </div>
      </div>
    </section>
  );
});

/** La fila de botones: consultar, guardar en «Tu lista» y compartir. */
function Acciones({ producto }: { producto: ProductoDelFeed }) {
  const lista = useLista();
  const [agregado, setAgregado] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const { stand } = producto;

  useEffect(() => {
    if (!agregado && !copiado) return;
    const espera = window.setTimeout(() => {
      setAgregado(false);
      setCopiado(false);
    }, 1500);
    return () => window.clearTimeout(espera);
  }, [agregado, copiado]);

  function agregar(evento: MouseEvent<HTMLButtonElement>): void {
    if (!lista) return;
    const entro = lista.agregar(
      stand,
      {
        productoId: producto.id,
        nombre: producto.nombre,
        eleccion: null,
        imagen: producto.imagenes[0] ?? null,
        precio: producto.precio,
      },
      evento.currentTarget,
    );
    if (entro) setAgregado(true);
  }

  async function compartir(): Promise<void> {
    const url = linkDeProducto(window.location.origin, stand.slug, producto.id);
    if (navigator.share) {
      try {
        await navigator.share({ title: producto.nombre, url });
      } catch {
        // Lo canceló: no hay nada que hacer.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
    } catch {
      // Sin portapapeles no hay cómo copiarlo.
    }
  }

  return (
    <div className="flex items-center gap-2.5">
      <EnlaceConsulta
        href={linkWhatsapp(
          stand.whatsapp,
          mensajeConsultaProducto(stand.emprendimiento, producto.nombre, null),
        )}
        evento={{ producto: producto.id }}
        className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[#25d366] px-5 text-[15px] font-semibold text-white shadow-lg shadow-black/30 transition-transform hover:scale-[1.02] active:scale-[0.98]"
      >
        <IconoWhatsapp className="size-5 shrink-0" />
        <span className="truncate">Consultar</span>
        <span className="sr-only"> por {producto.nombre} por WhatsApp</span>
      </EnlaceConsulta>

      {lista && (
        <button
          type="button"
          onClick={agregar}
          aria-label={`Agregar ${producto.nombre} a tu lista`}
          title={agregado ? "Agregado a tu lista" : "Agregar a tu lista"}
          className={BOTON_VIDRIO}
        >
          {agregado ? (
            <IconoTilde className="size-5 text-emerald-300" />
          ) : (
            <IconoBolsaMas className="size-5" />
          )}
        </button>
      )}

      <button
        type="button"
        onClick={compartir}
        aria-label={`Compartir ${producto.nombre}`}
        title={copiado ? "Link copiado" : "Compartir"}
        className={BOTON_VIDRIO}
      >
        {copiado ? (
          <IconoTilde className="size-5 text-emerald-300" />
        ) : (
          <IconoEnviar className="size-5" />
        )}
      </button>
    </div>
  );
}

const BOTON_VIDRIO =
  "flex size-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-white shadow-lg shadow-black/20 ring-1 ring-white/20 backdrop-blur-md transition-[transform,background-color] hover:scale-105 hover:bg-white/25 active:scale-95";

/**
 * Las fotos de un producto, en una tarjeta blanca —el fondo que compone el
 * procesador de fotos— que se pasa de costado. Arriba, las rayitas de las
 * historias: cuántas hay y en cuál estás.
 */
function FotosDelProducto({
  imagenes,
  alt,
  prioridad,
}: {
  imagenes: string[];
  alt: string;
  prioridad: boolean;
}) {
  const pista = useRef<HTMLDivElement>(null);
  const [actual, setActual] = useState(0);
  const varias = imagenes.length > 1;

  function pasar(hacia: 1 | -1): void {
    const elemento = pista.current;
    if (elemento) {
      elemento.scrollBy({
        left: hacia * elemento.clientWidth,
        behavior: "smooth",
      });
    }
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[28px] bg-white shadow-[0_30px_60px_-15px_rgb(0_0_0/0.6)] ring-1 ring-white/20">
      <div
        ref={pista}
        onScroll={(evento) => {
          const { scrollLeft, clientWidth } = evento.currentTarget;
          if (clientWidth > 0) setActual(Math.round(scrollLeft / clientWidth));
        }}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {imagenes.map((ruta, posicion) => {
          const url = urlPublica(ruta);
          if (!url) return null;
          return (
            <div
              key={ruta}
              className="relative h-full w-full shrink-0 snap-center"
            >
              <Image
                src={url}
                alt={
                  varias
                    ? `${alt} — foto ${posicion + 1} de ${imagenes.length}`
                    : alt
                }
                fill
                sizes="(max-width: 448px) 90vw, 400px"
                priority={prioridad && posicion === 0}
                className="object-contain"
              />
            </div>
          );
        })}
      </div>

      {varias && (
        <>
          <div
            className="pointer-events-none absolute inset-x-4 top-3 flex gap-1"
            aria-hidden="true"
          >
            {imagenes.map((ruta, posicion) => (
              <span
                key={ruta}
                className="h-[3px] flex-1 overflow-hidden rounded-full bg-black/10"
              >
                <span
                  className={cn(
                    "block h-full rounded-full bg-neutral-900/70 transition-[width] duration-500",
                    CURVA,
                    posicion <= actual ? "w-full" : "w-0",
                  )}
                />
              </span>
            ))}
          </div>

          {/* En el celular se pasa con el dedo; con mouse hacen falta. */}
          {actual > 0 && (
            <BotonFlecha hacia="anterior" onClick={() => pasar(-1)} />
          )}
          {actual < imagenes.length - 1 && (
            <BotonFlecha hacia="siguiente" onClick={() => pasar(1)} />
          )}
        </>
      )}
    </div>
  );
}

function BotonFlecha({
  hacia,
  onClick,
}: {
  hacia: "anterior" | "siguiente";
  onClick: () => void;
}) {
  const Icono =
    hacia === "anterior" ? IconoChevronIzquierda : IconoChevronDerecha;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={hacia === "anterior" ? "Foto anterior" : "Foto siguiente"}
      className={cn(
        "absolute top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-800 shadow-md ring-1 ring-black/5 backdrop-blur transition hover:scale-105 hover:bg-white md:flex",
        hacia === "anterior" ? "left-3" : "right-3",
      )}
    >
      <Icono className="size-5" />
    </button>
  );
}

function PantallaFinal({
  activa,
  indice,
}: {
  activa: boolean;
  indice: number;
}) {
  return (
    <section
      data-indice={indice}
      className="relative isolate flex h-full snap-start flex-col items-center justify-center bg-gradient-to-b from-neutral-900 to-black px-6 text-center text-white"
    >
      <Entra activa={activa} retardo={0}>
        <p className="text-2xl font-bold tracking-tight">
          Viste todo lo de hoy
        </p>
      </Entra>
      <Entra activa={activa} retardo={100}>
        <p className="mt-3 max-w-xs text-sm text-white/70">
          Mañana el orden cambia. Mientras tanto, podés recorrer los stands de a
          uno.
        </p>
      </Entra>
      <Entra activa={activa} retardo={200}>
        <Link
          href="/stands"
          className="mt-6 inline-block rounded-full bg-white px-6 py-3 text-sm font-semibold text-neutral-900 shadow-lg transition-transform hover:scale-105"
        >
          Ver los emprendedores
        </Link>
      </Entra>
    </section>
  );
}
