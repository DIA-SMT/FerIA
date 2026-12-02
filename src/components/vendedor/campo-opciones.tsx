"use client";

import { useId, useState } from "react";

import { BORDE_NORMAL, ESTILO_CONTROL } from "@/components/ui/campo";
import { IconoCerrar } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import {
  LARGO_DE_OPCION,
  MAXIMO_OPCIONES,
  sumarOpciones,
} from "@/lib/opciones-producto";

/**
 * Los colores, modelos o talles que el vecino puede elegir (ver
 * `src/lib/opciones-producto.ts`).
 *
 * Se escriben de a una o varias juntas, separadas por coma, que es como el
 * feriante las tiene anotadas: «Rosa, Fucsia, Lila». Enter o «Agregar» las
 * suma, y cada una se saca con su cruz. Viajan al servidor en un campo oculto,
 * un renglón cada una.
 *
 * El estado vive en el formulario y no acá: cambiar la lista no dispara el
 * `onChange` del formulario, y el borrador se tiene que guardar igual.
 */
export function CampoOpciones({
  opciones,
  onCambiar,
  errores,
}: {
  opciones: string[];
  onCambiar: (opciones: string[]) => void;
  errores?: string[];
}) {
  const id = useId();
  const [escrito, setEscrito] = useState("");
  const llena = opciones.length >= MAXIMO_OPCIONES;

  function agregar(): void {
    if (!escrito.trim()) return;
    onCambiar(sumarOpciones(opciones, escrito));
    setEscrito("");
  }

  return (
    <div>
      {/* Con lo que esté a medio escribir: si toca «Enviar» sin «Agregar»,
          no se pierde. */}
      <input
        type="hidden"
        name="opciones"
        value={sumarOpciones(opciones, escrito).join("\n")}
      />
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        Para elegir: colores, modelos o talles (opcional)
      </label>
      <p className="mt-0.5 text-xs text-slate-500">
        Si viene en varios, escribilos separados por coma. El vecino toca el que
        quiere y te llega en el mensaje de WhatsApp.
      </p>

      {opciones.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {opciones.map((opcion) => (
            <li
              key={opcion}
              className="inline-flex items-center gap-1 rounded-full border border-municipal-200 bg-municipal-50 py-0.5 pr-1 pl-2.5 text-sm text-municipal-800"
            >
              {opcion}
              <button
                type="button"
                onClick={() =>
                  onCambiar(opciones.filter((otra) => otra !== opcion))
                }
                aria-label={`Sacar ${opcion}`}
                className="flex size-6 items-center justify-center rounded-full text-municipal-600 transition-colors hover:bg-municipal-100 hover:text-municipal-800"
              >
                <IconoCerrar className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {llena ? (
        <p className="mt-2 text-xs text-slate-500">
          Llegaste a {MAXIMO_OPCIONES}, el máximo por producto.
        </p>
      ) : (
        <div className="mt-2.5 flex gap-2">
          <input
            id={id}
            value={escrito}
            onChange={(evento) => setEscrito(evento.target.value)}
            onKeyDown={(evento) => {
              // Enter suma la opción; sin esto mandaba el formulario.
              if (evento.key === "Enter") {
                evento.preventDefault();
                agregar();
              }
            }}
            // Sin `name`: lo que se manda es la lista, no lo que está a medio
            // escribir.
            placeholder={
              opciones.length === 0 ? "Ej. Rosa, Fucsia, Lila" : "Otra más"
            }
            maxLength={LARGO_DE_OPCION * MAXIMO_OPCIONES}
            autoComplete="off"
            enterKeyHint="done"
            className={cn(ESTILO_CONTROL, BORDE_NORMAL, "min-w-0 flex-1")}
          />
          <button
            type="button"
            onClick={agregar}
            disabled={!escrito.trim()}
            className="shrink-0 rounded-lg border border-municipal-300 bg-superficie px-3 py-2 text-sm font-medium text-municipal-700 transition-colors hover:bg-municipal-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Agregar
          </button>
        </div>
      )}

      {errores?.[0] && (
        <p className="mt-1.5 text-sm text-red-700">{errores[0]}</p>
      )}
    </div>
  );
}
