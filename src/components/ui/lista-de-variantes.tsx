import { cn } from "@/lib/cn";
import {
  VALORES_A_LA_VISTA,
  type VarianteDelProducto,
} from "@/lib/variantes-del-producto";

/**
 * Las variantes de un producto, para mirar (ver
 * `src/lib/variantes-del-producto.ts`). Es lo que ve el dueño en «Mi stand»:
 * las mismas que el vecino elige, sin botones, porque él no consulta. Una
 * línea por variante, con su nombre; pasados los primeros valores, «+N»,
 * salvo con `todos`: en la ficha, que es donde se ve el producto entero.
 */
export function ListaDeVariantes({
  variantes,
  todos = false,
  className,
}: {
  variantes: VarianteDelProducto[];
  todos?: boolean;
  className?: string;
}) {
  if (variantes.length === 0) return null;
  return (
    <div className={cn("space-y-1.5", className)}>
      {variantes.map(({ nombre, valores }, indice) => {
        const aLaVista = todos ? valores : valores.slice(0, VALORES_A_LA_VISTA);
        const resto = valores.length - aLaVista.length;
        const titulo = nombre || "Para elegir";
        return (
          <div
            key={nombre || indice}
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="text-xs font-medium text-slate-500">{titulo}</span>
            <ul aria-label={titulo} className="contents">
              {aLaVista.map((valor) => (
                <li
                  key={valor}
                  className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-600"
                >
                  {valor}
                </li>
              ))}
              {resto > 0 && (
                <li className="px-1 py-0.5 text-xs text-slate-500">+{resto}</li>
              )}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
