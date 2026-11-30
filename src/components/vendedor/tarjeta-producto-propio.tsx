import type { TipoDeOferta } from "@prisma/client";
import Link from "next/link";

import { alternarDisponibilidad, eliminarProducto } from "@/actions/productos";
import { Badge } from "@/components/ui/badge";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { CarruselDeFotos } from "@/components/ui/carrusel-de-fotos";
import {
  IconoCubiertos,
  IconoEtiqueta,
  IconoLapiz,
  IconoMas,
} from "@/components/ui/iconos";
import { Tarjeta } from "@/components/ui/tarjeta";
import { EstadoDeRevision } from "@/components/vendedor/estado-de-revision";
import { cn } from "@/lib/cn";
import { formatearMoneda } from "@/lib/format";
import type { EstadoDeRevision as Estado } from "@/lib/revision";

/** Lo que necesita la tarjeta del dueño; sale tal cual de `prisma.producto`. */
export interface ProductoPropio {
  id: string;
  tipo: TipoDeOferta;
  nombre: string;
  descripcion: string | null;
  imagenes: string[];
  disponible: boolean;
  destacado: boolean;
}

interface PropsDelDueno {
  producto: ProductoPropio;
  /** Si tiene un cambio esperando la revisión de la administración. */
  revision?: Estado | null;
  /** Si ese cambio es el alta: todavía no lo ve ningún vecino. */
  nuevo?: boolean;
  /**
   * Si es un borrador, cuándo se borra si no lo toca («el jueves 3 de
   * diciembre»). Un borrador no se marca sin stock: se completa o se borra.
   */
  seBorra?: string | null;
}

/**
 * Un producto del catálogo visto por su dueño, en «Mi stand».
 *
 * La foto y el texto son los de la tarjeta pública —cuadrada, el procesador de
 * fotos devuelve 1:1, así que el feriante ve exactamente lo que ve el vecino—,
 * pero abajo, en lugar del botón de consultar, van las acciones del dueño. El
 * de consultar no va a propósito: cada toque cuenta como una consulta en las
 * estadísticas de la vidriera, y las del dueño no son de nadie.
 */
export function TarjetaProductoPropio({
  producto,
  revision = null,
  nuevo = false,
  seBorra = null,
}: PropsDelDueno) {
  const borrador = seBorra !== null;
  // Un servicio no se agota: se pausa. Mismo interruptor, otras palabras.
  const servicio = producto.tipo === "SERVICIO";
  return (
    <Tarjeta className="flex h-full flex-col overflow-hidden">
      <div className="relative">
        <CarruselDeFotos
          imagenes={producto.imagenes}
          alt={producto.nombre}
          icono={IconoEtiqueta}
          sizes="(max-width: 640px) 100vw, 33vw"
          ajuste="contain"
          className="aspect-square w-full"
        />
        <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-1.5">
          {borrador && (
            <Badge tono="neutro" tamanio="sm" className="bg-superficie/95">
              Borrador
            </Badge>
          )}
          {servicio && (
            <Badge tono="celeste" tamanio="sm" className="bg-superficie/95">
              Servicio
            </Badge>
          )}
          {producto.destacado && (
            <Badge tono="amarillo" tamanio="sm" className="bg-superficie/95">
              Destacado
            </Badge>
          )}
          {!producto.disponible && (
            <Badge tono="neutro" tamanio="sm" className="bg-superficie/95">
              {servicio ? "No disponible" : "Sin stock"}
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        {producto.nombre.trim() ? (
          <h3 className="font-semibold text-slate-900">{producto.nombre}</h3>
        ) : (
          <h3 className="font-semibold text-slate-400 italic">Sin nombre</h3>
        )}
        {producto.descripcion && (
          <p className="lineas-2 mt-1 text-sm text-slate-600">
            {producto.descripcion}
          </p>
        )}
        <EstadoDelPropio revision={revision} nuevo={nuevo} seBorra={seBorra} />

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <AccionesDelDueno
            producto={producto}
            borrador={borrador}
            textoSinStock={
              servicio ? "Marcar no disponible" : "Marcar sin stock"
            }
            de="catálogo"
          />
        </div>
      </div>
    </Tarjeta>
  );
}

/**
 * Un plato de la carta visto por su dueño: la fila de la carta pública
 * (`FilaDeCarta`) con sus acciones en lugar de «Consultar», por lo mismo que
 * la tarjeta de arriba.
 */
export function FilaDeCartaPropia({
  producto,
  revision = null,
  nuevo = false,
  seBorra = null,
  precio,
}: PropsDelDueno & {
  /** El precio, sólo si lo muestra en la carta; ya convertido a número. */
  precio: number | null;
}) {
  const borrador = seBorra !== null;
  const agotado = !producto.disponible && !borrador;
  return (
    <article className={cn("flex gap-4 py-4", agotado && "opacity-70")}>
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
          {producto.nombre.trim() ? (
            <h4 className="font-semibold text-slate-900">{producto.nombre}</h4>
          ) : (
            <h4 className="font-semibold text-slate-400 italic">Sin nombre</h4>
          )}
          {precio !== null && (
            <p className="shrink-0 font-bold text-slate-900 tabular-nums">
              {formatearMoneda(precio)}
            </p>
          )}
        </div>
        {(borrador || producto.destacado || agotado) && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {borrador && (
              <Badge tono="neutro" tamanio="sm">
                Borrador
              </Badge>
            )}
            {producto.destacado && (
              <Badge tono="amarillo" tamanio="sm">
                Destacado
              </Badge>
            )}
            {agotado && (
              <Badge tono="neutro" tamanio="sm">
                Agotado
              </Badge>
            )}
          </div>
        )}
        {producto.descripcion && (
          <p className="lineas-2 mt-1 text-sm text-slate-600">
            {producto.descripcion}
          </p>
        )}
        <EstadoDelPropio revision={revision} nuevo={nuevo} seBorra={seBorra} />

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <AccionesDelDueno
            producto={producto}
            borrador={borrador}
            textoSinStock="Marcar agotado"
            de="la carta"
          />
        </div>
      </div>
    </article>
  );
}

/** El cartel de borrador o de revisión, debajo del texto. */
function EstadoDelPropio({
  revision,
  nuevo,
  seBorra,
}: Pick<PropsDelDueno, "revision" | "nuevo" | "seBorra">) {
  if (seBorra) {
    return (
      <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
        Lo ves sólo vos. Completalo y mandalo a revisión; si no lo tocás, se
        borra {seBorra}.
      </p>
    );
  }
  if (!revision) return null;
  return (
    <EstadoDeRevision
      revision={revision}
      que={nuevo ? "Producto nuevo" : undefined}
      sinDescartar={nuevo}
      className="mt-3"
    />
  );
}

/** Editar, marcar sin stock y eliminar: lo mismo en la tarjeta y en la fila. */
function AccionesDelDueno({
  producto,
  borrador,
  textoSinStock,
  de,
}: {
  producto: ProductoPropio;
  borrador: boolean;
  /** «Marcar sin stock», «Marcar no disponible», «Marcar agotado». */
  textoSinStock: string;
  /** Para la confirmación de eliminar. */
  de: "catálogo" | "la carta";
}) {
  return (
    <>
      <Link
        href={`/mi-stand/productos/${producto.id}`}
        className="inline-flex items-center gap-1 text-sm font-medium text-municipal-600 transition-colors hover:text-municipal-700"
      >
        <IconoLapiz className="size-3.5" />
        {borrador ? "Completar" : "Editar"}
      </Link>

      {!borrador && (
        <BotonConfirmar
          accion={alternarDisponibilidad}
          campos={{ productoId: producto.id }}
          variante="fantasma"
          className="text-slate-600"
        >
          {producto.disponible ? textoSinStock : "Marcar disponible"}
        </BotonConfirmar>
      )}

      <BotonConfirmar
        accion={eliminarProducto}
        campos={{ productoId: producto.id }}
        confirmacion={
          borrador
            ? `¿Borrar ${producto.nombre.trim() ? `«${producto.nombre.trim()}»` : "este borrador"}? Se borra con sus fotos.`
            : `¿Eliminar "${producto.nombre}" ${de === "catálogo" ? "del catálogo" : "de la carta"}? Esta acción no se puede deshacer.`
        }
        variante="fantasma"
        className="ml-auto text-red-600 hover:bg-red-50"
      >
        Eliminar
      </BotonConfirmar>
    </>
  );
}

/**
 * La primera tarjeta del catálogo del dueño: el lugar donde va el próximo
 * producto. Con el catálogo vacío es la única, y alcanza como invitación. En
 * la carta es una fila a lo ancho, como los platos.
 */
export function TarjetaAgregarProducto({ carta = false }: { carta?: boolean }) {
  if (carta) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border-2 border-dashed border-municipal-300 bg-municipal-50/50 p-3 transition-colors hover:border-municipal-500 sm:flex-row sm:items-center">
        <Link
          href="/mi-stand/productos/nuevo"
          className="group flex flex-1 items-center gap-3"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-municipal-500 text-white shadow-sm transition-transform group-hover:scale-105">
            <IconoMas className="size-6" />
          </span>
          <span>
            <span className="block font-semibold text-municipal-800">
              Agregar a la carta
            </span>
            <span className="block text-sm text-slate-600">
              Un plato, una bebida o una promo, con foto.
            </span>
          </span>
        </Link>
        <Link
          href="/mi-stand/productos/borradores"
          className="text-sm font-medium text-municipal-600 hover:text-municipal-700 sm:px-3"
        >
          O subí varias fotos de una vez
        </Link>
      </div>
    );
  }

  // Dos enlaces y no uno con otro adentro: un enlace dentro de otro no es
  // HTML válido. El grande es el alta de a uno; el de abajo, varias fotos.
  return (
    <div className="flex h-full min-h-40 flex-col rounded-xl border-2 border-dashed border-municipal-300 bg-municipal-50/50 text-center transition-colors hover:border-municipal-500 hover:bg-municipal-50 sm:min-h-64">
      <Link
        href="/mi-stand/productos/nuevo"
        className="group flex flex-1 flex-col items-center justify-center gap-3 p-6"
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-municipal-500 text-white shadow-sm transition-transform group-hover:scale-105">
          <IconoMas className="size-7" />
        </span>
        <span className="text-base font-semibold text-municipal-800">
          Agregar producto
        </span>
        <span className="text-sm text-slate-600">
          Con foto y descripción, para que sepan qué ofrecés.
        </span>
      </Link>
      <Link
        href="/mi-stand/productos/borradores"
        className="border-t border-dashed border-municipal-200 px-6 py-3 text-sm font-medium text-municipal-600 hover:text-municipal-700"
      >
        O subí varias fotos de una vez
      </Link>
    </div>
  );
}
