import type { TipoDeOferta } from "@prisma/client";

import { BotonAgregar } from "@/components/carrito/boton-agregar";
import { EnlaceConsulta } from "@/components/public/enlace-consulta";
import { Badge } from "@/components/ui/badge";
import { CarruselDeFotos } from "@/components/ui/carrusel-de-fotos";
import {
  IconoCubiertos,
  IconoEtiqueta,
  IconoWhatsapp,
} from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { formatearMoneda } from "@/lib/format";
import { hayUnidades, sePuedePedir } from "@/lib/pedidos";
import { linkWhatsapp, mensajeConsultaProducto } from "@/lib/whatsapp";

export interface ProductoPublico {
  id: string;
  tipo: TipoDeOferta;
  nombre: string;
  descripcion: string | null;
  imagenes: string[];
  disponible: boolean;
  /** Ya convertido a `number`: un `Decimal` de Prisma no cruza al cliente. */
  precio: number | null;
  stock: number | null;
  /** La sección de la carta, si es de un gastronómico. */
  seccion?: string | null;
}

/**
 * Qué parte del marketplace está habilitada.
 *
 * Llega como prop y no se lee del entorno acá por la misma razón que `hayIA`:
 * la decisión se toma una vez en la página, que es un Server Component, y así
 * el componente del carrito ni siquiera entra en el bundle cuando está
 * apagado. Ver `src/lib/marketplace.ts`.
 */
export interface EstadoMarketplace {
  precios: boolean;
  pedidos: boolean;
}

interface PropsTarjetaProducto {
  producto: ProductoPublico;
  stand: { slug: string; emprendimiento: string };
  whatsapp: string;
  marketplace: EstadoMarketplace;
}

export function TarjetaProducto({
  producto,
  stand,
  whatsapp,
  marketplace,
}: PropsTarjetaProducto) {
  const quedan = hayUnidades(producto);
  const muestraPrecio = marketplace.precios && producto.precio !== null;
  const servicio = producto.tipo === "SERVICIO";

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-superficie shadow-sm transition-shadow hover:shadow-md">
      <div className="relative">
        <CarruselDeFotos
          imagenes={producto.imagenes}
          alt={producto.nombre}
          icono={IconoEtiqueta}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          ajuste="contain"
          className="aspect-square w-full"
        />
        {/* `pointer-events-none`: el velo de «sin stock» es informativo y tapa
            toda la foto, así que sin esto se comía los clicks de las flechas y
            un producto agotado quedaba con cuatro fotos inalcanzables. */}
        {!quedan && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-superficie/70">
            <Badge tono="neutro">
              {servicio ? "No disponible" : "Sin stock"}
            </Badge>
          </div>
        )}
        {/* Sólo el servicio lleva etiqueta: en un catálogo que casi todo es
            producto, ponerle «Producto» a cada tarjeta sería ruido. */}
        {servicio && (
          <div className="pointer-events-none absolute top-2 left-2">
            <Badge tono="celeste" tamanio="sm" className="bg-superficie/95">
              Servicio
            </Badge>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-semibold text-slate-900">{producto.nombre}</h3>

        {muestraPrecio && (
          <p className="mt-1 text-lg font-bold text-slate-900">
            {formatearMoneda(producto.precio)}
          </p>
        )}

        {producto.descripcion && (
          <p className="lineas-3 mt-1 text-sm text-slate-600">
            {producto.descripcion}
          </p>
        )}

        {/* Quedan pocas: sólo se avisa cuando el feriante lleva la cuenta y el
            número es chico. Con stock en null no hay nada que avisar, y con
            stock alto el cartel es presión de venta y no información. */}
        {quedan && producto.stock !== null && producto.stock <= 5 && (
          <p className="mt-1 text-xs font-medium text-amber-700">
            Quedan {producto.stock}
          </p>
        )}

        {/* `mt-auto` ancla el pie: con precios o sin ellos, es lo que mantiene
            alineadas las tarjetas de la grilla. */}
        <div className="mt-auto pt-4">
          <PedirOConsultar
            producto={producto}
            stand={stand}
            whatsapp={whatsapp}
            marketplace={marketplace}
            texto={
              servicio
                ? "Consultar por este servicio"
                : "Consultar por este producto"
            }
            className="w-full"
          />
        </div>
      </div>
    </article>
  );
}

/**
 * Un plato de la carta de un gastronómico: en fila, como en un menú, con la
 * foto chica a la izquierda —se abre en grande con un toque— y el precio a la
 * derecha si el emprendedor eligió mostrarlo (`marketplace.precios` ya llega
 * resuelto para esta carta).
 *
 * Es la misma información que la tarjeta y los mismos botones: cambia la
 * forma, porque una carta se lee de arriba hacia abajo buscando qué comer y
 * cuánto sale, y en tarjetas de a tres eso es scrollear fotos.
 */
export function FilaDeCarta({
  producto,
  stand,
  whatsapp,
  marketplace,
}: PropsTarjetaProducto) {
  const quedan = hayUnidades(producto);
  const muestraPrecio = marketplace.precios && producto.precio !== null;

  return (
    <article className={cn("flex gap-4 py-4", !quedan && "opacity-70")}>
      <CarruselDeFotos
        imagenes={producto.imagenes}
        alt={producto.nombre}
        icono={IconoCubiertos}
        sizes="112px"
        ajuste="contain"
        compacto
        className="aspect-square w-24 shrink-0 rounded-xl ring-1 ring-slate-200 sm:w-28"
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <h4 className="font-semibold text-slate-900">{producto.nombre}</h4>
          {muestraPrecio && (
            <p className="shrink-0 font-bold text-slate-900 tabular-nums">
              {formatearMoneda(producto.precio)}
            </p>
          )}
        </div>

        {producto.descripcion && (
          <p className="lineas-3 mt-1 text-sm text-slate-600">
            {producto.descripcion}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
          {quedan ? (
            <PedirOConsultar
              producto={producto}
              stand={stand}
              whatsapp={whatsapp}
              marketplace={marketplace}
              texto="Consultar"
            />
          ) : (
            <Badge tono="neutro" tamanio="sm">
              Agotado
            </Badge>
          )}
          {quedan && producto.stock !== null && producto.stock <= 5 && (
            <span className="text-xs font-medium text-amber-700">
              Quedan {producto.stock}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * El botón de abajo: «Agregar al pedido» si hay pedidos y se puede, si no el
 * de consultar por WhatsApp. Con el producto agotado, ninguno.
 */
function PedirOConsultar({
  producto,
  stand,
  whatsapp,
  marketplace,
  texto,
  className,
}: PropsTarjetaProducto & { texto: string; className?: string }) {
  if (marketplace.pedidos && sePuedePedir(producto)) {
    return (
      <BotonAgregar
        stand={stand}
        producto={{
          id: producto.id,
          nombre: producto.nombre,
          // `sePuedePedir` ya garantizó que no es null.
          precio: producto.precio ?? 0,
          imagen: producto.imagenes[0] ?? null,
        }}
      />
    );
  }
  if (!hayUnidades(producto)) return null;
  return (
    <EnlaceConsulta
      href={linkWhatsapp(
        whatsapp,
        mensajeConsultaProducto(stand.emprendimiento, producto.nombre),
      )}
      evento={{ producto: producto.id }}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100",
        className,
      )}
    >
      <IconoWhatsapp className="size-4" />
      {texto}
    </EnlaceConsulta>
  );
}
