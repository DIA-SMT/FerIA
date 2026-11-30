"use client";

import type { EstiloDeImagen } from "@prisma/client";
import { useState, useTransition } from "react";

import { elegirEstiloDeImagen } from "@/actions/estilo-de-imagen";
import { IconoTildeCirculo } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import {
  ESTILOS_DE_IMAGEN,
  ORDEN_DE_LOS_ESTILOS,
} from "@/lib/estilos-de-imagen";

/**
 * El estilo de las imágenes con IA del emprendedor: nombre, una línea que lo
 * describe y una muestra de sus colores.
 *
 * Es controlado: quien lo monta guarda el valor, porque lo necesita para
 * mandarlo con el pedido de la imagen. Al tocar uno cambia en el momento y se
 * guarda atrás; si no se puede guardar, vuelve al que estaba y lo dice.
 */
export function SelectorDeEstilo({
  valor,
  onCambiar,
}: {
  valor: EstiloDeImagen;
  onCambiar: (estilo: EstiloDeImagen) => void;
}) {
  const [guardando, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(
    null,
  );

  function elegir(estilo: EstiloDeImagen) {
    if (estilo === valor) return;
    const anterior = valor;
    onCambiar(estilo);
    setAviso(null);
    iniciar(async () => {
      const estado = await elegirEstiloDeImagen(estilo);
      if (!estado.ok) onCambiar(anterior);
      setAviso({
        ok: Boolean(estado.ok),
        texto:
          estado.mensaje ??
          (estado.ok ? "Guardado." : "No se pudo guardar. Probá de nuevo."),
      });
    });
  }

  return (
    <div>
      <div
        role="radiogroup"
        aria-label="Estilo de tus imágenes con IA"
        className="grid gap-2 sm:grid-cols-2"
      >
        {ORDEN_DE_LOS_ESTILOS.map((estilo) => {
          const datos = ESTILOS_DE_IMAGEN[estilo];
          const elegido = estilo === valor;
          return (
            <button
              key={estilo}
              type="button"
              role="radio"
              aria-checked={elegido}
              onClick={() => elegir(estilo)}
              className={cn(
                "flex items-start gap-3 rounded-lg px-3 py-2.5 text-left ring-1 transition-colors",
                elegido
                  ? "bg-municipal-50 ring-municipal-500"
                  : "ring-slate-200 hover:bg-slate-50",
              )}
            >
              {/* La muestra: dos colores del clima de ese estilo. */}
              <span
                aria-hidden="true"
                className="mt-0.5 size-8 shrink-0 rounded-md ring-1 ring-slate-900/10"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${datos.muestra[0]} 0%, ${datos.muestra[0]} 50%, ${datos.muestra[1]} 50%, ${datos.muestra[1]} 100%)`,
                }}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  {datos.nombre}
                  {elegido && (
                    <IconoTildeCirculo className="size-4 shrink-0 text-municipal-600" />
                  )}
                </span>
                <span className="block text-xs text-slate-500">
                  {datos.descripcion}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p
        role="status"
        className={cn(
          "mt-2 min-h-4 text-xs",
          aviso && !aviso.ok ? "text-red-700" : "text-slate-500",
        )}
      >
        {guardando ? "Guardando…" : (aviso?.texto ?? "")}
      </p>
    </div>
  );
}
