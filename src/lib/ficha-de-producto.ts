/**
 * Qué ficha de producto está abierta en el stand, guardado en la URL:
 * `/stands/<slug>?producto=<id>`.
 *
 * Va en la URL por dos cosas (pedido del 3/12/2026):
 *
 *   · Cada producto tiene su link. El feriante lo comparte por WhatsApp o
 *     Instagram y el que lo abre cae en el stand con esa ficha abierta.
 *   · El «atrás» del celular cierra la ficha y deja al vecino en el stand. Sin
 *     una entrada en el historial, «atrás» lo sacaba del stand entero.
 *
 * Se abre con `history.pushState`, que Next sincroniza con `useSearchParams`
 * sin volver a pedir la página: abrir una ficha no va al servidor.
 *
 * Esto se usa sólo desde componentes de cliente: toca `window`.
 */

export const PARAMETRO_PRODUCTO = "producto";

/** En qué foto abre cada ficha: la que se estaba mirando en la tarjeta. */
const fotoAlAbrir = new Map<string, number>();

/**
 * Si la ficha abierta la abrió un toque en esta página. En ese caso cerrarla
 * es volver atrás en el historial; si se llegó con el link ya puesto, no hay
 * adónde volver dentro del stand y se saca el parámetro de la URL.
 */
let abiertaDesdeLaPagina = false;

/**
 * `history.back()` no es inmediato: la URL cambia recién con el `popstate`.
 * Mientras tanto la ficha sigue en la URL, y un segundo toque en «cerrar» la
 * sacaba de nuevo, pisando una entrada del historial.
 */
let volviendo = false;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    volviendo = false;
  });
}

export function abrirFicha(id: string, foto = 0): void {
  fotoAlAbrir.set(id, foto);
  const url = new URL(window.location.href);
  url.searchParams.set(PARAMETRO_PRODUCTO, id);
  window.history.pushState(null, "", url);
  abiertaDesdeLaPagina = true;
}

export function cerrarFicha(): void {
  if (volviendo || !fichaEnLaUrl()) return;
  if (abiertaDesdeLaPagina) {
    abiertaDesdeLaPagina = false;
    volviendo = true;
    window.history.back();
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.delete(PARAMETRO_PRODUCTO);
  window.history.replaceState(null, "", url);
}

/** La foto en la que abre la ficha de `id`; la primera si no se sabe. */
export function fotoInicial(id: string): number {
  return fotoAlAbrir.get(id) ?? 0;
}

/** El producto que dice la URL ahora mismo, sin esperar a React. */
function fichaEnLaUrl(): string | null {
  return new URLSearchParams(window.location.search).get(PARAMETRO_PRODUCTO);
}

/** El link de un producto, para compartir. */
export function linkDeProducto(origen: string, slug: string, id: string) {
  return `${origen}/stands/${slug}?${PARAMETRO_PRODUCTO}=${encodeURIComponent(id)}`;
}
