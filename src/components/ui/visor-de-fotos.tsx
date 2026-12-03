"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import {
  IconoCerrar,
  IconoChevronDerecha,
  IconoChevronIzquierda,
} from "@/components/ui/iconos";
import { urlPublica } from "@/lib/media";
import { cn } from "@/lib/cn";
import { usePresencia } from "@/lib/use-presencia";

/**
 * Las fotos de un producto en grande, a pantalla completa.
 *
 * En la tarjeta la foto mide lo que mide la grilla: en una computadora, un
 * cuadrado de 250 px donde no se ve la trama de un tejido ni la terminación de
 * una pieza. Acá se ve entera, del tamaño de la pantalla, para el dueño y para
 * el vecino.
 *
 * Es un `<dialog>` nativo con `showModal()`, como `Dialogo`: Esc lo cierra, el
 * foco entra y vuelve a la foto que lo abrió, y lo de atrás queda inerte. Va
 * en la capa superior del navegador, así que el `overflow-hidden` de la
 * tarjeta no lo recorta. Se pasa con las flechas de la pantalla, con las del
 * teclado o deslizando el dedo; tocar afuera de la foto lo cierra.
 */
/** Lo que dura el cierre de `.dialogo-fundido` (ver globals.css). */
const DURACION_CIERRE_MS = 150;

export function VisorDeFotos({
  imagenes,
  alt,
  abierto,
  inicial,
  onCerrar,
}: {
  /** Rutas en Storage, tal como están guardadas. */
  imagenes: string[];
  /** El nombre del producto: va al pie y en el texto alternativo. */
  alt: string;
  abierto: boolean;
  /** En qué foto abre: la que se estaba mirando en la tarjeta. */
  inicial: number;
  onCerrar: () => void;
}) {
  const referencia = useRef<HTMLDialogElement>(null);
  const [indice, setIndice] = useState(inicial);
  const inicioDelToque = useRef<{ x: number; y: number } | null>(null);
  // Un deslizamiento también termina en un click sobre el fondo, y el fondo
  // cierra: sin esto, pasar de foto con el dedo cerraba el visor.
  const recienDeslizo = useRef(false);
  const varias = imagenes.length > 1;
  // La foto sigue ahí mientras el visor se funde al cerrarse (ver
  // `.dialogo-fundido`), en vez de dejar un fondo negro vacío.
  const { montado } = usePresencia(abierto, DURACION_CIERRE_MS);

  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) {
      setIndice(inicial);
      dialogo.showModal();
    }
    if (!abierto && dialogo.open) dialogo.close();
  }, [abierto, inicial]);

  // Esc cierra el diálogo sin pasar por React: se escucha el evento nativo
  // para que el estado de afuera no quede diciendo «abierto» (ver `Dialogo`).
  const alCerrar = useRef(onCerrar);
  useEffect(() => {
    alCerrar.current = onCerrar;
  });
  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    const avisar = () => alCerrar.current();
    dialogo.addEventListener("close", avisar);
    return () => dialogo.removeEventListener("close", avisar);
  }, []);

  function ir(destino: number): void {
    setIndice((destino + imagenes.length) % imagenes.length);
  }

  const url = urlPublica(imagenes[indice]);

  return (
    <dialog
      ref={referencia}
      aria-label={`Fotos de ${alt}`}
      onKeyDown={(evento) => {
        if (!varias) return;
        if (evento.key === "ArrowLeft") ir(indice - 1);
        if (evento.key === "ArrowRight") ir(indice + 1);
      }}
      onClick={(evento) => {
        if (recienDeslizo.current) {
          recienDeslizo.current = false;
          return;
        }
        // El telón y el espacio negro alrededor de la foto cierran; la foto y
        // los botones, no.
        if (
          evento.target === referencia.current ||
          (evento.target as HTMLElement).dataset.cierra === "si"
        ) {
          onCerrar();
        }
      }}
      className="dialogo-fundido paleta-original m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80"
    >
      {montado && (
        <div
          data-cierra="si"
          className="relative flex h-full w-full flex-col"
          onPointerDown={(evento) => {
            inicioDelToque.current = { x: evento.clientX, y: evento.clientY };
          }}
          onPointerUp={(evento) => {
            const inicio = inicioDelToque.current;
            inicioDelToque.current = null;
            if (!inicio || !varias) return;
            const dx = evento.clientX - inicio.x;
            const dy = evento.clientY - inicio.y;
            // Un deslizamiento de verdad: más de 50 px y más horizontal que
            // vertical, para que un toque o un scroll no pasen de foto.
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
              recienDeslizo.current = true;
              ir(dx < 0 ? indice + 1 : indice - 1);
            }
          }}
        >
          <header className="flex items-center justify-between gap-4 px-4 py-3">
            <p className="text-sm text-white/70 tabular-nums">
              {varias ? `${indice + 1} de ${imagenes.length}` : ""}
            </p>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <IconoCerrar className="size-5" />
            </button>
          </header>

          <div data-cierra="si" className="relative min-h-0 flex-1">
            {url && (
              <Image
                key={url}
                src={url}
                alt={
                  varias
                    ? `${alt} — foto ${indice + 1} de ${imagenes.length}`
                    : alt
                }
                fill
                sizes="100vw"
                className="pointer-events-none object-contain select-none"
                draggable={false}
              />
            )}

            {varias && (
              <>
                <FlechaDelVisor
                  hacia="anterior"
                  onClick={() => ir(indice - 1)}
                />
                <FlechaDelVisor
                  hacia="siguiente"
                  onClick={() => ir(indice + 1)}
                />
              </>
            )}
          </div>

          <footer className="px-4 py-4 text-center">
            <p className="font-medium">{alt}</p>
            {varias && (
              <div
                aria-hidden="true"
                className="mt-3 flex justify-center gap-1.5"
              >
                {imagenes.map((ruta, posicion) => (
                  <span
                    key={ruta}
                    className={cn(
                      "size-1.5 rounded-full",
                      posicion === indice ? "bg-white" : "bg-white/40",
                    )}
                  />
                ))}
              </div>
            )}
          </footer>
        </div>
      )}
    </dialog>
  );
}

function FlechaDelVisor({
  hacia,
  onClick,
}: {
  hacia: "anterior" | "siguiente";
  onClick: () => void;
}) {
  const Icono =
    hacia === "anterior" ? IconoChevronIzquierda : IconoChevronDerecha;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        hacia === "anterior" ? "Ver la foto anterior" : "Ver la foto siguiente"
      }
      className={cn(
        "absolute top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
        hacia === "anterior" ? "left-3" : "right-3",
      )}
    >
      <Icono className="size-6" />
    </button>
  );
}
