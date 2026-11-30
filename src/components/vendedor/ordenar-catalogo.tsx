"use client";

import type { TipoDeOferta } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ordenarCatalogo, type ResultadoDelOrden } from "@/actions/productos";
import { Badge } from "@/components/ui/badge";
import { estilosBoton } from "@/components/ui/boton";
import {
  IconoAlPrincipio,
  IconoChevronAbajo,
  IconoChevronArriba,
  IconoEtiqueta,
} from "@/components/ui/iconos";
import { mover } from "@/lib/catalogo";
import { cn } from "@/lib/cn";

export interface ItemParaOrdenar {
  id: string;
  nombre: string;
  /** La portada, ya convertida en URL. */
  foto: string | null;
  tipo: TipoDeOferta;
  /** «Sin stock», «En revisión»: lo que conviene tener a la vista al ordenar. */
  avisos: string[];
}

type Guardado =
  | { estado: "quieto" }
  | { estado: "guardando" }
  | { estado: "guardado" }
  | { estado: "error"; mensaje: string };

type Accion = "principio" | "subir" | "bajar";

const VOLVER = "/mi-stand#catalogo";

/**
 * La lista para ordenar el catálogo: de arriba hacia abajo, con flechas.
 *
 * Flechas y no arrastrar: arrastrar en el celular pelea con el scroll, y con
 * el teclado o un lector de pantalla directamente no anda. Para lo largo está
 * «al principio».
 *
 * Se guarda después de cada movida, sin botón: de a un guardado por vez y
 * siempre el último orden, así tocar rápido varias flechas no deja en la base
 * uno del medio. «Listo» espera a que termine antes de volver al stand, para
 * que el stand ya aparezca con el orden nuevo.
 */
export function OrdenarCatalogo({ items }: { items: ItemParaOrdenar[] }) {
  const router = useRouter();
  const [lista, setLista] = useState(items);
  const [guardado, setGuardado] = useState<Guardado>({ estado: "quieto" });
  const [anuncio, setAnuncio] = useState("");

  const enCurso = useRef(false);
  const siguiente = useRef<string[] | null>(null);
  const volverAlTerminar = useRef(false);
  const aEnfocar = useRef<{ id: string; accion: Accion } | null>(null);
  const listaRef = useRef<HTMLOListElement>(null);

  async function guardar(ids: string[]): Promise<void> {
    if (enCurso.current) {
      siguiente.current = ids;
      return;
    }
    enCurso.current = true;
    setGuardado({ estado: "guardando" });

    let pendiente: string[] | null = ids;
    let resultado: ResultadoDelOrden = { ok: true };
    while (pendiente) {
      const ahora: string[] = pendiente;
      siguiente.current = null;
      resultado = await ordenarCatalogo(ahora).catch(() => ({
        ok: false as const,
        mensaje:
          "No se pudo guardar el orden. Revisá la conexión y probá de nuevo.",
      }));
      pendiente = siguiente.current;
    }
    enCurso.current = false;

    if (resultado.ok) {
      setGuardado({ estado: "guardado" });
      if (volverAlTerminar.current) router.push(VOLVER);
    } else {
      volverAlTerminar.current = false;
      setGuardado({ estado: "error", mensaje: resultado.mensaje });
    }
  }

  function moverItem(desde: number, hasta: number, accion: Accion): void {
    const item = lista[desde];
    if (!item || desde === hasta) return;
    const nueva = mover(lista, desde, hasta);
    setLista(nueva);
    aEnfocar.current = { id: item.id, accion };
    setAnuncio(
      `«${item.nombre}» quedó en el lugar ${nueva.indexOf(item) + 1} de ${nueva.length}.`,
    );
    void guardar(nueva.map((elemento) => elemento.id));
  }

  // El foco sigue al que se movió: así se lo puede seguir subiendo con el
  // teclado. Si su flecha quedó deshabilitada (llegó arriba de todo), va a la
  // otra que tenga.
  useEffect(() => {
    const objetivo = aEnfocar.current;
    if (!objetivo) return;
    aEnfocar.current = null;
    const fila = listaRef.current?.querySelector(
      `[data-id="${CSS.escape(objetivo.id)}"]`,
    );
    const boton =
      fila?.querySelector<HTMLButtonElement>(
        `[data-accion="${objetivo.accion}"]:not(:disabled)`,
      ) ?? fila?.querySelector<HTMLButtonElement>("button:not(:disabled)");
    boton?.focus();
  }, [lista]);

  const ultimo = lista.length - 1;

  return (
    <div>
      <p className="sr-only" role="status">
        {anuncio}
      </p>

      <ol ref={listaRef} className="space-y-2">
        {lista.map((item, indice) => (
          <li
            key={item.id}
            data-id={item.id}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-superficie p-2.5 shadow-sm"
          >
            <span className="w-6 shrink-0 text-center text-sm font-semibold text-slate-400 tabular-nums">
              {indice + 1}
            </span>
            <div className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
              {item.foto ? (
                <Image
                  src={item.foto}
                  alt=""
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              ) : (
                <IconoEtiqueta className="size-6 text-slate-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-slate-900">
                {item.nombre.trim() || "(sin nombre)"}
              </p>
              {(item.tipo === "SERVICIO" || item.avisos.length > 0) && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {item.tipo === "SERVICIO" && (
                    <Badge tono="celeste" tamanio="sm">
                      Servicio
                    </Badge>
                  )}
                  {item.avisos.map((aviso) => (
                    <Badge key={aviso} tono="neutro" tamanio="sm">
                      {aviso}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <BotonDeMover
                accion="principio"
                etiqueta={`Llevar «${item.nombre}» al principio`}
                deshabilitado={indice === 0}
                alTocar={() => moverItem(indice, 0, "principio")}
                className="hidden sm:inline-flex"
              >
                <IconoAlPrincipio className="size-5" />
              </BotonDeMover>
              <BotonDeMover
                accion="subir"
                etiqueta={`Subir «${item.nombre}»`}
                deshabilitado={indice === 0}
                alTocar={() => moverItem(indice, indice - 1, "subir")}
              >
                <IconoChevronArriba className="size-5" />
              </BotonDeMover>
              <BotonDeMover
                accion="bajar"
                etiqueta={`Bajar «${item.nombre}»`}
                deshabilitado={indice === ultimo}
                alTocar={() => moverItem(indice, indice + 1, "bajar")}
              >
                <IconoChevronAbajo className="size-5" />
              </BotonDeMover>
            </div>
          </li>
        ))}
      </ol>

      <div className="sticky bottom-0 mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50/95 py-4 backdrop-blur-sm">
        <p
          className={cn(
            "mr-auto text-sm",
            guardado.estado === "error" ? "text-red-700" : "text-slate-500",
          )}
        >
          {guardado.estado === "guardando"
            ? "Guardando…"
            : guardado.estado === "guardado"
              ? "Orden guardado. Ya se ve así en tu stand."
              : guardado.estado === "error"
                ? guardado.mensaje
                : "Se guarda solo cada vez que movés algo."}
        </p>
        {guardado.estado === "error" && (
          <button
            type="button"
            onClick={() => void guardar(lista.map((item) => item.id))}
            className={estilosBoton("contorno")}
          >
            Reintentar
          </button>
        )}
        <Link
          href={VOLVER}
          onClick={(evento) => {
            if (!enCurso.current) return;
            evento.preventDefault();
            volverAlTerminar.current = true;
          }}
          className={estilosBoton("primario")}
        >
          Listo
        </Link>
      </div>
    </div>
  );
}

function BotonDeMover({
  accion,
  etiqueta,
  deshabilitado,
  alTocar,
  className,
  children,
}: {
  accion: Accion;
  etiqueta: string;
  deshabilitado: boolean;
  alTocar: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-accion={accion}
      aria-label={etiqueta}
      title={etiqueta}
      disabled={deshabilitado}
      onClick={alTocar}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-municipal-300 hover:bg-municipal-50 hover:text-municipal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-slate-200 disabled:hover:bg-transparent disabled:hover:text-slate-600",
        className,
      )}
    >
      {children}
    </button>
  );
}
