"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

/**
 * Una línea azul arriba de todo mientras carga la página a la que se fue
 * (pedido del 3/12/2026). Las páginas se arman en el servidor, con la base:
 * entre el toque y la página nueva pasaba medio segundo o más sin que nada
 * cambiara, y parecía que el link no había andado.
 *
 * No es un `loading.tsx`: ésos, puestos sobre las fichas de feria y de stand,
 * hacían que una dirección que no existe respondiera 200 (ver
 * `esqueleto-grilla.tsx`).
 *
 * Arranca con el click en un link del sitio que lleva a otra dirección, y
 * termina cuando cambian la ruta o los parámetros. Sólo se ve si tarda más
 * que `DEMORA_MS`: lo que carga enseguida no la necesita, y un destello en
 * cada click sería ruido.
 *
 * Un link que a veces no navega —porque su click hace otra cosa, como abrir
 * el chat de Migue— lleva `data-sin-barra`: si no, la barra se quedaba
 * esperando una página que no iba a llegar.
 */

const DEMORA_MS = 150;
/** Si en este tiempo no llegó, algo salió mal: se saca en vez de quedar trabada. */
const TOPE_MS = 10_000;

type Estado =
  | { fase: "quieta" }
  | { fase: "cargando"; progreso: number }
  | { fase: "terminando" };

/** El link al que lleva el click, si es una navegación del sitio. */
function destinoDelClick(evento: MouseEvent): URL | null {
  if (
    evento.defaultPrevented ||
    evento.button !== 0 ||
    evento.metaKey ||
    evento.ctrlKey ||
    evento.shiftKey ||
    evento.altKey
  ) {
    return null;
  }
  const enlace = (evento.target as Element | null)?.closest?.("a[href]");
  if (!(enlace instanceof HTMLAnchorElement)) return null;
  if (enlace.closest("[data-sin-barra]")) return null;
  if (enlace.target && enlace.target !== "_self") return null;
  if (enlace.hasAttribute("download")) return null;

  const destino = new URL(enlace.href, window.location.href);
  if (destino.origin !== window.location.origin) return null;

  // Lo mismo que ya se ve, o un ancla de esta página: no hay nada que cargar.
  const actual = new URL(window.location.href);
  if (
    destino.pathname === actual.pathname &&
    destino.search === actual.search
  ) {
    return null;
  }
  return destino;
}

function Barra() {
  const ruta = usePathname();
  const parametros = useSearchParams().toString();
  const [estado, setEstado] = useState<Estado>({ fase: "quieta" });
  const temporizadores = useRef<number[]>([]);

  function limpiar(): void {
    for (const id of temporizadores.current) window.clearTimeout(id);
    temporizadores.current = [];
  }

  // El click que arranca la carga. En captura, antes que el `Link` de Next,
  // que cancela el evento para navegar sin recargar.
  useEffect(() => {
    function alClickear(evento: MouseEvent): void {
      if (!destinoDelClick(evento)) return;
      limpiar();
      temporizadores.current.push(
        window.setTimeout(
          () => setEstado({ fase: "cargando", progreso: 0.15 }),
          DEMORA_MS,
        ),
        window.setTimeout(() => setEstado({ fase: "quieta" }), TOPE_MS),
      );
    }
    // Un link que sale del sitio —el ingreso con CiDiTuc— deja la barra
    // cargando, y con «atrás» el navegador puede devolver la página tal cual
    // estaba, barra incluida. Ahí arranca de nuevo quieta.
    function alVolver(evento: PageTransitionEvent): void {
      if (!evento.persisted) return;
      limpiar();
      setEstado({ fase: "quieta" });
    }
    document.addEventListener("click", alClickear, true);
    window.addEventListener("pageshow", alVolver);
    return () => {
      document.removeEventListener("click", alClickear, true);
      window.removeEventListener("pageshow", alVolver);
    };
  }, []);

  // Mientras carga avanza cada vez más despacio, sin llegar nunca al final:
  // no se sabe cuánto falta.
  const cargando = estado.fase === "cargando";
  useEffect(() => {
    if (!cargando) return;
    const id = window.setInterval(() => {
      setEstado((actual) =>
        actual.fase === "cargando"
          ? {
              fase: "cargando",
              progreso: actual.progreso + (0.9 - actual.progreso) * 0.12,
            }
          : actual,
      );
    }, 250);
    return () => window.clearInterval(id);
  }, [cargando]);

  // Llegó la página: se completa y se desvanece.
  useEffect(() => {
    limpiar();
    setEstado((actual) =>
      actual.fase === "cargando" ? { fase: "terminando" } : { fase: "quieta" },
    );
    temporizadores.current.push(
      window.setTimeout(() => setEstado({ fase: "quieta" }), 450),
    );
  }, [ruta, parametros]);

  useEffect(() => limpiar, []);

  const progreso =
    estado.fase === "cargando"
      ? estado.progreso
      : estado.fase === "terminando"
        ? 1
        : 0;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px]"
    >
      <div
        className="paleta-original h-full origin-left bg-gradient-to-r from-municipal-500 to-celeste-400 shadow-[0_0_8px_rgb(5_103_242/0.5)] transition-[transform,opacity] duration-200 ease-aparecer"
        style={{
          transform: `scaleX(${progreso})`,
          opacity: estado.fase === "cargando" ? 1 : 0,
          // Al terminar, primero llega al final y después se desvanece.
          transitionDelay: estado.fase === "terminando" ? "0ms, 200ms" : "0ms",
        }}
      />
    </div>
  );
}

/**
 * `useSearchParams` sin `Suspense` haría que toda página que lo tenga arriba
 * se dibuje sólo en el navegador. Con el límite acá, la barra se queda afuera
 * de eso y el resto de la página no se entera.
 */
export function BarraDeNavegacion() {
  return (
    <Suspense fallback={null}>
      <Barra />
    </Suspense>
  );
}
