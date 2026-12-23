import Link from "next/link";

import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DEGRADES_RUBRO } from "@/components/ui/degrades-por-rubro";
import { ICONOS_RUBRO } from "@/components/ui/iconos-por-clave";
import { ImagenPortada } from "@/components/ui/imagen";
import { RUBROS } from "@/lib/labels";
import type { Rubro } from "@prisma/client";

export interface StandResumido {
  slug: string;
  emprendimiento: string;
  rubro: Rubro;
  descripcion: string | null;
  imagenPortada: string | null;
  logo: string | null;
  cantidadProductos: number;
}

/**
 * La dirección de la ficha de un stand, con los filtros del directorio desde
 * el que se llegó (`q`, `rubro`, `feria`): las flechas de la ficha recorren
 * esa misma lista (ver `vecinosEnElDirectorio`). Sin filtros, la dirección
 * de siempre.
 */
export function enlaceAlStand(
  slug: string,
  filtros?: { q?: string; rubro?: string; feria?: string },
): string {
  const parametros = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros ?? {})) {
    if (valor) parametros.set(clave, valor);
  }
  const consulta = parametros.toString();
  return `/stands/${slug}${consulta ? `?${consulta}` : ""}`;
}

export function TarjetaStand({
  stand,
  prioridad = false,
  filtros,
}: {
  stand: StandResumido;
  prioridad?: boolean;
  /** Los del directorio, para que las flechas de la ficha sigan en ellos. */
  filtros?: { q?: string; rubro?: string; feria?: string };
}) {
  return (
    <Link
      href={enlaceAlStand(stand.slug, filtros)}
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-superficie shadow-[var(--shadow-tarjeta)] transition-[translate,box-shadow,border-color] duration-200 ease-aparecer hover:-translate-y-0.5 hover:border-celeste-300 hover:shadow-[var(--shadow-tarjeta-hover)]"
    >
      {/* Sin foto, el color y el ícono de su rubro: con casi mil fichas del
          padrón sin foto, una portada igual para todas hacía la grilla ilegible. */}
      <ImagenPortada
        src={stand.imagenPortada}
        alt={stand.emprendimiento}
        icono={ICONOS_RUBRO[stand.rubro]}
        degrade={DEGRADES_RUBRO[stand.rubro]}
        prioridad={prioridad}
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
        ajuste="ancho"
        className="aspect-[16/9] w-full"
      />

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-3">
          <Avatar
            nombre={stand.emprendimiento}
            imagen={stand.logo}
            tamanio="md"
            // Se superpone al borde de la portada, como en una vidriera. Va
            // `relative z-10` porque la portada es `position: relative` y, por
            // el orden de pintado de CSS, taparía la parte del avatar que queda
            // dentro de ella.
            className="relative z-10 -mt-9 ring-2 ring-superficie"
          />
          <div className="min-w-0 flex-1 pt-0.5">
            <h3 className="truncate font-semibold text-slate-900 transition-colors group-hover:text-municipal-700">
              {stand.emprendimiento}
            </h3>
            <Badge tono="celeste" tamanio="sm" className="mt-1">
              {RUBROS[stand.rubro]}
            </Badge>
          </div>
        </div>

        {stand.descripcion && (
          <p className="lineas-3 mt-3 text-sm text-slate-600">
            {stand.descripcion}
          </p>
        )}

        <p className="mt-auto pt-4 text-xs text-slate-500">
          {stand.cantidadProductos === 0
            ? "Catálogo en preparación"
            : `${stand.cantidadProductos} ${
                stand.cantidadProductos === 1 ? "producto" : "productos"
              } en el catálogo`}
        </p>
      </div>
    </Link>
  );
}
