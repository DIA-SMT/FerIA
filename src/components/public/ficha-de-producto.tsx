"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { useUnidadesDeLaLista } from "@/components/lista/estado-lista";
import { IndicadorLista } from "@/components/lista/indicador-lista";
import { ConsultaDelProducto } from "@/components/public/consulta-del-producto";
import type {
  EstadoMarketplace,
  ProductoPublico,
} from "@/components/public/tarjeta-producto";
import { Badge } from "@/components/ui/badge";
import { estilosBoton } from "@/components/ui/boton";
import {
  IconoAcercar,
  IconoAlejar,
  IconoCerrar,
  IconoChevronDerecha,
  IconoChevronIzquierda,
  IconoEtiqueta,
  IconoFlechaIzquierda,
  IconoLapiz,
  IconoTilde,
} from "@/components/ui/iconos";
import { ImagenPortada } from "@/components/ui/imagen";
import { ListaDeVariantes } from "@/components/ui/lista-de-variantes";
import { cn } from "@/lib/cn";
import {
  abrirFicha,
  cerrarFicha,
  fotoInicial,
  linkDeProducto,
  PARAMETRO_PRODUCTO,
} from "@/lib/ficha-de-producto";
import { formatearMoneda } from "@/lib/format";
import { hayUnidades } from "@/lib/pedidos";

/** Lo que dura el cierre de `.dialogo-modal` (ver globals.css). */
const DURACION_CIERRE_MS = 200;

/**
 * La ficha de un producto del stand: la foto grande, todo lo que cargó el
 * feriante y el botón de consultar (pedido del 3/12/2026). Se abre tocando la
 * foto o el nombre en la tarjeta, y en la carta de un gastronómico, la
 * miniatura o el nombre del plato.
 *
 * Hay una sola por stand, montada en la página: abre el producto que diga la
 * URL (ver `src/lib/ficha-de-producto.ts`), así que un link compartido cae con
 * la ficha abierta y el «atrás» del celular la cierra.
 *
 * En la compu es una ventana de dos columnas: la foto con sus miniaturas a la
 * izquierda y los datos a la derecha, que scrollean solos si la descripción es
 * larga. En el celular ocupa toda la pantalla, con el botón de consultar
 * siempre a mano abajo. Tocar la foto la acerca ahí mismo, para mirar la
 * trama de un tejido (ver `Galeria`).
 *
 * Es un `<dialog>` nativo con `showModal()`, como `Dialogo`: Esc lo cierra, el
 * foco entra y vuelve, y la página de atrás queda quieta.
 *
 * En «Mi stand» se abre la misma, para que el feriante vea su producto como lo
 * ve el vecino (pedido del 3/12/2026), con `dueno`: abajo va «Editar» en lugar
 * de consultar —cada consulta cuenta en las estadísticas de la vidriera— y las
 * variantes se ven sin botones, como en su tarjeta.
 */
export function FichaDeProducto({
  productos,
  stand,
  whatsapp,
  marketplace,
  dueno,
}: {
  productos: readonly ProductoPublico[];
  stand: { slug: string; emprendimiento: string };
  whatsapp: string;
  marketplace: EstadoMarketplace;
  /**
   * Para «Mi stand». `compartibles`: los que ya ve el vecino. El link de uno
   * que espera su alta todavía no abre nada, así que no se ofrece.
   */
  dueno?: { compartibles: readonly string[] };
}) {
  const referencia = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const id = useSearchParams().get(PARAMETRO_PRODUCTO);
  const pedido = id ? (productos.find((p) => p.id === id) ?? null) : null;

  // Lo que se dibuja adentro. Se monta recién en el navegador, al abrir: con
  // un link compartido el servidor ya sabe qué producto es, pero el botón de
  // compartir depende del aparato y no puede salir distinto de los dos lados.
  const [producto, setProducto] = useState<ProductoPublico | null>(null);

  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    if (pedido) {
      setProducto(pedido);
      if (!dialogo.open) dialogo.showModal();
    } else if (dialogo.open) {
      dialogo.close();
    }
  }, [pedido]);

  // Esc cierra el `<dialog>` por su cuenta: se escucha el evento nativo para
  // sacar la ficha de la URL. Si lo cerró el «atrás», la URL ya no la tiene y
  // `cerrarFicha` no hace nada.
  //
  // El contenido se saca cuando la ficha terminó de irse (ver
  // `.dialogo-modal`): sacarlo enseguida la cerraba vacía. Si en ese rato se
  // volvió a abrir, queda.
  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    let temporizador: number | undefined;
    const alCerrar = () => {
      cerrarFicha();
      window.clearTimeout(temporizador);
      temporizador = window.setTimeout(() => {
        if (!dialogo.open) setProducto(null);
      }, DURACION_CIERRE_MS);
    };
    dialogo.addEventListener("close", alCerrar);
    return () => {
      dialogo.removeEventListener("close", alCerrar);
      window.clearTimeout(temporizador);
    };
  }, []);

  return (
    <dialog
      ref={referencia}
      aria-labelledby={idTitulo}
      onClick={(evento) => {
        // El telón, en la compu.
        if (evento.target === referencia.current) cerrarFicha();
      }}
      // `h-fit` y no `h-auto` en la compu: el modal va pegado arriba y abajo
      // de la pantalla, y con `auto` se estiraba siempre hasta el máximo.
      className={cn(
        "dialogo-modal m-0 h-dvh max-h-none w-screen max-w-none bg-superficie p-0 backdrop:bg-black/60",
        "md:m-auto md:h-fit md:max-h-[90dvh] md:w-[min(100%-3rem,60rem)] md:rounded-2xl md:border md:border-slate-200 md:shadow-xl",
      )}
    >
      {producto && (
        <Contenido
          key={producto.id}
          producto={producto}
          stand={stand}
          whatsapp={whatsapp}
          marketplace={marketplace}
          idTitulo={idTitulo}
          dueno={dueno}
        />
      )}
    </dialog>
  );
}

function Contenido({
  producto,
  stand,
  whatsapp,
  marketplace,
  idTitulo,
  dueno,
}: {
  producto: ProductoPublico;
  stand: { slug: string; emprendimiento: string };
  whatsapp: string;
  marketplace: EstadoMarketplace;
  idTitulo: string;
  dueno?: { compartibles: readonly string[] };
}) {
  const quedan = hayUnidades(producto);
  const muestraPrecio = marketplace.precios && producto.precio !== null;
  const servicio = producto.tipo === "SERVICIO";
  // La ficha tapa la bolsa del encabezado: tiene la suya, arriba (ver
  // `IndicadorLista`), y en la compu el título le deja lugar.
  const conBolsa = useUnidadesDeLaLista() > 0;

  return (
    <div
      data-producto={producto.id}
      className="relative flex h-full flex-col overflow-y-auto overscroll-contain md:max-h-[90dvh] md:flex-row md:overflow-hidden"
    >
      {/* El de cerrar, primero en el orden del foco: es lo que enfoca
          `showModal()`. La bolsa va después, aunque se vea a su izquierda. */}
      <div className="absolute top-3 right-3 z-10 hidden flex-row-reverse items-center gap-1 md:flex">
        <button
          type="button"
          onClick={cerrarFicha}
          aria-label="Cerrar"
          className="flex size-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none"
        >
          <IconoCerrar className="size-5" />
        </button>
        <IndicadorLista />
      </div>

      {/* En el celular la ficha tapa todo el stand: arriba dice de quién es
          y adónde se vuelve. */}
      <header className="sticky top-0 z-10 flex shrink-0 items-center gap-1 border-b border-slate-200 bg-superficie px-1 py-1 md:hidden">
        <button
          type="button"
          onClick={cerrarFicha}
          aria-label={`Volver a ${stand.emprendimiento}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none"
        >
          <IconoFlechaIzquierda className="size-5" />
        </button>
        <p className="truncate text-sm font-medium text-slate-700">
          {stand.emprendimiento}
        </p>
        <IndicadorLista className="ml-auto" />
      </header>

      <div className="shrink-0 md:w-[55%] md:p-5">
        <Galeria
          imagenes={producto.imagenes}
          alt={producto.nombre}
          inicial={fotoInicial(producto.id)}
        />
      </div>

      <div className="flex flex-1 flex-col md:relative md:border-l md:border-slate-200">
        <div className="flex flex-1 flex-col md:absolute md:inset-0">
          <div
            className={cn(
              "flex-1 space-y-3 px-4 pt-4 pb-2 md:min-h-0 md:overflow-y-auto md:px-6 md:pt-6",
              conBolsa ? "md:pr-28" : "md:pr-14",
            )}
          >
            {(servicio || !quedan) && (
              <div className="flex flex-wrap gap-2">
                {servicio && (
                  <Badge tono="celeste" tamanio="sm">
                    Servicio
                  </Badge>
                )}
                {!quedan && (
                  <Badge tono="neutro" tamanio="sm">
                    {servicio ? "No disponible" : "Sin stock"}
                  </Badge>
                )}
              </div>
            )}

            <h2
              id={idTitulo}
              className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
            >
              {producto.nombre}
            </h2>

            {muestraPrecio && (
              <p className="text-2xl font-bold text-slate-900">
                {formatearMoneda(producto.precio)}
              </p>
            )}

            {quedan && producto.stock !== null && producto.stock <= 5 && (
              <p className="text-sm font-medium text-amber-700">
                Quedan {producto.stock}
              </p>
            )}

            {producto.descripcion && (
              <p className="whitespace-pre-line text-slate-700">
                {producto.descripcion}
              </p>
            )}

            {dueno && (
              <ListaDeVariantes variantes={producto.variantes ?? []} todos />
            )}
          </div>

          {/* En el celular queda pegado abajo mientras se scrollea. */}
          <footer className="@container sticky bottom-0 space-y-2 border-t border-slate-200 bg-superficie px-4 py-3 md:static md:px-6 md:py-4">
            {dueno ? (
              <Link
                href={`/mi-stand/productos/${producto.id}`}
                className={estilosBoton("primario", "md", true)}
              >
                <IconoLapiz className="size-4" />
                Editar
              </Link>
            ) : (
              <ConsultaDelProducto
                producto={producto}
                stand={stand}
                whatsapp={whatsapp}
                pedidos={marketplace.pedidos}
                precios={marketplace.precios}
                texto={
                  servicio
                    ? "Consultar por este servicio"
                    : "Consultar por este producto"
                }
                ancho
                enLaFicha
              />
            )}
            {(!dueno || dueno.compartibles.includes(producto.id)) && (
              <Compartir producto={producto} stand={stand} />
            )}
          </footer>
        </div>
      </div>
    </div>
  );
}

/** Cuánto se acerca la foto al tocarla. Las fotos son de 1200 px de lado. */
const ACERCAMIENTO = 2.5;

/** Un punto de la foto, en porcentaje de su ancho y su alto. */
interface Punto {
  x: number;
  y: number;
}

/** Más de esto, en píxeles, ya no es un toque sino un arrastre. */
const TOLERANCIA_DEL_TOQUE = 6;

function entre0y100(valor: number): number {
  return Math.min(100, Math.max(0, valor));
}

/**
 * La foto grande con flechas, las miniaturas abajo (en la compu) y los
 * puntitos encima (en el celular). Se pasa también deslizando el dedo.
 *
 * Tocar la foto la acerca justo donde se tocó, y otro toque la vuelve a su
 * tamaño (pedido del 3/12/2026; antes se abría a pantalla completa). Acercada,
 * con el mouse se recorre moviéndolo, como una lupa, y con el dedo,
 * arrastrando.
 */
function Galeria({
  imagenes,
  alt,
  inicial,
}: {
  imagenes: string[];
  alt: string;
  inicial: number;
}) {
  const [indice, setIndice] = useState(() =>
    Math.min(inicial, Math.max(imagenes.length - 1, 0)),
  );
  // Como en `PasadorDeFotos`: las que ya se vieron quedan montadas, así volver
  // a una es instantáneo.
  const [vistas, setVistas] = useState<ReadonlySet<number>>(
    () => new Set([indice]),
  );
  const [acercada, setAcercada] = useState(false);
  // Aparte de `acercada` para que, al alejarse, la foto vuelva desde el mismo
  // punto y no salte al centro antes de achicarse.
  const [punto, setPunto] = useState<Punto>({ x: 50, y: 50 });
  const marco = useRef<HTMLDivElement>(null);
  const inicioDelToque = useRef<{ x: number; y: number } | null>(null);
  const arrastre = useRef<{ x: number; y: number; desde: Punto } | null>(null);
  // Cuándo fue el último deslizar o arrastrar, para que el click en que
  // termina no acerque ni aleje la foto.
  const ultimoArrastre = useRef(0);
  const varias = imagenes.length > 1;

  function ir(destino: number): void {
    const normalizado = (destino + imagenes.length) % imagenes.length;
    setIndice(normalizado);
    setVistas((previas) => new Set(previas).add(normalizado));
    setAcercada(false);
  }

  /** Dónde cae un puntero sobre la foto, en porcentaje. */
  function puntoDe(x: number, y: number): Punto {
    const caja = marco.current?.getBoundingClientRect();
    if (!caja || caja.width === 0 || caja.height === 0) return { x: 50, y: 50 };
    return {
      x: entre0y100(((x - caja.left) / caja.width) * 100),
      y: entre0y100(((y - caja.top) / caja.height) * 100),
    };
  }

  if (imagenes.length === 0) {
    return (
      <ImagenPortada
        src={null}
        alt={alt}
        icono={IconoEtiqueta}
        className="aspect-square w-full md:mx-auto md:max-w-[calc(90dvh-8.5rem)] md:rounded-xl"
      />
    );
  }

  const IconoDelToque = acercada ? IconoAlejar : IconoAcercar;

  return (
    <div>
      <div
        ref={marco}
        className={cn(
          "relative aspect-square w-full overflow-hidden bg-superficie md:mx-auto md:max-w-[calc(90dvh-8.5rem)] md:rounded-xl md:ring-1 md:ring-slate-200",
          // Acercada, arrastrar el dedo recorre la foto en vez de scrollear.
          acercada && "touch-none",
        )}
        onPointerDown={(evento) => {
          inicioDelToque.current = { x: evento.clientX, y: evento.clientY };
          if (acercada && evento.pointerType !== "mouse") {
            arrastre.current = {
              x: evento.clientX,
              y: evento.clientY,
              desde: punto,
            };
          }
        }}
        onPointerMove={(evento) => {
          if (!acercada) return;
          // Con el mouse, la foto sigue al puntero, como una lupa.
          if (evento.pointerType === "mouse") {
            setPunto(puntoDe(evento.clientX, evento.clientY));
            return;
          }
          // Con el dedo, la foto se mueve con él: el punto va al revés del
          // arrastre, y más despacio cuanto más acercada.
          const inicio = arrastre.current;
          const caja = marco.current?.getBoundingClientRect();
          if (!inicio || !caja || caja.width === 0) return;
          const factor = 100 / (ACERCAMIENTO - 1);
          setPunto({
            x: entre0y100(
              inicio.desde.x -
                ((evento.clientX - inicio.x) / caja.width) * factor,
            ),
            y: entre0y100(
              inicio.desde.y -
                ((evento.clientY - inicio.y) / caja.height) * factor,
            ),
          });
        }}
        onPointerUp={(evento) => {
          const inicio = inicioDelToque.current;
          inicioDelToque.current = null;
          arrastre.current = null;
          if (!inicio) return;
          const dx = evento.clientX - inicio.x;
          const dy = evento.clientY - inicio.y;
          if (acercada) {
            if (Math.hypot(dx, dy) > TOLERANCIA_DEL_TOQUE) {
              ultimoArrastre.current = performance.now();
            }
            return;
          }
          if (!varias) return;
          // Igual que en el visor: más de 50 px y más horizontal que vertical.
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            ultimoArrastre.current = performance.now();
            ir(dx < 0 ? indice + 1 : indice - 1);
          }
        }}
        onPointerCancel={() => {
          inicioDelToque.current = null;
          arrastre.current = null;
        }}
      >
        {/* Se agranda la caja con todas las fotos y no cada una: cambiar de
            foto ya la deja de nuevo en su tamaño (ver `ir`). */}
        <div
          className="absolute inset-0 transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{
            transform: acercada ? `scale(${ACERCAMIENTO})` : undefined,
            transformOrigin: `${punto.x}% ${punto.y}%`,
          }}
        >
          {imagenes.map((ruta, posicion) =>
            vistas.has(posicion) ? (
              <ImagenPortada
                key={ruta}
                src={ruta}
                alt={
                  varias
                    ? `${alt} — foto ${posicion + 1} de ${imagenes.length}`
                    : alt
                }
                // Acercada se pide más grande, para que no se vea borrosa.
                // Mientras llega queda la que estaba.
                sizes={
                  acercada && posicion === indice
                    ? "(min-width: 768px) 1300px, 250vw"
                    : "(min-width: 768px) 520px, 100vw"
                }
                ajuste="contain"
                prioridad={posicion === indice}
                className={cn(
                  "absolute inset-0",
                  posicion !== indice && "invisible",
                )}
              />
            ) : null,
          )}
        </div>

        <button
          type="button"
          onClick={(evento) => {
            // Deslizar o arrastrar también puede terminar en un click: ése no
            // cuenta. Por la hora y no con una marca que se apaga en el click,
            // porque después de arrastrar el dedo el click no siempre llega.
            if (performance.now() - ultimoArrastre.current < 400) return;
            if (acercada) {
              setAcercada(false);
              return;
            }
            // Con el teclado (`detail` 0) no hay dónde se tocó: al centro.
            setPunto(
              evento.detail === 0
                ? { x: 50, y: 50 }
                : puntoDe(evento.clientX, evento.clientY),
            );
            setAcercada(true);
          }}
          aria-label={`Acercar la foto de ${alt}`}
          aria-pressed={acercada}
          className={cn(
            "absolute inset-0 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none focus-visible:ring-inset",
            acercada ? "cursor-zoom-out" : "cursor-zoom-in",
          )}
        >
          <span className="absolute right-2 bottom-2 flex size-9 items-center justify-center rounded-full bg-superficie/90 text-slate-700 shadow-sm">
            <IconoDelToque className="size-4" />
          </span>
        </button>

        {varias && (
          <>
            <FlechaDeLaFicha hacia="anterior" onClick={() => ir(indice - 1)} />
            <FlechaDeLaFicha hacia="siguiente" onClick={() => ir(indice + 1)} />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-superficie/85 px-2 py-1.5 shadow-sm md:hidden"
            >
              {imagenes.map((ruta, posicion) => (
                <span
                  key={ruta}
                  className={cn(
                    "size-1.5 rounded-full",
                    posicion === indice ? "bg-slate-900" : "bg-slate-400",
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {varias && (
        <ul className="mx-auto mt-3 hidden max-w-[calc(90dvh-8.5rem)] gap-2 overflow-x-auto pb-1 md:flex">
          {imagenes.map((ruta, posicion) => (
            <li key={ruta} className="shrink-0">
              <button
                type="button"
                onClick={() => ir(posicion)}
                aria-label={`Ver la foto ${posicion + 1} de ${imagenes.length}`}
                aria-current={posicion === indice}
                className={cn(
                  "block overflow-hidden rounded-lg ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600",
                  posicion === indice
                    ? "ring-2 ring-municipal-500"
                    : "opacity-70 ring-slate-200 hover:opacity-100",
                )}
              >
                <ImagenPortada
                  src={ruta}
                  alt=""
                  sizes="56px"
                  ajuste="contain"
                  className="size-14"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FlechaDeLaFicha({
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
      aria-label={
        hacia === "anterior" ? "Ver la foto anterior" : "Ver la foto siguiente"
      }
      className={cn(
        "absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-superficie/90 text-slate-700 shadow-sm transition-colors hover:bg-superficie hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none",
        hacia === "anterior" ? "left-2" : "right-2",
      )}
    >
      <Icono className="size-5" />
    </button>
  );
}

/**
 * El link del producto. En el celular abre el menú de compartir del teléfono
 * (WhatsApp, Instagram…); en la compu lo copia.
 */
function Compartir({
  producto,
  stand,
}: {
  producto: ProductoPublico;
  stand: { slug: string; emprendimiento: string };
}) {
  const [estado, setEstado] = useState<"listo" | "copiado" | "fallo">("listo");
  // Sólo se monta en el navegador (ver `FichaDeProducto`), así que se puede
  // preguntar por el aparato al dibujar.
  const conMenu =
    typeof navigator.share === "function" &&
    window.matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    if (estado === "listo") return;
    const espera = window.setTimeout(() => setEstado("listo"), 2500);
    return () => window.clearTimeout(espera);
  }, [estado]);

  async function compartir(): Promise<void> {
    const url = linkDeProducto(window.location.origin, stand.slug, producto.id);
    if (conMenu) {
      try {
        await navigator.share({
          title: producto.nombre,
          text: `${producto.nombre}, de ${stand.emprendimiento}`,
          url,
        });
      } catch {
        // Cerró el menú sin elegir: no hay nada que avisar.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setEstado("copiado");
    } catch {
      setEstado("fallo");
    }
  }

  return (
    <button
      type="button"
      onClick={compartir}
      className={cn(estilosBoton("fantasma", "sm", true), "text-slate-600")}
    >
      {estado === "copiado" ? (
        <>
          <IconoTilde className="size-4 text-emerald-600" />
          Link copiado
        </>
      ) : estado === "fallo" ? (
        "No se pudo copiar el link"
      ) : conMenu ? (
        "Compartir este producto"
      ) : (
        "Copiar el link de este producto"
      )}
    </button>
  );
}

/**
 * El nombre del producto en la tarjeta, que abre su ficha.
 *
 * Es un link de verdad (`?producto=…`): con la ruedita del mouse o «abrir en
 * otra pestaña» abre el stand con esa ficha. Un click común la abre acá
 * mismo, sin ir al servidor.
 */
export function EnlaceAFicha({
  id,
  children,
  className,
}: {
  id: string;
  children: ReactNode;
  className?: string;
}) {
  function alTocar(evento: MouseEvent<HTMLAnchorElement>): void {
    if (
      evento.button !== 0 ||
      evento.metaKey ||
      evento.ctrlKey ||
      evento.shiftKey ||
      evento.altKey
    ) {
      return;
    }
    evento.preventDefault();
    abrirFicha(id);
  }

  return (
    <a
      href={`?${PARAMETRO_PRODUCTO}=${encodeURIComponent(id)}`}
      onClick={alTocar}
      className={cn(
        "underline-offset-2 transition-colors hover:text-municipal-700 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600",
        className,
      )}
    >
      {children}
    </a>
  );
}
