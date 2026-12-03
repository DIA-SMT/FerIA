import { cn } from "@/lib/cn";
import { OPCIONES_A_LA_VISTA } from "@/lib/opciones-producto";

/**
 * Las opciones de un producto, para mirar (ver `src/lib/opciones-producto.ts`).
 * Es lo que ve el dueño en «Mi stand»: las mismas que el vecino elige, sin
 * botones, porque él no consulta. Pasadas las primeras, «+N», salvo con
 * `todas`: en la ficha, que es donde se ve el producto entero.
 */
export function ListaDeOpciones({
  opciones,
  todas = false,
  className,
}: {
  opciones: string[];
  todas?: boolean;
  className?: string;
}) {
  if (opciones.length === 0) return null;
  const aLaVista = todas ? opciones : opciones.slice(0, OPCIONES_A_LA_VISTA);
  const resto = opciones.length - aLaVista.length;
  return (
    <ul
      aria-label="Para elegir"
      className={cn("flex flex-wrap gap-1.5", className)}
    >
      {aLaVista.map((opcion) => (
        <li
          key={opcion}
          className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-600"
        >
          {opcion}
        </li>
      ))}
      {resto > 0 && (
        <li className="px-1 py-0.5 text-xs text-slate-500">+{resto}</li>
      )}
    </ul>
  );
}
