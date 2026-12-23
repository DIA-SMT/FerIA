import Link from "next/link";

import { enlaceAlStand } from "@/components/public/tarjeta-stand";
import {
  IconoChevronDerecha,
  IconoChevronIzquierda,
} from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import type { StandVecino } from "@/lib/consultas";

/**
 * Las flechas a los costados de la ficha de un stand, para pasar al
 * emprendedor anterior o al siguiente sin volver al catálogo (pedido del
 * 23/12/2026). Siguen el orden del catálogo de ese día y, si se llegó desde un
 * filtro o desde una feria, recorren esa lista (`vecinosEnElDirectorio`).
 *
 * Van fijas a media altura: así no las tapa la burbuja de Migue, que está
 * abajo a la derecha, y están a mano en cualquier parte del stand. En la
 * compu, al pasar el mouse, dicen adónde llevan.
 */
export function FlechasEntreStands({
  anterior,
  siguiente,
  filtros,
}: {
  anterior: StandVecino;
  siguiente: StandVecino;
  filtros?: { q?: string; rubro?: string; feria?: string };
}) {
  return (
    <nav aria-label="Otros emprendedores">
      <Flecha
        hacia="anterior"
        stand={anterior}
        href={enlaceAlStand(anterior.slug, filtros)}
      />
      <Flecha
        hacia="siguiente"
        stand={siguiente}
        href={enlaceAlStand(siguiente.slug, filtros)}
      />
    </nav>
  );
}

function Flecha({
  hacia,
  stand,
  href,
}: {
  hacia: "anterior" | "siguiente";
  stand: StandVecino;
  href: string;
}) {
  const anterior = hacia === "anterior";
  const Icono = anterior ? IconoChevronIzquierda : IconoChevronDerecha;

  return (
    <Link
      href={href}
      aria-label={`${anterior ? "Emprendedor anterior" : "Emprendedor siguiente"}: ${stand.emprendimiento}`}
      className={cn(
        "group fixed top-1/2 z-20 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-superficie/90 text-slate-700 shadow-lg backdrop-blur transition-[scale,color,background-color] duration-200 hover:scale-105 hover:bg-superficie hover:text-municipal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600 active:scale-95 sm:size-12",
        anterior ? "left-2 sm:left-4" : "right-2 sm:right-4",
      )}
    >
      <Icono className="size-6" />
      {/* El nombre, sólo con mouse: en el celular no hay «pasar por encima»
          y el cartel taparía el stand. */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 hidden max-w-60 -translate-y-1/2 truncate rounded-full bg-neutral-900 px-3 py-1.5 text-sm font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 lg:block",
          anterior ? "left-full ml-2" : "right-full mr-2",
        )}
      >
        {stand.emprendimiento}
      </span>
    </Link>
  );
}
