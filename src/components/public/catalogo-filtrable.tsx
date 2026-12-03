"use client";

import { useMemo, useState, type ReactNode } from "react";

import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoFiltro } from "@/components/ui/iconos";
import {
  agruparPorSeccion,
  gruposParaMostrar,
  pasaElFiltro,
  type GrupoDeFiltro,
  type SeleccionDeFiltros,
  type ValoresDelItem,
} from "@/lib/catalogo";
import { cn } from "@/lib/cn";

export interface ItemFiltrable {
  id: string;
  valores: ValoresDelItem;
  /** La tarjeta, ya armada en el servidor. */
  contenido: ReactNode;
  /** En la carta, la sección donde va (ver `agruparPorSeccion`). */
  seccion?: string | null;
}

/**
 * La grilla del catálogo con sus filtros arriba: «Productos», «Servicios»,
 * «Sólo disponibles» en la vidriera; además el estado de cada uno en «Mi
 * stand».
 *
 * Las tarjetas llegan armadas desde el servidor y acá sólo se eligen cuáles
 * se muestran: filtrar no vuelve a pedir la página (ver `src/lib/catalogo.ts`).
 * Cada botón se prende y se apaga; dentro de un grupo hay uno prendido a la
 * vez. Los grupos que no cambiarían nada no aparecen, así que un catálogo
 * chico o parejo se ve igual que antes, sin botones.
 *
 * En la carta (`disposicion="carta"`) las filas van agrupadas por sección, con
 * su título, en el orden en que llegan.
 */
export function CatalogoFiltrable({
  grupos,
  items,
  primero,
  disposicion = "grilla",
  dosEnElCelular = false,
}: {
  grupos: readonly GrupoDeFiltro[];
  items: readonly ItemFiltrable[];
  /** Lo que va siempre primero y no se filtra, ya dentro de su `<li>`. */
  primero?: ReactNode;
  disposicion?: "grilla" | "carta";
  /**
   * La grilla de a dos también en el celular, para las tarjetas que lo
   * aguantan: las del vecino sí (ver `TarjetaProducto`); las del dueño, con
   * sus botones de editar, no.
   */
  dosEnElCelular?: boolean;
}) {
  const [seleccion, setSeleccion] = useState<SeleccionDeFiltros>({});

  const paraMostrar = useMemo(
    () =>
      gruposParaMostrar(
        grupos,
        items.map((item) => item.valores),
      ),
    [grupos, items],
  );

  // Lo elegido en un grupo que ya no se muestra no cuenta: pasa cuando se
  // borra el último servicio con el filtro «Servicios» prendido.
  const vigente = Object.fromEntries(
    paraMostrar
      .map((grupo) => [grupo.clave, seleccion[grupo.clave]] as const)
      .filter(([, valor]) => valor !== undefined),
  );
  const filtrando = Object.keys(vigente).length > 0;
  const visibles = filtrando
    ? items.filter((item) => pasaElFiltro(item.valores, vigente))
    : items;

  function alternar(grupo: string, valor: string): void {
    setSeleccion((actual) => ({
      ...actual,
      [grupo]: actual[grupo] === valor ? undefined : valor,
    }));
  }

  return (
    <>
      {paraMostrar.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <IconoFiltro
            className="size-4 shrink-0 text-slate-400"
            aria-hidden="true"
          />
          {paraMostrar.map((grupo) => (
            <div
              key={grupo.clave}
              role="group"
              aria-label={grupo.nombre}
              className="flex flex-wrap gap-1.5"
            >
              {grupo.opciones.map((opcion) => {
                const prendido = vigente[grupo.clave] === opcion.valor;
                return (
                  <button
                    key={opcion.valor}
                    type="button"
                    aria-pressed={prendido}
                    onClick={() => alternar(grupo.clave, opcion.valor)}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600",
                      prendido
                        ? "paleta-original border-municipal-500 bg-municipal-500 text-white"
                        : "border-slate-300 bg-superficie text-slate-700 hover:border-municipal-400 hover:text-municipal-700",
                    )}
                  >
                    {opcion.etiqueta}
                    <span
                      className={cn(
                        "text-xs tabular-nums",
                        prendido ? "text-white/80" : "text-slate-400",
                      )}
                    >
                      {opcion.cuantos}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          {filtrando && (
            <button
              type="button"
              onClick={() => setSeleccion({})}
              className="text-sm font-medium text-municipal-600 underline-offset-2 hover:text-municipal-700 hover:underline"
            >
              Ver todo
            </button>
          )}
        </div>
      )}

      {/* Para quien no ve la grilla: cuántos quedaron después de filtrar. */}
      <p role="status" className="sr-only">
        {filtrando ? `Se muestran ${visibles.length} de ${items.length}.` : ""}
      </p>

      {disposicion === "carta" ? (
        <div className="mt-4 space-y-8">
          {primero && <ul>{primero}</ul>}
          {agruparPorSeccion(visibles).map((grupo) => (
            <section key={grupo.seccion ?? "carta"}>
              {grupo.seccion && (
                <h3 className="border-b-2 border-slate-200 pb-2 text-lg font-bold tracking-tight text-slate-900">
                  {grupo.seccion}
                </h3>
              )}
              <ul className="divide-y divide-slate-100">
                {grupo.items.map((item) => (
                  <li key={item.id}>{item.contenido}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <ul
          className={cn(
            "mt-4 grid sm:grid-cols-2 sm:gap-5 lg:grid-cols-3",
            dosEnElCelular ? "grid-cols-2 gap-3" : "gap-5",
          )}
        >
          {primero}
          {visibles.map((item) => (
            <li key={item.id}>{item.contenido}</li>
          ))}
        </ul>
      )}

      {filtrando && visibles.length === 0 && (
        <EstadoVacio
          icono={IconoFiltro}
          className="mt-4"
          titulo="No hay nada con estos filtros"
          accion={
            <button
              type="button"
              onClick={() => setSeleccion({})}
              className="text-sm font-medium text-municipal-600 hover:text-municipal-700"
            >
              {disposicion === "carta"
                ? "Ver toda la carta"
                : "Ver todo el catálogo"}
            </button>
          }
        />
      )}
    </>
  );
}
