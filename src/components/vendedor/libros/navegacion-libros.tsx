"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";
import { RUTAS_LIBROS } from "@/lib/libros";

const SECCIONES = [
  { href: RUTAS_LIBROS.resumen, texto: "Resumen" },
  { href: RUTAS_LIBROS.ventas, texto: "Ventas" },
  { href: RUTAS_LIBROS.stock, texto: "Stock" },
  { href: RUTAS_LIBROS.proveedores, texto: "Proveedores" },
] as const;

/**
 * Las cuatro partes de «Mis libros». Van en botones anchos y parejos, no en
 * pestañas finitas como las de arriba: esto se usa parado en la feria, con el
 * celular en una mano.
 */
export function NavegacionLibros() {
  const ruta = usePathname();

  return (
    <nav
      aria-label="Partes de Mis libros"
      className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1"
    >
      {SECCIONES.map((seccion) => {
        // «Resumen» es la raíz: sólo se marca en ella, no en todo lo de abajo.
        const activa =
          seccion.href === RUTAS_LIBROS.resumen
            ? ruta === seccion.href
            : ruta.startsWith(seccion.href);

        return (
          <Link
            key={seccion.href}
            href={seccion.href}
            aria-current={activa ? "page" : undefined}
            // `px-0.5` y `tracking-tight` en el celular: con cuatro por
            // renglón, «Proveedores» no entraba en un teléfono de 360 px.
            className={cn(
              "flex min-h-10 items-center justify-center rounded-lg px-0.5 text-center text-xs font-semibold tracking-tight transition-colors sm:px-1 sm:text-sm sm:tracking-normal",
              activa
                ? "bg-superficie text-municipal-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            {seccion.texto}
          </Link>
        );
      })}
    </nav>
  );
}
