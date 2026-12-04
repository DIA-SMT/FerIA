/**
 * La foto del producto que vuela hasta la bolsa de «Tu lista» al agregarlo
 * (pedido del 4/12/2026): sale de donde está la foto, sube en curva, se achica
 * y entra en la bolsa, que se sacude. Recién ahí el número suma uno (ver
 * `enVuelo`, en `estado-lista.tsx`).
 *
 * Va con la Web Animations API sobre una copia de la foto puesta encima de
 * todo: la foto de verdad no se mueve, así que nada de la página corre de
 * lugar. La curva sale de animar la X y la Y en dos capas, con curvas de
 * velocidad distintas: primero sube y después va hacia la bolsa.
 *
 * Con «reducir movimiento» activado en el teléfono no vuela nada: cambia el
 * número y listo. Eso lo decide quien llama, con `movimientoReducido`.
 *
 * Toca el DOM: se usa sólo desde el navegador.
 */

const DURACION_MS = 650;

export function movimientoReducido(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function seVe(elemento: Element): boolean {
  const caja = elemento.getBoundingClientRect();
  return caja.width > 0 && caja.height > 0;
}

/**
 * La bolsa que se ve ahora: la de la ventana abierta de más arriba, si hay
 * una (la ficha del producto tapa el encabezado), o la del encabezado.
 */
export function destinoVisible(): HTMLElement | null {
  const abiertos = document.querySelectorAll("dialog[open]");
  const ambito: ParentNode = abiertos[abiertos.length - 1] ?? document;
  for (const candidato of ambito.querySelectorAll<HTMLElement>(
    "[data-destino-lista]",
  )) {
    if (seVe(candidato)) return candidato;
  }
  return null;
}

/**
 * La foto del producto que se está viendo: la más grande a la vista dentro
 * del producto (`data-producto`). En un carrusel hay varias montadas y una
 * sola a la vista; sin fotos, el relleno con el ícono.
 */
function fotoDelProducto(origen: Element): HTMLElement | null {
  const producto = origen.closest("[data-producto]");
  if (!producto) return null;
  const limite = producto.getBoundingClientRect();
  let mejor: HTMLElement | null = null;
  let mejorArea = 0;
  for (const candidato of producto.querySelectorAll<HTMLElement>(
    "img, [role=img]",
  )) {
    if (getComputedStyle(candidato).visibility === "hidden") continue;
    const caja = candidato.getBoundingClientRect();
    const ancho =
      Math.min(caja.right, limite.right, window.innerWidth) -
      Math.max(caja.left, limite.left, 0);
    const alto =
      Math.min(caja.bottom, limite.bottom, window.innerHeight) -
      Math.max(caja.top, limite.top, 0);
    const area = Math.max(ancho, 0) * Math.max(alto, 0);
    if (area > mejorArea) {
      mejor = candidato;
      mejorArea = area;
    }
  }
  return mejor;
}

/** La copia que vuela: la misma imagen, o el relleno tal cual. */
function copiaDe(foto: HTMLElement): HTMLElement {
  if (foto instanceof HTMLImageElement) {
    const copia = document.createElement("img");
    copia.src = foto.currentSrc || foto.src;
    copia.alt = "";
    copia.style.objectFit = "contain";
    return copia;
  }
  return foto.cloneNode(true) as HTMLElement;
}

/**
 * Hace volar la foto del producto de `origen` hasta `destino` y llama a
 * `alAterrizar` cuando llega. Si no hay foto, vuela el botón. Devuelve
 * `false` si no pudo arrancar, y ahí `alAterrizar` no se llama.
 */
export function volar(
  origen: Element,
  destino: HTMLElement,
  alAterrizar: () => void,
): boolean {
  if (!origen.isConnected || !destino.isConnected) return false;

  const foto = fotoDelProducto(origen);
  const desde = (foto ?? origen).getBoundingClientRect();
  const hasta = destino.getBoundingClientRect();
  if (desde.width === 0 || hasta.width === 0) return false;

  // Dentro de la ficha, que es un `<dialog>` en la capa de arriba de todo, la
  // copia va adentro: en el `body` quedaría debajo del velo.
  const contenedor = destino.closest("dialog[open]") ?? document.body;

  const capaX = document.createElement("div");
  capaX.setAttribute("aria-hidden", "true");
  Object.assign(capaX.style, {
    position: "fixed",
    left: `${desde.left}px`,
    top: `${desde.top}px`,
    width: `${desde.width}px`,
    height: `${desde.height}px`,
    zIndex: "2147483647",
    pointerEvents: "none",
    margin: "0",
  });
  const capaY = document.createElement("div");
  Object.assign(capaY.style, { width: "100%", height: "100%" });
  const copia = foto ? copiaDe(foto) : (origen.cloneNode(true) as HTMLElement);
  Object.assign(copia.style, {
    width: "100%",
    height: "100%",
    margin: "0",
    overflow: "hidden",
    borderRadius: `${Math.min(desde.width, desde.height) * 0.12}px`,
    background: "var(--color-superficie, #fff)",
    boxShadow: "0 12px 28px rgb(15 23 42 / 0.25)",
  });
  capaY.append(copia);
  capaX.append(capaY);
  contenedor.append(capaX);

  // De centro a centro.
  const dx = hasta.left + hasta.width / 2 - (desde.left + desde.width / 2);
  const dy = hasta.top + hasta.height / 2 - (desde.top + desde.height / 2);
  // Llega del tamaño de la mitad de la bolsa, más o menos.
  const escala = Math.min(1, (hasta.width * 0.55) / desde.width);

  const comun = { duration: DURACION_MS, fill: "forwards" as const };
  // Arranca despacio para los costados y rápido para arriba: la curva sube y
  // después entra en la bolsa.
  capaX.animate(
    [{ transform: "translateX(0)" }, { transform: `translateX(${dx}px)` }],
    { ...comun, easing: "cubic-bezier(0.55, 0, 0.85, 0.6)" },
  );
  capaY.animate(
    [{ transform: "translateY(0)" }, { transform: `translateY(${dy}px)` }],
    { ...comun, easing: "cubic-bezier(0.2, 0.65, 0.4, 1)" },
  );
  const achicarse = copia.animate(
    [
      { transform: "scale(1)", opacity: 1 },
      { transform: "scale(1.04)", opacity: 1, offset: 0.12 },
      { transform: `scale(${escala})`, opacity: 0.7 },
    ],
    { ...comun, easing: "cubic-bezier(0.45, 0, 0.7, 1)" },
  );

  let listo = false;
  const terminar = () => {
    if (listo) return;
    listo = true;
    capaX.remove();
    alAterrizar();
  };
  achicarse.finished.then(terminar, terminar);
  // Por si la pestaña queda en segundo plano y la animación no termina.
  window.setTimeout(terminar, DURACION_MS + 400);
  return true;
}

/** La bolsa se sacude al recibir el producto. */
export function sacudir(destino: HTMLElement): void {
  if (!destino.isConnected) return;
  destino.animate(
    [
      { transform: "none" },
      { transform: "scale(1.22) rotate(-10deg)", offset: 0.3 },
      { transform: "scale(0.94) rotate(6deg)", offset: 0.62 },
      { transform: "none" },
    ],
    { duration: 450, easing: "ease-out" },
  );
}
