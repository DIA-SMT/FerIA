"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

/**
 * Si el navegador muestra PDFs adentro de la página. Los celulares no: ahí el
 * PDF se abre aparte. Se mira después de montar, porque en el servidor no hay
 * navegador.
 */
export function useVisorDePdf(): boolean {
  const [conVisor, setConVisor] = useState(false);
  useEffect(() => {
    setConVisor(Boolean(navigator.pdfViewerEnabled));
  }, []);
  return conVisor;
}

/**
 * Un PDF armado en el servidor, mostrado en la página. Lo pide recién cuando
 * se ve: las pestañas de «Compartir» quedan todas montadas, y armar un PDF
 * que nadie mira es trabajo de más.
 */
export function VistaPreviaPdf({
  src,
  titulo,
  className,
}: {
  src: string;
  titulo: string;
  /** El tamaño: tiene que llevar la proporción de la hoja. */
  className: string;
}) {
  const marco = useRef<HTMLDivElement>(null);
  const [visto, setVisto] = useState(false);

  useEffect(() => {
    const elemento = marco.current;
    if (!elemento || visto) return;
    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) {
        setVisto(true);
        observador.disconnect();
      }
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, [visto]);

  return (
    <div
      ref={marco}
      className={cn(
        "overflow-hidden rounded-xl bg-slate-100 shadow-sm ring-1 ring-slate-200",
        className,
      )}
    >
      {visto && (
        <iframe
          key={src}
          src={`${src}#toolbar=0&navpanes=0&view=Fit`}
          title={titulo}
          className="size-full"
        />
      )}
    </div>
  );
}
