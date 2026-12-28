"use client";

import { useState, type ReactNode } from "react";

import { IconoAmpliar } from "@/components/ui/iconos";
import { VisorDeFotos } from "@/components/ui/visor-de-fotos";
import { cn } from "@/lib/cn";

/**
 * Una miniatura de la revisión de cambios que, al tocarla, abre la foto en
 * grande (pedido del 28/12/2026): en la tarjeta la foto va recortada y chica,
 * y para decidir si se aprueba hay que verla entera, con el texto que tenga
 * encima. Usa el mismo visor que las fotos del stand (`VisorDeFotos`), así que
 * con varias fotos se pasa de una a otra.
 */
export function FotoAmpliable({
  rutas,
  indice = 0,
  alt,
  className,
  children,
}: {
  /** Todas las fotos del grupo, rutas en Storage. */
  rutas: string[];
  /** Cuál de ellas es esta miniatura. */
  indice?: number;
  alt: string;
  className?: string;
  /** La miniatura. */
  children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label={`Ver en grande: ${alt}`}
        className={cn(
          "group relative block cursor-zoom-in overflow-hidden rounded-lg ring-1 ring-slate-200 transition-shadow hover:ring-2 hover:ring-municipal-400 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none",
          className,
        )}
      >
        {children}
        <span
          aria-hidden="true"
          className="absolute right-1.5 bottom-1.5 flex size-7 items-center justify-center rounded-full bg-black/55 text-white opacity-80 backdrop-blur-sm transition-opacity group-hover:opacity-100"
        >
          <IconoAmpliar className="size-4" />
        </span>
      </button>
      <VisorDeFotos
        imagenes={rutas}
        alt={alt}
        abierto={abierto}
        inicial={indice}
        onCerrar={() => setAbierto(false)}
      />
    </>
  );
}
