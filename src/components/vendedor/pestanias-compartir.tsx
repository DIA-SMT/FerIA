"use client";

import { useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";

type Pestania = "catalogo" | "qr" | "publicidad" | "carta";

/**
 * «Compartir» tiene hasta cuatro herramientas: la imagen del catálogo, armada
 * con sus fotos tal cual; el QR del stand para el puesto; la publicitaria, que
 * arma la IA, y la carta para imprimir de los gastronómicos. Se elige arriba;
 * todas quedan montadas para no perder lo que se eligió al pasar de una a
 * otra.
 */
export function PestaniasCompartir({
  catalogo,
  qr,
  publicidad,
  carta = null,
}: {
  catalogo: ReactNode;
  qr: ReactNode;
  /** `null` sin IA configurada: ahí no hay pestaña. */
  publicidad: ReactNode | null;
  /** `null` si no es gastronómico. */
  carta?: ReactNode | null;
}) {
  const [activa, setActiva] = useState<Pestania>("catalogo");

  const pestanias = [
    { clave: "catalogo" as const, texto: "Catálogo", contenido: catalogo },
    { clave: "qr" as const, texto: "Mi QR", contenido: qr },
    {
      clave: "publicidad" as const,
      texto: "Publicidad con IA ✨",
      contenido: publicidad,
    },
    { clave: "carta" as const, texto: "Carta para imprimir", contenido: carta },
  ].filter((pestania) => pestania.contenido);

  if (pestanias.length === 1) return <>{catalogo}</>;

  return (
    <div>
      <div
        role="tablist"
        aria-label="Qué armar"
        data-recorrido="compartir-herramientas"
        // En el celular, todas del mismo ancho y a lo ancho: con tres no
        // entraban en una fila y la última quedaba escondida. Con cuatro, en
        // dos filas de a dos.
        style={{
          gridTemplateColumns: `repeat(${pestanias.length === 4 ? 2 : pestanias.length}, minmax(0, 1fr))`,
        }}
        className="mb-6 grid rounded-xl bg-slate-100 p-1 ring-1 ring-slate-200 sm:inline-flex"
      >
        {pestanias.map((pestania) => (
          <button
            key={pestania.clave}
            type="button"
            role="tab"
            aria-selected={activa === pestania.clave}
            onClick={() => setActiva(pestania.clave)}
            className={cn(
              "rounded-lg px-2 py-2 text-xs leading-tight font-semibold transition-colors sm:px-4 sm:text-sm",
              activa === pestania.clave
                ? "bg-superficie text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            {pestania.texto}
          </button>
        ))}
      </div>
      {pestanias.map((pestania) => (
        <div key={pestania.clave} hidden={activa !== pestania.clave}>
          {pestania.contenido}
        </div>
      ))}
    </div>
  );
}
