"use client";

import {
  startTransition,
  useActionState,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import {
  estilosBoton,
  type TamanioBoton,
  type VarianteBoton,
} from "@/components/ui/boton";
import { cn } from "@/lib/cn";
import { ESTADO_INICIAL, type EstadoFormulario } from "@/lib/form";

/*
  Piezas compartidas por los formularios de «Mis libros».
*/

type Accion = (
  estado: EstadoFormulario,
  datos: FormData,
) => Promise<EstadoFormulario>;

/**
 * Envía un formulario a su Server Action sin que React lo vacíe.
 *
 * Con `<form action={…}>`, React 19 vacía los campos al terminar **aunque la
 * acción haya devuelto un error**: el emprendedor tocaba «Registrar venta»,
 * le faltaba el precio, y además de marcarle el error le borraba lo que ya
 * había cargado. Acá el envío va por `onSubmit`, y los campos se vacían sólo
 * cuando salió bien: `vuelta` cambia y quien la usa como `key` los rearma.
 */
export function useEnvio(accion: Accion) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_INICIAL);

  // Cada respuesta es un objeto nuevo, aunque diga lo mismo. Se compara con la
  // última vista durante el render, que es la forma de React de ajustar un
  // estado cuando cambia otro, sin un efecto que pinte dos veces.
  const [vista, setVista] = useState(estado);
  const [vuelta, setVuelta] = useState(0);
  if (estado !== vista) {
    setVista(estado);
    if (estado.ok) setVuelta((anterior) => anterior + 1);
  }

  function alEnviar(evento: FormEvent<HTMLFormElement>): void {
    evento.preventDefault();
    // Las acciones se encolan: un segundo envío mientras va el primero
    // registraría la venta dos veces. El botón ya está apagado; esto cubre
    // lo que no pasa por él.
    if (enviando) return;
    const datos = new FormData(evento.currentTarget);
    startTransition(() => enviar(datos));
  }

  return { estado, enviando, alEnviar, vuelta };
}

/**
 * El botón de enviar de estos formularios. No usa `BotonEnvio` porque ése lee
 * `useFormStatus`, que sólo se entera de los envíos por `action`.
 */
export function BotonGuardar({
  enviando,
  textoEnviando = "Guardando…",
  variante = "primario",
  tamanio = "md",
  ancho = false,
  className,
  children,
}: {
  enviando: boolean;
  textoEnviando?: string;
  variante?: VarianteBoton;
  tamanio?: TamanioBoton;
  ancho?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={enviando}
      aria-busy={enviando}
      className={cn(estilosBoton(variante, tamanio, ancho), className)}
    >
      {enviando && (
        <svg
          className="size-4 animate-spin"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            className="opacity-90"
            fill="currentColor"
            d="M12 2a10 10 0 0110 10h-3a7 7 0 00-7-7V2z"
          />
        </svg>
      )}
      {enviando ? textoEnviando : children}
    </button>
  );
}

/**
 * Opciones en botones grandes en lugar de un desplegable: en el celular es un
 * toque y no dos, y se ve todo de una. Son radios de verdad, así que el
 * teclado y los lectores de pantalla los manejan como tales.
 */
export function OpcionesEnBotones<T extends string>({
  name,
  leyenda,
  opciones,
  valor,
  alCambiar,
  errores,
  columnas = "grid-cols-2 sm:grid-cols-3",
}: {
  name: string;
  leyenda: ReactNode;
  opciones: ReadonlyArray<{
    valor: T;
    etiqueta: ReactNode;
    detalle?: ReactNode;
  }>;
  valor: T | "";
  alCambiar: (valor: T) => void;
  errores?: string[];
  /** Clases de la grilla, para ajustar cuántas entran por renglón. */
  columnas?: string;
}) {
  const hayError = Boolean(errores && errores.length > 0);

  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-700">{leyenda}</legend>
      <div className={cn("mt-2 grid gap-2", columnas)}>
        {opciones.map((opcion) => (
          <label
            key={opcion.valor}
            className={cn(
              "flex min-h-12 cursor-pointer flex-col justify-center gap-0.5 rounded-lg border px-3 py-2 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-municipal-600",
              valor === opcion.valor
                ? "border-municipal-500 bg-municipal-50 ring-1 ring-municipal-500"
                : hayError
                  ? "border-red-400 bg-superficie"
                  : "border-slate-300 bg-superficie hover:border-slate-400",
            )}
          >
            <input
              type="radio"
              name={name}
              value={opcion.valor}
              checked={valor === opcion.valor}
              onChange={() => alCambiar(opcion.valor)}
              className="sr-only"
            />
            {/* `break-words`: un nombre de una sola palabra larga no puede
                salirse del botón en una grilla de dos en el celular. */}
            <span className="text-sm font-semibold break-words text-slate-900">
              {opcion.etiqueta}
            </span>
            {opcion.detalle && (
              <span className="text-xs text-slate-500">{opcion.detalle}</span>
            )}
          </label>
        ))}
      </div>
      {hayError && (
        <p className="mt-1.5 text-xs font-medium text-red-600">
          {errores?.join(" ")}
        </p>
      )}
    </fieldset>
  );
}
