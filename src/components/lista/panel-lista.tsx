"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { revisarLista } from "@/actions/lista";
import { useLista } from "@/components/lista/estado-lista";
import { EnlaceConsulta } from "@/components/public/enlace-consulta";
import { Badge } from "@/components/ui/badge";
import { estilosBoton } from "@/components/ui/boton";
import {
  IconoBolsa,
  IconoCerrar,
  IconoMas,
  IconoMenos,
  IconoTacho,
  IconoWhatsapp,
} from "@/components/ui/iconos";
import { ImagenPortada } from "@/components/ui/imagen";
import { cn } from "@/lib/cn";
import { formatearMoneda } from "@/lib/format";
import {
  lineasParaConsultar,
  MAXIMO_A_REVISAR,
  MAXIMO_POR_LINEA,
  productosDeLasListas,
  totalDeLaLista,
  type LineaDeLista,
  type ListaDeStand,
} from "@/lib/lista";
import { conEleccion } from "@/lib/variantes-del-producto";
import { linkWhatsapp, mensajeConsultaLista } from "@/lib/whatsapp";

// «a las 17:05», no «a las 05:05 p. m.».
const HORA = new Intl.DateTimeFormat("es-AR", {
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * El panel de «Tu lista»: entra desde la derecha (`.dialogo-lateral`) con lo
 * juntado, separado por feriante, y un «Consultar todo por WhatsApp» para
 * cada uno.
 *
 * Al abrirse le pregunta al servidor cómo están esos productos (ver
 * `revisarLista`): si alguno ya no está publicado lo saca y lo avisa, y si se
 * quedó sin stock lo marca y no lo manda en la consulta.
 *
 * Es un `<dialog>` nativo con `showModal()`, como `Dialogo`: Esc lo cierra, el
 * foco entra y vuelve, y la página de atrás queda quieta. Se abre también
 * encima de la ficha de un producto.
 *
 * Va adentro de `ProveedorLista`, en el layout público; afuera no dibuja
 * nada.
 */
export function PanelLista() {
  const lista = useLista();
  const referencia = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const [quitados, setQuitados] = useState<string[]>([]);
  const abierto = lista?.panelAbierto ?? false;

  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) dialogo.showModal();
    if (!abierto && dialogo.open) dialogo.close();
  }, [abierto]);

  // Esc cierra el `<dialog>` por su cuenta: se escucha el evento nativo para
  // que el estado no quede diciendo «abierto» (ver `Dialogo`).
  const cerrar = useRef(lista?.cerrarPanel);
  useEffect(() => {
    cerrar.current = lista?.cerrarPanel;
  });
  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    const avisar = () => cerrar.current?.();
    dialogo.addEventListener("close", avisar);
    return () => dialogo.removeEventListener("close", avisar);
  }, []);

  // La revisión, cada vez que se abre. Sólo de lo que había al abrir: lo
  // demás lo revisa la próxima.
  const revisar = useRef(lista?.revisar);
  const listas = useRef(lista?.listas ?? {});
  useEffect(() => {
    revisar.current = lista?.revisar;
    listas.current = lista?.listas ?? {};
  });
  useEffect(() => {
    if (!abierto) return;
    setQuitados([]);
    const enviados = productosDeLasListas(listas.current);
    if (enviados.length === 0 || enviados.length > MAXIMO_A_REVISAR) return;
    let vigente = true;
    revisarLista(enviados)
      .then((revisados) => {
        if (!vigente || !revisar.current) return;
        setQuitados(revisar.current(enviados, revisados));
      })
      .catch(() => {
        // Sin conexión o con el servidor caído, la lista queda como estaba.
      });
    return () => {
      vigente = false;
    };
  }, [abierto]);

  if (!lista) return null;

  const porFeriante = Object.values(lista.listas);

  return (
    <dialog
      ref={referencia}
      aria-labelledby={idTitulo}
      onClick={(evento) => {
        if (evento.target === referencia.current) lista.cerrarPanel();
      }}
      className="dialogo-lateral my-0 mr-0 ml-auto h-dvh max-h-none w-[min(100%,28rem)] max-w-none bg-superficie p-0 shadow-xl backdrop:bg-black/50 sm:border-l sm:border-slate-200"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2
              id={idTitulo}
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              Tu lista
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Se guarda en este navegador por 2 horas desde el último cambio.
            </p>
          </div>
          <button
            type="button"
            onClick={lista.cerrarPanel}
            aria-label="Cerrar"
            className="-mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none"
          >
            <IconoCerrar className="size-5" />
          </button>
        </header>

        <div className="flex-1 space-y-8 overflow-y-auto overscroll-contain px-5 py-5">
          {quitados.length > 0 && (
            <p
              role="status"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
            >
              {quitados.length === 1
                ? `Se sacó de tu lista porque ya no está publicado: ${quitados[0]}.`
                : `Se sacaron de tu lista porque ya no están publicados: ${quitados.join(", ")}.`}
            </p>
          )}

          {porFeriante.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-10 text-center">
              <IconoBolsa className="size-10 text-slate-400" />
              <p className="mt-3 font-semibold text-slate-900">
                Tu lista está vacía
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Con la bolsa que está al lado de «Consultar» juntás productos de
                un feriante y se los consultás todos juntos por WhatsApp.
              </p>
            </div>
          ) : (
            porFeriante.map((deUnFeriante) => (
              <ListaDelFeriante
                key={deUnFeriante.slug}
                lista={deUnFeriante}
                alIrAlStand={lista.cerrarPanel}
              />
            ))
          )}
        </div>
      </div>
    </dialog>
  );
}

function ListaDelFeriante({
  lista,
  alIrAlStand,
}: {
  lista: ListaDeStand;
  alIrAlStand: () => void;
}) {
  const acciones = useLista();
  if (!acciones) return null;

  const total = totalDeLaLista(lista);
  const aConsultar = lineasParaConsultar(lista);

  return (
    <section aria-label={`Tu lista de ${lista.emprendimiento}`}>
      <h3 className="font-semibold text-slate-900">
        <Link
          href={`/stands/${lista.slug}`}
          onClick={alIrAlStand}
          className="underline-offset-2 hover:text-municipal-700 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600"
        >
          {lista.emprendimiento}
        </Link>
      </h3>

      <ul className="mt-2 divide-y divide-slate-200">
        {lista.lineas.map((linea) => (
          <Renglon
            key={`${linea.productoId}|${linea.eleccion ?? ""}`}
            slug={lista.slug}
            linea={linea}
          />
        ))}
      </ul>

      {total !== null && (
        <p className="mt-2 flex items-baseline justify-between border-t border-slate-200 pt-3 font-semibold text-slate-900">
          <span>Total</span>
          <span className="tabular-nums">{formatearMoneda(total)}</span>
        </p>
      )}

      <div className="mt-4 space-y-2">
        {lista.consultadaEn !== null && (
          <p className="text-sm text-slate-600">
            Consultaste esta lista a las {HORA.format(lista.consultadaEn)}.
          </p>
        )}
        {aConsultar.length > 0 ? (
          <EnlaceConsulta
            href={linkWhatsapp(
              lista.whatsapp,
              mensajeConsultaLista(lista.emprendimiento, aConsultar),
            )}
            evento={{ productos: aConsultar.map((linea) => linea.productoId) }}
            alConsultar={() => acciones.marcarConsultada(lista.slug)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
          >
            <IconoWhatsapp className="size-4 shrink-0" />
            {lista.consultadaEn === null
              ? "Consultar todo por WhatsApp"
              : "Volver a consultar por WhatsApp"}
          </EnlaceConsulta>
        ) : (
          <p className="text-sm text-slate-600">
            No queda nada disponible para consultar.
          </p>
        )}
        {lista.consultadaEn !== null && (
          <button
            type="button"
            onClick={() => acciones.vaciar(lista.slug)}
            className={cn(
              estilosBoton("fantasma", "sm", true),
              "text-slate-600",
            )}
          >
            Vaciar la lista
          </button>
        )}
      </div>
    </section>
  );
}

function Renglon({ slug, linea }: { slug: string; linea: LineaDeLista }) {
  const acciones = useLista();
  if (!acciones) return null;

  const nombre = conEleccion(linea.nombre, linea.eleccion);

  return (
    <li className={cn("flex gap-3 py-3", !linea.disponible && "opacity-70")}>
      <ImagenPortada
        src={linea.imagen}
        alt=""
        sizes="56px"
        ajuste="contain"
        className="size-14 shrink-0 rounded-lg ring-1 ring-slate-200"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900">{linea.nombre}</p>
            {linea.eleccion && (
              <p className="text-sm text-slate-600">{linea.eleccion}</p>
            )}
          </div>
          {linea.precio !== null && linea.disponible && (
            <p className="shrink-0 text-sm font-semibold text-slate-900 tabular-nums">
              {formatearMoneda(linea.precio)}
            </p>
          )}
        </div>

        <div className="mt-2 flex items-center gap-2">
          {linea.disponible ? (
            <div className="flex items-center rounded-lg border border-slate-300">
              <button
                type="button"
                onClick={() =>
                  acciones.cambiarCantidad(slug, linea, linea.cantidad - 1)
                }
                disabled={linea.cantidad <= 1}
                aria-label={`Uno menos de ${nombre}`}
                className="flex size-8 items-center justify-center rounded-l-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <IconoMenos className="size-4" />
              </button>
              <span className="min-w-8 text-center text-sm font-semibold text-slate-900 tabular-nums">
                <span className="sr-only">Cantidad: </span>
                {linea.cantidad}
              </span>
              <button
                type="button"
                onClick={() =>
                  acciones.cambiarCantidad(slug, linea, linea.cantidad + 1)
                }
                disabled={linea.cantidad >= MAXIMO_POR_LINEA}
                aria-label={`Uno más de ${nombre}`}
                className="flex size-8 items-center justify-center rounded-r-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <IconoMas className="size-4" />
              </button>
            </div>
          ) : (
            <Badge tono="neutro" tamanio="sm">
              Sin stock
            </Badge>
          )}
          <button
            type="button"
            onClick={() => acciones.quitar(slug, linea)}
            aria-label={`Sacar ${nombre} de tu lista`}
            className="ml-auto flex size-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-700"
          >
            <IconoTacho className="size-4" />
          </button>
        </div>
      </div>
    </li>
  );
}
