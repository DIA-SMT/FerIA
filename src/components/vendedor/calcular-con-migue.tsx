"use client";

import Image from "next/image";

import {
  useAsistente,
  type TurnoDeMigue,
} from "@/components/public/estado-asistente";
import { estilosBoton } from "@/components/ui/boton";

/**
 * La primera pregunta del cálculo de precios con Migue.
 *
 * La arma la pantalla y no el modelo: es siempre la misma, así que aparece al
 * instante y no se paga. Las que siguen sí las hace Migue, con la guía de
 * `ia-asistente-feriante.ts`. Los botones son sus productos sin ficha; si el
 * que quiere calcular no está, lo escribe.
 */
export function primeraPregunta(productos: string[]): TurnoDeMigue {
  if (productos.length === 0) {
    return {
      texto:
        "Vamos a calcular a cuánto te conviene vender uno de tus productos. ¿Cuál es? Por ejemplo: «alfajores de maicena».",
    };
  }
  return {
    texto:
      "Vamos a calcular a cuánto te conviene vender uno de tus productos. ¿Cuál es? Si no está acá abajo, escribí su nombre.",
    opciones: productos,
  };
}

/**
 * El atajo de «Precios y costos»: abre a Migue con la primera pregunta.
 *
 * Hasta el 2/12/2026 tenía abajo «Prefiero completarlo yo», que llevaba al
 * formulario de la ficha. Lo sacó Lucas: quien quiere hacer la cuenta solo ya
 * tiene la calculadora rápida de arriba, y eran tres caminos para lo mismo. Con
 * Migue, las fichas nuevas se arman conversando; las guardadas se siguen
 * editando con el formulario.
 */
export function CalcularConMigue({ productos }: { productos: string[] }) {
  const asistente = useAsistente();
  if (!asistente) return null;

  return (
    <section
      data-recorrido="costos-migue"
      className="mb-6 flex flex-col gap-4 rounded-xl border border-municipal-100 bg-municipal-50 p-5 sm:flex-row sm:items-center"
    >
      <span className="paleta-original size-16 shrink-0 overflow-hidden rounded-full bg-municipal-500">
        <Image
          src="/migue-cara.webp"
          alt=""
          width={320}
          height={320}
          className="size-full object-cover"
        />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold text-slate-900">
          Migue te ayuda a calcular el precio de tus productos
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Te hace unas preguntas simples, de a una, y al final te dice el precio
          recomendado.
        </p>
      </div>
      <button
        type="button"
        onClick={() => asistente.presentar(primeraPregunta(productos))}
        // Sin `self-start`, en el teléfono la columna lo estira a todo el ancho.
        className={`${estilosBoton("primario")} self-start sm:self-center`}
      >
        Calcular un precio con Migue
      </button>
    </section>
  );
}
