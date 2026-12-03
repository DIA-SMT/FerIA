"use client";

import { useEffect, useId, useRef } from "react";

import { estilosBoton } from "@/components/ui/boton";
import { IconoAlerta, IconoInfo } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { partesDeConfirmacion } from "@/lib/confirmacion";

/**
 * La ventana del sitio que pregunta «¿Seguro?» antes de una acción, en el
 * medio de la pantalla, en lugar del `window.confirm` del navegador (pedido
 * del 3/12/2026: ese cartel parecía de otra página).
 *
 * Es el mismo `<dialog>` nativo con `showModal()` que `Dialogo`: Esc y el
 * telón cuentan como «No», el foco entra al abrirse y vuelve al botón que lo
 * abrió, y el fondo queda inerte. El foco arranca en «No», que es lo que no
 * hace nada si alguien aprieta Enter sin leer.
 *
 * El texto es la misma frase que iba al `window.confirm`; ver
 * `partesDeConfirmacion` para cómo se parte.
 */
export function DialogoConfirmar({
  abierto,
  texto,
  onSi,
  onNo,
}: {
  abierto: boolean;
  texto: string;
  onSi: () => void;
  onNo: () => void;
}) {
  const referencia = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const idDetalle = useId();
  const { pregunta, detalle, textoSi, peligro } = partesDeConfirmacion(texto);

  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) dialogo.showModal();
    if (!abierto && dialogo.open) dialogo.close();
  }, [abierto]);

  // Esc lo cierra sin pasar por React (ver `Dialogo`): se escucha el evento
  // nativo para que el estado de afuera no quede diciendo «abierto».
  const alCerrar = useRef(onNo);
  useEffect(() => {
    alCerrar.current = onNo;
  });
  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    const avisar = () => alCerrar.current();
    dialogo.addEventListener("close", avisar);
    return () => dialogo.removeEventListener("close", avisar);
  }, []);

  const Icono = peligro ? IconoAlerta : IconoInfo;

  return (
    <dialog
      ref={referencia}
      role="alertdialog"
      aria-labelledby={idTitulo}
      aria-describedby={detalle ? idDetalle : undefined}
      onClick={(evento) => {
        // Que el click no siga hasta lo que rodea al botón que la abrió.
        evento.stopPropagation();
        if (evento.target === referencia.current) onNo();
      }}
      className="dialogo-modal m-auto w-[min(100%-2rem,28rem)] rounded-2xl border border-slate-200 bg-superficie p-0 shadow-xl backdrop:bg-black/50"
    >
      <div className="flex gap-4 px-5 pt-6 pb-5 sm:px-6">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            peligro
              ? "bg-red-50 text-red-600"
              : "bg-municipal-50 text-municipal-600",
          )}
          aria-hidden="true"
        >
          <Icono className="size-5" />
        </span>
        <div className="min-w-0 pt-1.5">
          <h2
            id={idTitulo}
            className="text-base font-bold tracking-tight text-pretty text-slate-900"
          >
            {pregunta}
          </h2>
          {detalle && (
            <p
              id={idDetalle}
              className="mt-1.5 text-sm text-pretty text-slate-600"
            >
              {detalle}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 rounded-b-2xl border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
        <button
          type="button"
          autoFocus
          onClick={onNo}
          className={estilosBoton("contorno", "md")}
        >
          No
        </button>
        <button
          type="button"
          onClick={onSi}
          className={estilosBoton(peligro ? "peligro" : "primario", "md")}
        >
          {textoSi}
        </button>
      </div>
    </dialog>
  );
}
