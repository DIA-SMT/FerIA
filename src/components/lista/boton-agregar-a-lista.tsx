"use client";

import { useEffect, useState, type MouseEvent } from "react";

import { useLista } from "@/components/lista/estado-lista";
import { IconoBolsaMas, IconoTilde } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { abrirFicha } from "@/lib/ficha-de-producto";
import type { StandDeLaLista } from "@/lib/lista";
import { conEleccion } from "@/lib/variantes-del-producto";

/** Lo que dura el tilde de «agregado» en el botón. */
const TILDE_MS = 1500;

/**
 * «Agregar a tu lista»: al lado de «Consultar» en la carta y en la ficha, y en
 * la tarjeta del catálogo, sobre la foto (ver `ConsultaDelProducto`).
 *
 * Un producto con variantes y nada elegido, tocado desde la tarjeta o la
 * carta, abre su ficha para elegir: agregar «Remera» sin el talle obligaría
 * a preguntarlo después por WhatsApp. En la ficha se agrega con lo que haya,
 * igual que se consulta.
 *
 * Fuera de `ProveedorLista` no se dibuja.
 */
export function BotonAgregarALista({
  producto,
  stand,
  eleccion,
  elegirEnLaFicha,
  texto,
  sobreLaFoto = false,
  className,
}: {
  producto: {
    id: string;
    nombre: string;
    imagen: string | null;
    /** Sólo si se ve en el stand; si no, `null`. */
    precio: number | null;
  };
  stand: StandDeLaLista;
  eleccion: string | null;
  elegirEnLaFicha: boolean;
  /**
   * «Agregar» escrito al lado del ícono. `si-entra` lo escribe sólo si el
   * `@container` de arriba mide 16rem o más: en la carta, en un celular
   * angosto, «Consultar» y «Agregar» no entran en un renglón.
   */
  texto: "siempre" | "nunca" | "si-entra";
  /**
   * Redondo, en la esquina de arriba a la derecha de la foto. Va
   * `absolute`: la tarjeta tiene que ser `relative`.
   */
  sobreLaFoto?: boolean;
  className?: string;
}) {
  const lista = useLista();
  const [recien, setRecien] = useState(false);

  useEffect(() => {
    if (!recien) return;
    const espera = window.setTimeout(() => setRecien(false), TILDE_MS);
    return () => window.clearTimeout(espera);
  }, [recien]);

  if (!lista) return null;

  function alTocar(evento: MouseEvent<HTMLButtonElement>): void {
    if (!lista) return;
    if (elegirEnLaFicha) {
      abrirFicha(producto.id);
      return;
    }
    const entro = lista.agregar(
      stand,
      {
        productoId: producto.id,
        nombre: producto.nombre,
        eleccion,
        imagen: producto.imagen,
        precio: producto.precio,
      },
      evento.currentTarget,
    );
    if (entro) setRecien(true);
  }

  const Icono = recien ? IconoTilde : IconoBolsaMas;

  return (
    <button
      type="button"
      onClick={alTocar}
      aria-label={
        elegirEnLaFicha
          ? `Agregar ${producto.nombre} a tu lista: elegí antes las opciones`
          : `Agregar ${conEleccion(producto.nombre, eleccion)} a tu lista`
      }
      title="Agregar a tu lista"
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 text-slate-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600",
        sobreLaFoto
          ? "absolute top-2 right-2 z-10 size-9 rounded-full bg-superficie/90 shadow-sm hover:bg-superficie hover:text-municipal-700"
          : "rounded-lg border border-slate-300 bg-superficie px-2.5 py-2 text-sm font-medium hover:border-slate-400 hover:bg-slate-50",
        className,
      )}
    >
      <Icono
        className={cn(
          "shrink-0",
          sobreLaFoto ? "size-5" : "size-4",
          recien && "text-emerald-600",
        )}
      />
      {texto !== "nunca" && (
        // Las dos palabras en la misma celda: el botón mide lo que la más
        // larga y no cambia de ancho al ponerse el tilde.
        <span
          aria-hidden="true"
          className={cn("grid", texto === "si-entra" && "@max-[16rem]:hidden")}
        >
          <span
            className={cn("col-start-1 row-start-1", recien && "invisible")}
          >
            Agregar
          </span>
          <span
            className={cn("col-start-1 row-start-1", !recien && "invisible")}
          >
            Agregado
          </span>
        </span>
      )}
    </button>
  );
}
