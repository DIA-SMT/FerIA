import type { TipoDeOferta } from "@prisma/client";

import { ConsultaDelProducto } from "@/components/public/consulta-del-producto";
import { EnlaceAFicha } from "@/components/public/ficha-de-producto";
import { Badge } from "@/components/ui/badge";
import { CarruselDeFotos } from "@/components/ui/carrusel-de-fotos";
import { IconoCubiertos, IconoEtiqueta } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { formatearMoneda } from "@/lib/format";
import { hayUnidades } from "@/lib/pedidos";
import type { VarianteDelProducto } from "@/lib/variantes-del-producto";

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
  /** Lo que se puede elegir (ver `src/lib/variantes-del-producto.ts`). */
  variantes?: VarianteDelProducto[];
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

/**
 * Un producto del catálogo, como lo ve el vecino.
 *
 * En el celular van de a dos (pedido del 3/12/2026): de a uno, cada producto
 * ocupaba la pantalla entera y para ver un catálogo de veinte había que
 * scrollear veinte pantallas. De a dos la tarjeta lleva lo que sirve para
 * elegir —la foto, el nombre y el precio— y el botón de consultar, más
 * corto. La descripción y lo que se puede elegir están en la ficha, que se
 * abre tocando la foto o el nombre. Desde la tablet, la tarjeta completa.
 */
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
    <article
      data-producto={producto.id}
      // `relative`: la bolsa de «Tu lista» va en la esquina de la foto (ver
      // `BotonAgregarALista`).
      className="@container relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-superficie shadow-sm transition-[box-shadow,border-color] duration-200 hover:border-slate-300 hover:shadow-[var(--shadow-tarjeta-hover)]"
    >
      <div className="relative">
        <CarruselDeFotos
          imagenes={producto.imagenes}
          alt={producto.nombre}
          icono={IconoEtiqueta}
          sizes="(max-width: 1024px) 50vw, 300px"
          ajuste="contain"
          ficha={producto.id}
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

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="text-sm font-semibold text-slate-900 max-sm:line-clamp-2 sm:text-base">
          <EnlaceAFicha id={producto.id}>{producto.nombre}</EnlaceAFicha>
        </h3>

        {muestraPrecio && (
          <p className="mt-1 text-base font-bold text-slate-900 sm:text-lg">
            {formatearMoneda(producto.precio)}
          </p>
        )}

        {producto.descripcion && (
          <div className="hidden sm:block">
            <p className="lineas-3 mt-1 text-sm text-slate-600">
              {producto.descripcion}
            </p>
          </div>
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
          compacta
          className="mt-auto pt-3 sm:pt-4"
        />
      </div>
    </article>
  );
}

/**
 * Un plato de la carta de un gastronómico: en fila, como en un menú, con la
 * foto chica a la izquierda —un toque abre su ficha— y el precio a la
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
    <article
      data-producto={producto.id}
      className={cn("flex gap-4 py-4", !quedan && "opacity-70")}
    >
      <CarruselDeFotos
        imagenes={producto.imagenes}
        alt={producto.nombre}
        icono={IconoCubiertos}
        sizes="112px"
        ajuste="contain"
        compacto
        ficha={producto.id}
        className="aspect-square w-24 shrink-0 rounded-xl ring-1 ring-slate-200 sm:w-28"
      />

      {/* `@container`: la bolsa de «Tu lista» se queda sin texto si no entra
          al lado de «Consultar» (ver `BotonAgregarALista`). */}
      <div className="@container flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <h4 className="font-semibold text-slate-900">
            <EnlaceAFicha id={producto.id}>{producto.nombre}</EnlaceAFicha>
          </h4>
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
            <ConsultaDelProducto
              producto={producto}
              stand={stand}
              whatsapp={whatsapp}
              pedidos={marketplace.pedidos}
              precios={marketplace.precios}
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
