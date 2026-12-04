"use client";

import {
  useLista,
  useUnidadesDeLaLista,
} from "@/components/lista/estado-lista";
import { IconoBolsa } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";

/**
 * La bolsa de «Tu lista»: en el encabezado y, como la ficha del producto
 * tapa el encabezado, también arriba en la ficha. Abre el panel de la lista.
 *
 * Aparece con el primer producto y se va cuando la lista se vacía: en un
 * sitio al que la mayoría entra a mirar fechas de ferias, una bolsa vacía
 * siempre a la vista sería ruido.
 *
 * Es adonde vuela la foto al agregar (`data-destino-lista`, ver `vuelo.ts`),
 * y el número suma recién cuando llega.
 */
export function IndicadorLista({ className }: { className?: string }) {
  const lista = useLista();
  const total = useUnidadesDeLaLista();
  if (!lista || total === 0) return null;

  const aLaVista = Math.max(total - lista.enVuelo, 0);

  return (
    <button
      type="button"
      data-destino-lista
      onClick={lista.abrirPanel}
      aria-haspopup="dialog"
      aria-label={`Tu lista: ${total} ${total === 1 ? "producto" : "productos"}`}
      className={cn(
        "animar-entra relative inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-municipal-700 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none",
        className,
      )}
    >
      <IconoBolsa className="size-6" />
      {aLaVista > 0 && (
        // La `key` lo vuelve a montar con cada número: así salta cada vez.
        <span
          key={aLaVista}
          aria-hidden="true"
          className="animar-salto absolute -top-0.5 -right-0.5 inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-municipal-500 px-1 text-[0.6875rem] leading-none font-semibold text-white tabular-nums ring-2 ring-superficie"
        >
          {aLaVista > 99 ? "99+" : aLaVista}
        </span>
      )}
    </button>
  );
}
