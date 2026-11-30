"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

import { estilosBoton } from "@/components/ui/boton";
import { cn } from "@/lib/cn";
import {
  objetivosDelPaso,
  tramosDelTexto,
  type PasoDeRecorrido,
  type Recorrido,
} from "@/lib/recorridos";

/*
  El recorrido en pantalla: oscurece todo menos la parte de la que se habla y
  pone al lado un globo de Migue con el paso, Anterior / Siguiente y Saltear.

  Mientras está abierto, la página no responde a toques: es para mirar, no
  para tocar. Si se pudiera tocar lo señalado, un toque en «Agregar producto»
  se lleva al feriante a otra pantalla con el recorrido a medias.

  En la computadora el globo va pegado al elemento, abajo o arriba según dónde
  haya lugar. En el celular va a lo ancho, abajo, y el elemento sube cerca del
  borde de arriba para que el globo no lo tape; si el elemento está fijo abajo
  —la burbuja de Migue—, el globo va arriba.
*/

/** Cómo terminó: lo decide el que lo abrió (ver `recorridos.tsx`). */
export type FinDelRecorrido =
  | { tipo: "terminado" }
  | { tipo: "salteado" }
  | { tipo: "no-mostrar-mas" }
  | { tipo: "siguiente"; id: string }
  | { tipo: "ir"; href: string };

const MIGUE_CARA = "/migue-cara.webp";

/** Separación del globo con el borde de la pantalla. */
const BORDE = 12;
/** Aire alrededor del elemento señalado. */
const AIRE = 6;
/** Distancia entre el elemento y el globo. */
const SEPARACION = 14;
/** Debajo de este ancho, el globo va a lo ancho, abajo o arriba. */
const ANCHO_CELULAR = 640;
/** Lo que se deja arriba al llevar un elemento a la vista: el encabezado. */
const MARGEN_ARRIBA = 88;

interface Caja {
  top: number;
  left: number;
  width: number;
  height: number;
}

function elementoVisible(clave: string): HTMLElement | null {
  const candidatos = document.querySelectorAll<HTMLElement>(
    `[data-recorrido="${CSS.escape(clave)}"]`,
  );
  for (const elemento of candidatos) {
    const caja = elemento.getBoundingClientRect();
    if (caja.width > 0 && caja.height > 0) return elemento;
  }
  return null;
}

/** El elemento que señala el paso, si está a la vista en esta pantalla. */
function elementoDelPaso(paso: PasoDeRecorrido): HTMLElement | null {
  for (const clave of objetivosDelPaso(paso)) {
    const elemento = elementoVisible(clave);
    if (elemento) return elemento;
  }
  return null;
}

/**
 * Los pasos que se pueden mostrar en esta pantalla: los que no señalan nada y
 * los que señalan algo que está. Si el recorrido señala cosas y no está
 * ninguna, no hay nada que mostrar y devuelve una lista vacía.
 */
export function pasosEnPantalla(recorrido: Recorrido): PasoDeRecorrido[] {
  const conObjetivo = recorrido.pasos.filter((paso) => paso.objetivo);
  const presentes = recorrido.pasos.filter(
    (paso) => !paso.objetivo || elementoDelPaso(paso),
  );
  const algunoPresente = presentes.some((paso) => paso.objetivo);
  if (conObjetivo.length > 0 && !algunoPresente) return [];
  return presentes;
}

function movimientoReducido(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Si el elemento no se mueve al desplazar la página (fijo o pegado). */
function quedaQuieto(elemento: HTMLElement): boolean {
  for (
    let actual: HTMLElement | null = elemento;
    actual && actual !== document.body;
    actual = actual.parentElement
  ) {
    const posicion = getComputedStyle(actual).position;
    if (posicion === "fixed" || posicion === "sticky") return true;
  }
  return false;
}

/** Lleva el elemento a la vista, también dentro de una fila que se desliza. */
function llevarALaVista(elemento: HTMLElement): void {
  const comportamiento: ScrollBehavior = movimientoReducido()
    ? "auto"
    : "smooth";

  // Las pestañas del panel en el celular se deslizan de costado.
  for (
    let padre = elemento.parentElement;
    padre && padre !== document.body;
    padre = padre.parentElement
  ) {
    const estilo = getComputedStyle(padre);
    if (
      /(auto|scroll)/.test(estilo.overflowX) &&
      padre.scrollWidth > padre.clientWidth
    ) {
      const cajaPadre = padre.getBoundingClientRect();
      const caja = elemento.getBoundingClientRect();
      padre.scrollTo({
        left:
          padre.scrollLeft +
          (caja.left - cajaPadre.left) -
          (cajaPadre.width - caja.width) / 2,
        behavior: comportamiento,
      });
      break;
    }
  }

  if (quedaQuieto(elemento)) return;

  const caja = elemento.getBoundingClientRect();
  const alto = window.innerHeight;
  const celular = window.innerWidth < ANCHO_CELULAR;
  // En el celular, cerca de arriba: abajo va el globo. En la computadora, al
  // medio, salvo que no entre.
  const desdeArriba =
    celular || caja.height > alto - 2 * MARGEN_ARRIBA
      ? MARGEN_ARRIBA
      : Math.max(MARGEN_ARRIBA, (alto - caja.height) / 2);

  window.scrollTo({
    top: Math.max(0, window.scrollY + caja.top - desdeArriba),
    behavior: comportamiento,
  });
}

function mismaCaja(a: Caja | null, b: Caja | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

/** Dónde va el globo, según dónde quedó el elemento y cuánto mide el globo. */
function lugarDelGlobo(
  objetivo: Caja | null,
  globo: { width: number; height: number },
  pantalla: { width: number; height: number },
): CSSProperties {
  if (pantalla.width < ANCHO_CELULAR) {
    const abajo =
      !objetivo || objetivo.top + objetivo.height / 2 < pantalla.height * 0.55;
    return abajo
      ? {
          left: BORDE,
          right: BORDE,
          bottom: `max(${BORDE}px, env(safe-area-inset-bottom))`,
        }
      : {
          left: BORDE,
          right: BORDE,
          top: `max(${BORDE}px, env(safe-area-inset-top))`,
        };
  }

  if (!objetivo) {
    return {
      top: Math.max(BORDE, (pantalla.height - globo.height) / 2),
      left: Math.max(BORDE, (pantalla.width - globo.width) / 2),
    };
  }

  const left = Math.min(
    Math.max(BORDE, objetivo.left + objetivo.width / 2 - globo.width / 2),
    pantalla.width - globo.width - BORDE,
  );
  const debajo = objetivo.top + objetivo.height + SEPARACION;
  if (debajo + globo.height <= pantalla.height - BORDE) {
    return { top: debajo, left };
  }
  const encima = objetivo.top - SEPARACION - globo.height;
  if (encima >= BORDE) return { top: encima, left };

  // Alto, como la tarjeta de «Agregar producto»: al costado, a su altura.
  const top = Math.min(
    Math.max(BORDE, objetivo.top + objetivo.height / 2 - globo.height / 2),
    pantalla.height - globo.height - BORDE,
  );
  const derecha = objetivo.left + objetivo.width + SEPARACION;
  if (derecha + globo.width <= pantalla.width - BORDE) {
    return { top, left: derecha };
  }
  const izquierda = objetivo.left - SEPARACION - globo.width;
  if (izquierda >= BORDE) return { top, left: izquierda };

  // Ni arriba ni abajo: es más alto que lo que queda. Abajo a la derecha,
  // sobre el elemento, que igual se ve por el recorte.
  return {
    left: pantalla.width - globo.width - BORDE,
    top: pantalla.height - globo.height - BORDE,
  };
}

export function RecorridoGuiado({
  recorrido,
  pasos,
  onTerminar,
}: {
  recorrido: Recorrido;
  /** Los de `pasosEnPantalla`, calculados al abrirlo. */
  pasos: readonly PasoDeRecorrido[];
  onTerminar: (fin: FinDelRecorrido) => void;
}) {
  const [indice, setIndice] = useState(0);
  const [objetivo, setObjetivo] = useState<Caja | null>(null);
  const [globo, setGlobo] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [pantalla, setPantalla] = useState({ width: 0, height: 0 });
  // Hasta medir el globo no se sabe dónde va: aparece ya en su lugar, y recién
  // desde el cuadro siguiente se desliza al cambiar de paso. Si no, la primera
  // vez cruzaba la pantalla desde la esquina.
  const [asentado, setAsentado] = useState(false);
  const medido = globo !== null;
  useEffect(() => {
    if (!medido) return;
    const cuadro = requestAnimationFrame(() => setAsentado(true));
    return () => cancelAnimationFrame(cuadro);
  }, [medido]);

  const elementoRef = useRef<HTMLElement | null>(null);
  const globoRef = useRef<HTMLDivElement>(null);
  const principalRef = useRef<HTMLButtonElement>(null);
  const idTitulo = useId();
  const idTexto = useId();

  const paso = pasos[indice];
  const ultimo = indice === pasos.length - 1;

  // Al cambiar de paso: buscar el elemento y traerlo a la vista.
  useLayoutEffect(() => {
    const elemento = paso ? elementoDelPaso(paso) : null;
    elementoRef.current = elemento;
    if (elemento) llevarALaVista(elemento);
    else setObjetivo(null);
    principalRef.current?.focus({ preventScroll: true });
  }, [paso]);

  // Seguirlo mientras la página se desliza o cambia de tamaño. Un cuadro por
  // vez, y sólo se vuelve a dibujar si algo se movió.
  useEffect(() => {
    let cuadro = 0;
    const medir = () => {
      const elemento = elementoRef.current;
      if (elemento?.isConnected) {
        const caja = elemento.getBoundingClientRect();
        const nueva = {
          top: caja.top,
          left: caja.left,
          width: caja.width,
          height: caja.height,
        };
        setObjetivo((anterior) =>
          mismaCaja(anterior, nueva) ? anterior : nueva,
        );
      }
      const nodo = globoRef.current;
      if (nodo) {
        const medida = { width: nodo.offsetWidth, height: nodo.offsetHeight };
        setGlobo((anterior) =>
          anterior &&
          anterior.width === medida.width &&
          anterior.height === medida.height
            ? anterior
            : medida,
        );
      }
      setPantalla((anterior) =>
        anterior.width === window.innerWidth &&
        anterior.height === window.innerHeight
          ? anterior
          : { width: window.innerWidth, height: window.innerHeight },
      );
      cuadro = requestAnimationFrame(medir);
    };
    cuadro = requestAnimationFrame(medir);
    return () => cancelAnimationFrame(cuadro);
  }, []);

  // Al cerrarse, el foco vuelve a donde estaba.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    return () => anterior?.focus?.({ preventScroll: true });
  }, []);

  const avanzar = useCallback(() => {
    if (ultimo) {
      onTerminar(
        recorrido.final
          ? { tipo: "ir", href: recorrido.final.href }
          : recorrido.siguiente
            ? { tipo: "siguiente", id: recorrido.siguiente.id }
            : { tipo: "terminado" },
      );
      return;
    }
    setIndice((actual) => Math.min(actual + 1, pasos.length - 1));
  }, [ultimo, onTerminar, recorrido, pasos.length]);

  const retroceder = useCallback(() => {
    setIndice((actual) => Math.max(actual - 1, 0));
  }, []);

  // Teclado: Esc saltea, las flechas van y vuelven, y Tab no sale del globo.
  useEffect(() => {
    function alTeclear(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        onTerminar({ tipo: "salteado" });
      } else if (evento.key === "ArrowRight") {
        evento.preventDefault();
        avanzar();
      } else if (evento.key === "ArrowLeft") {
        evento.preventDefault();
        retroceder();
      } else if (evento.key === "Tab" && globoRef.current) {
        const enfocables = Array.from(
          globoRef.current.querySelectorAll<HTMLElement>("button"),
        );
        if (enfocables.length === 0) return;
        const primero = enfocables[0]!;
        const ultimoBoton = enfocables[enfocables.length - 1]!;
        const dentro = globoRef.current.contains(document.activeElement);
        if (
          evento.shiftKey &&
          (!dentro || document.activeElement === primero)
        ) {
          evento.preventDefault();
          ultimoBoton.focus();
        } else if (
          !evento.shiftKey &&
          (!dentro || document.activeElement === ultimoBoton)
        ) {
          evento.preventDefault();
          primero.focus();
        }
      }
    }
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [avanzar, retroceder, onTerminar]);

  if (!paso) return null;

  const conElemento = Boolean(paso.objetivo) && objetivo !== null;
  const lugar = globo
    ? lugarDelGlobo(conElemento ? objetivo : null, globo, pantalla)
    : { left: BORDE, top: BORDE };

  const textoPrincipal = ultimo
    ? (recorrido.final?.texto ?? recorrido.siguiente?.texto ?? "¡Listo!")
    : "Siguiente";
  // En el último paso con algo para seguir, «Saltear» pasa a ser «Más tarde»:
  // ya lo vio entero, lo que no quiere es lo que sigue.
  const textoSalir = ultimo
    ? recorrido.final || recorrido.siguiente
      ? "Más tarde"
      : null
    : "Saltear";

  return createPortal(
    <div className="recorrido-guiado">
      {/* Atrapa los toques: mientras dura, la página es para mirar. */}
      <div
        aria-hidden="true"
        className={cn("fixed inset-0 z-[80]", !conElemento && "recorrido-velo")}
      />

      {conElemento && objetivo && (
        <div
          aria-hidden="true"
          className="recorrido-recorte pointer-events-none fixed z-[81] rounded-xl"
          style={{
            top: objetivo.top - AIRE,
            left: objetivo.left - AIRE,
            width: objetivo.width + 2 * AIRE,
            height: objetivo.height + 2 * AIRE,
          }}
        />
      )}

      <div
        ref={globoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={idTexto}
        style={lugar}
        className={cn(
          "fixed z-[82] rounded-2xl border border-slate-200 bg-superficie p-5 shadow-2xl sm:w-[22rem]",
          medido ? "recorrido-aparece" : "invisible",
          asentado && "recorrido-globo",
        )}
      >
        <div className="flex items-center gap-3">
          <span className="paleta-original size-11 shrink-0 overflow-hidden rounded-full bg-municipal-500 ring-2 ring-municipal-100">
            <Image
              src={MIGUE_CARA}
              alt=""
              width={320}
              height={320}
              className="size-full object-cover"
            />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-municipal-700">
              Migue · {indice + 1} de {pasos.length}
            </p>
            <h2
              id={idTitulo}
              className="text-base leading-snug font-semibold text-slate-900"
            >
              {paso.titulo}
            </h2>
          </div>
        </div>

        <p
          id={idTexto}
          aria-live="polite"
          className="mt-3 text-sm leading-relaxed text-slate-700"
        >
          {tramosDelTexto(paso.texto).map((tramo, posicion) =>
            tramo.negrita ? (
              <strong key={posicion} className="font-semibold text-slate-900">
                {tramo.texto}
              </strong>
            ) : (
              <span key={posicion}>{tramo.texto}</span>
            ),
          )}
        </p>

        {/* La barrita de avance: cuánto falta, sin tener que leer números. */}
        <div className="mt-4 flex gap-1" aria-hidden="true">
          {pasos.map((_, posicion) => (
            <span
              key={posicion}
              className={cn(
                "h-1 flex-1 rounded-full",
                posicion <= indice ? "bg-municipal-500" : "bg-slate-200",
              )}
            />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {textoSalir && (
            <button
              type="button"
              onClick={() => onTerminar({ tipo: "salteado" })}
              className="-ml-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              {textoSalir}
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            {indice > 0 && (
              <button
                type="button"
                onClick={retroceder}
                className={estilosBoton("contorno", "sm")}
              >
                Anterior
              </button>
            )}
            <button
              ref={principalRef}
              type="button"
              onClick={avanzar}
              className={estilosBoton("primario", "sm")}
            >
              {textoPrincipal}
            </button>
          </div>
        </div>

        {recorrido.bienvenida && indice === 0 && (
          <button
            type="button"
            onClick={() => onTerminar({ tipo: "no-mostrar-mas" })}
            className="mt-3 text-xs font-medium text-slate-500 underline underline-offset-2 transition-colors hover:text-slate-800"
          >
            Ya sé usarlo: no mostrar más recorridos
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
