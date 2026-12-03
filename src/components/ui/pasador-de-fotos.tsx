"use client";

import { useState } from "react";

import {
  IconoAmpliar,
  IconoChevronDerecha,
  IconoChevronIzquierda,
} from "@/components/ui/iconos";
import { ImagenPortada } from "@/components/ui/imagen";
import { VisorDeFotos } from "@/components/ui/visor-de-fotos";
import { cn } from "@/lib/cn";
import { abrirFicha } from "@/lib/ficha-de-producto";

/**
 * La parte interactiva de `CarruselDeFotos`: las flechas, el estado y abrir
 * las fotos en grande.
 *
 * Está en su propio archivo porque `"use client"` se aplica por archivo, y la
 * decisión de si hace falta algo interactivo conviene tomarla en el servidor.
 * Ver el comentario de `carrusel-de-fotos.tsx`: no es una separación de
 * prolijidad, es lo que permite que el componente de arriba siga recibiendo un
 * ícono.
 *
 * Acá no hay prop `icono` justamente por eso: a este componente sólo se llega
 * con al menos una foto, así que el relleno de «todavía no hay imagen» no puede
 * aparecer nunca. Con una sola no hay flechas ni puntitos, pero igual se abre
 * en grande.
 */
export function PasadorDeFotos({
  imagenes,
  alt,
  sizes,
  ajuste = "contain",
  compacto = false,
  ficha,
  className,
}: {
  imagenes: string[];
  alt: string;
  sizes?: string;
  ajuste?: "cover" | "contain";
  /**
   * Para la miniatura de una fila de la carta: sin flechas ni puntitos, que en
   * 100 px no entran. Se ve la primera y, si hay más, cuántas; se pasan en
   * grande.
   */
  compacto?: boolean;
  /**
   * El id del producto: tocar la foto abre su ficha
   * (`FichaDeProducto`) en la foto que se estaba mirando, en vez del visor.
   * Es un texto y no una función porque llega desde el servidor.
   */
  ficha?: string;
  className?: string;
}) {
  const [indice, setIndice] = useState(0);
  const [ampliada, setAmpliada] = useState(false);
  const varias = imagenes.length > 1;
  const conFlechas = varias && !compacto;

  // Qué fotos ya se mostraron alguna vez. Las que nunca se miraron no se
  // montan, así que abrir el catálogo sigue bajando una sola imagen por
  // producto; las que ya se vieron quedan montadas e invisibles, y volver atrás
  // es instantáneo en vez de un cuadrado en blanco esperando la descarga.
  const [vistas, setVistas] = useState<ReadonlySet<number>>(() => new Set([0]));

  /** Va a una foto dando la vuelta: con dos fotos las dos flechas alternan. */
  function ir(destino: number): void {
    const normalizado = (destino + imagenes.length) % imagenes.length;
    setIndice(normalizado);
    setVistas((previas) => new Set(previas).add(normalizado));
  }

  return (
    <div className={cn("relative overflow-hidden", className)}>
      {imagenes.map((ruta, posicion) => {
        if (!vistas.has(posicion)) return null;
        const actual = posicion === indice;

        return (
          <ImagenPortada
            key={ruta}
            src={ruta}
            alt={
              varias
                ? `${alt} — foto ${posicion + 1} de ${imagenes.length}`
                : alt
            }
            sizes={sizes}
            ajuste={ajuste}
            // `invisible` y no `hidden`: con `display: none` el navegador puede
            // soltar la imagen decodificada y el cambio vuelve a parpadear.
            // Una se funde en la otra: `visibility` cambia al final del
            // fundido al irse y al principio al llegar.
            className={cn(
              "absolute inset-0 transition-[opacity,visibility] duration-200 ease-aparecer",
              !actual && "invisible opacity-0",
            )}
          />
        );
      })}

      {/* Toda la foto es el botón para verla en grande: en el celular no hay
          «pasar el mouse» que avise, así que además va la lupa en la esquina.
          Va antes que las flechas en el DOM para que ellas queden encima. */}
      <button
        type="button"
        onClick={() => (ficha ? abrirFicha(ficha, indice) : setAmpliada(true))}
        aria-label={
          ficha
            ? `Ver ${alt}`
            : `Ver ${varias ? "las fotos" : "la foto"} de ${alt} en grande`
        }
        className="absolute inset-0 cursor-zoom-in focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none focus-visible:ring-inset"
      >
        {compacto ? (
          varias && (
            <span className="absolute right-1 bottom-1 rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
              +{imagenes.length - 1}
            </span>
          )
        ) : (
          <span className="absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-full bg-superficie/90 text-slate-700 shadow-sm">
            <IconoAmpliar className="size-4" />
          </span>
        )}
      </button>

      {conFlechas && (
        <>
          {/* Fondo blanco sólido en los controles, no translúcido sobre la
              foto: abajo puede haber un poncho claro o una vasija negra, y es
              lo único que garantiza que la flecha se vea en las dos. */}
          <BotonFlecha
            hacia="anterior"
            onClick={() => ir(indice - 1)}
            className="left-2"
          />
          <BotonFlecha
            hacia="siguiente"
            onClick={() => ir(indice + 1)}
            className="right-2"
          />

          {/* Los puntitos no son botones: a este tamaño el blanco de toque
              quedaría muy por debajo de los 24 px que hacen falta para un dedo,
              y agrandarlos se comería la foto. Dicen cuántas hay y en cuál
              estás; para moverse están las flechas, y el lector de pantalla lo
              saca del «foto 2 de 4». */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-superficie/85 px-2 py-1.5 shadow-sm"
          >
            {imagenes.map((ruta, posicion) => (
              <span
                key={ruta}
                className={cn(
                  "size-1.5 rounded-full transition-colors",
                  posicion === indice ? "bg-slate-900" : "bg-slate-400",
                )}
              />
            ))}
          </div>
        </>
      )}

      {!ficha && (
        <VisorDeFotos
          imagenes={imagenes}
          alt={alt}
          abierto={ampliada}
          inicial={indice}
          onCerrar={() => setAmpliada(false)}
        />
      )}
    </div>
  );
}

function BotonFlecha({
  hacia,
  onClick,
  className,
}: {
  hacia: "anterior" | "siguiente";
  onClick: () => void;
  className?: string;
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
        "absolute top-1/2 flex size-8 -translate-y-1/2 items-center justify-center",
        "rounded-full bg-superficie/90 text-slate-700 shadow-sm transition-colors",
        "hover:bg-superficie hover:text-slate-900",
        "focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none",
        className,
      )}
    >
      <Icono className="size-4" />
    </button>
  );
}
