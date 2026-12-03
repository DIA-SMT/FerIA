"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import {
  estilosBoton,
  type TamanioBoton,
  type VarianteBoton,
} from "@/components/ui/boton";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";

interface PropsBotonConfirmar {
  /** Server Action simple (recibe el FormData y no devuelve estado). */
  accion: (datos: FormData) => Promise<void>;
  /** Campos ocultos que necesita la acción. */
  campos: Record<string, string>;
  /**
   * La pregunta antes de seguir, con su explicación: «¿Eliminar "Remera"?
   * Esta acción no se puede deshacer.». Si se omite, no pide confirmación.
   */
  confirmacion?: string;
  variante?: VarianteBoton;
  tamanio?: TamanioBoton;
  className?: string;
  children: ReactNode;
}

/**
 * Botón que dispara una Server Action pidiendo confirmación antes.
 *
 * Se usa para las acciones destructivas (eliminar una feria, liberar un
 * stand). La pregunta sale en la ventana del sitio (`DialogoConfirmar`) y no
 * en el `window.confirm` del navegador, que parecía de otra página.
 *
 * Sin JavaScript el formulario se envía igual: la confirmación es una red de
 * seguridad, no la única barrera — la acción vuelve a verificar el rol.
 */
export function BotonConfirmar({
  accion,
  campos,
  confirmacion,
  variante = "peligro",
  tamanio = "sm",
  className,
  children,
}: PropsBotonConfirmar) {
  const formulario = useRef<HTMLFormElement>(null);
  const [preguntando, setPreguntando] = useState(false);
  // El «Sí» vuelve a enviar el formulario; esto deja pasar ese envío.
  const confirmado = useRef(false);

  function alEnviar(evento: FormEvent<HTMLFormElement>): void {
    if (!confirmacion || confirmado.current) {
      confirmado.current = false;
      return;
    }
    evento.preventDefault();
    setPreguntando(true);
  }

  function alAceptar(): void {
    setPreguntando(false);
    confirmado.current = true;
    formulario.current?.requestSubmit();
  }

  return (
    <form ref={formulario} action={accion} onSubmit={alEnviar}>
      {Object.entries(campos).map(([nombre, valor]) => (
        <input key={nombre} type="hidden" name={nombre} value={valor} />
      ))}
      <button
        type="submit"
        className={cn(estilosBoton(variante, tamanio), className)}
      >
        {children}
      </button>
      {confirmacion && (
        <DialogoConfirmar
          abierto={preguntando}
          texto={confirmacion}
          onSi={alAceptar}
          onNo={() => setPreguntando(false)}
        />
      )}
    </form>
  );
}
