"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * Secciones con un layout propio adentro: al moverse entre sus páginas, la
 * transición es la de su layout (que tiene la suya) y no la de afuera. Si no,
 * cada cambio de pestaña de «Mis libros» volvía a animar el título y las
 * pestañas, que no cambiaron.
 */
const CON_LAYOUT_PROPIO = ["/mi-stand/libros"];

function claveDe(ruta: string, interna: boolean): string {
  if (interna) return ruta;
  const seccion = CON_LAYOUT_PROPIO.find(
    (prefijo) => ruta === prefijo || ruta.startsWith(`${prefijo}/`),
  );
  return seccion ?? ruta;
}

/**
 * La página nueva entra subiendo apenas, al navegar dentro del sitio
 * (pedido del 3/12/2026: que cambiar de página se sienta fluido).
 *
 * Se vuelve a montar al cambiar la ruta y no los parámetros: abrir la ficha de
 * un producto (`?producto=`) o filtrar el catálogo no anima la página entera.
 * En la primera carga no se anima: el contenido ya está, y esconderlo para
 * mostrarlo de nuevo sólo demoraría lo primero que se ve.
 *
 * No anima la salida de la página anterior: para eso Next tiene las View
 * Transitions, pero en Next 15 piden pasar toda la aplicación a la versión
 * experimental de React.
 */
export function TransicionDePagina({
  children,
  interna = false,
  className,
}: {
  children: ReactNode;
  /**
   * La del layout de una sección de `CON_LAYOUT_PROPIO`: ahí anima cada
   * página, aunque sea de la misma sección.
   */
  interna?: boolean;
  className?: string;
}) {
  const ruta = usePathname();
  const clave = claveDe(ruta, interna);

  // Si ya hubo una navegación: se ajusta mientras se dibuja, así el primer
  // cuadro de la página nueva ya sale con la animación.
  const [anterior, setAnterior] = useState(clave);
  const [navego, setNavego] = useState(false);
  if (anterior !== clave) {
    setAnterior(clave);
    setNavego(true);
  }

  return (
    <div key={clave} className={cn(navego && "animar-pagina", className)}>
      {children}
    </div>
  );
}
