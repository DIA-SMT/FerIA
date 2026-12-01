import Link from "next/link";

import {
  Tarjeta,
  TarjetaCuerpo,
  TarjetaEncabezado,
} from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import type { GananciaDelPeriodo } from "@/lib/ganancia";
import { plata, RUTAS_LIBROS, unidades } from "@/lib/libros";

/** Cuántos productos se muestran: los que más dejan y los que pierden. */
const PRODUCTOS_A_MOSTRAR = 5;
/** Cuántos productos sin costo se nombran, con su enlace a la ficha. */
const FALTANTES_A_MOSTRAR = 3;

const enlace =
  "font-medium text-municipal-600 underline-offset-2 hover:text-municipal-700 hover:underline";

/** A su ficha, si ya tiene una sin terminar; si no, a armarla. */
function rutaDeLaFicha(
  productoId: string,
  fichas: Readonly<Record<string, string>>,
): string {
  const ficha = fichas[productoId];
  return ficha
    ? `/mi-stand/costos/${encodeURIComponent(ficha)}`
    : `/mi-stand/costos/nueva?producto=${encodeURIComponent(productoId)}`;
}

/**
 * «¿Cuánto ganaste?» del Resumen de «Mis libros»: lo vendido en el mes menos
 * lo que cuesta, con el costo que ya cargó en sus fichas de «Precios y
 * costos» o en las entradas de mercadería (ver `src/lib/ganancia.ts`).
 *
 * Si nada de lo vendido tiene costo, no muestra un cero que parezca una
 * ganancia nula: le dice qué falta y dónde cargarlo.
 */
export function GananciaDelMes({
  ganancia,
  mes,
  fichas,
}: {
  ganancia: GananciaDelPeriodo;
  mes: string;
  /** Las fichas que ya tiene, por producto: el id de cada una. */
  fichas: Readonly<Record<string, string>>;
}) {
  const sinNadaConCosto = ganancia.productos.length === 0;
  const pierde = ganancia.ganancia < 0;

  // Los que más dejan y, si alguno pierde y no entró, también ése: es lo
  // primero que tiene que saber.
  const mostrados = ganancia.productos.slice(0, PRODUCTOS_A_MOSTRAR);
  for (const producto of ganancia.productos.slice(PRODUCTOS_A_MOSTRAR)) {
    if (producto.ganancia < 0) mostrados.push(producto);
  }

  return (
    <Tarjeta>
      <TarjetaEncabezado
        titulo="¿Cuánto ganaste?"
        descripcion={`En ${mes}, con lo que te cuesta hoy cada producto.`}
      />
      <TarjetaCuerpo className="space-y-5">
        {sinNadaConCosto ? (
          <p className="text-sm text-slate-600">
            Para saber cuánto te queda, falta el costo de lo que vendiste. Armá
            la ficha de cada producto en{" "}
            <Link href="/mi-stand/costos" className={enlace}>
              Precios y costos
            </Link>
            , o cargá lo que pagaste cuando entra mercadería, en{" "}
            <Link href={RUTAS_LIBROS.stock} className={enlace}>
              Stock
            </Link>
            .
          </p>
        ) : (
          <>
            <div>
              <p className="text-sm font-medium text-slate-500">
                {pierde ? "Perdiste" : "Te quedaron"}
              </p>
              <p
                className={cn(
                  "mt-1 text-3xl font-bold tracking-tight tabular-nums",
                  pierde ? "text-red-700" : "text-emerald-700",
                )}
              >
                {plata(Math.abs(ganancia.ganancia))}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Vendiste {plata(ganancia.vendido)} y hacerlo te costó{" "}
                {plata(ganancia.costo)}.
                {ganancia.dePorCien !== null &&
                  (ganancia.dePorCien >= 0
                    ? ` De cada $100 que vendés, te quedan $${ganancia.dePorCien}.`
                    : ` De cada $100 que vendés, perdés $${-ganancia.dePorCien}.`)}
              </p>
            </div>

            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {mostrados.map((producto) => (
                <li
                  key={producto.productoId}
                  className="flex items-start justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {producto.nombre}
                    </p>
                    <p className="text-xs text-slate-500">
                      {unidades(producto.unidades)} ·{" "}
                      {producto.porUnidad >= 0
                        ? `deja ${plata(producto.porUnidad)} cada una`
                        : `pierde ${plata(-producto.porUnidad)} cada una`}{" "}
                      ·{" "}
                      {producto.origen === "ficha"
                        ? "costo de tu ficha"
                        : "costo de tu última compra"}
                    </p>
                    {producto.ganancia < 0 && (
                      <p className="mt-0.5 text-xs font-medium text-red-700">
                        Lo vendés por debajo de lo que te cuesta.
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-sm font-semibold tabular-nums",
                      producto.ganancia < 0 ? "text-red-700" : "text-slate-900",
                    )}
                  >
                    {producto.ganancia < 0 ? "−" : ""}
                    {plata(Math.abs(producto.ganancia))}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        {ganancia.sinCosto.total > 0 && (
          <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
            <p>
              {sinNadaConCosto
                ? `Vendiste ${plata(ganancia.sinCosto.total)} sin costo cargado.`
                : `De ${plata(ganancia.sinCosto.total)} vendidos no sabemos el costo, así que no entran en la cuenta.`}
              {ganancia.sinCosto.productos.length === 0 &&
                " Son ventas escritas a mano o de productos que ya no están."}
            </p>
            {ganancia.sinCosto.productos.length > 0 && (
              <ul className="mt-2 space-y-1">
                {ganancia.sinCosto.productos
                  .slice(0, FALTANTES_A_MOSTRAR)
                  .map((producto) => (
                    <li key={producto.productoId}>
                      <Link
                        href={rutaDeLaFicha(producto.productoId, fichas)}
                        className={enlace}
                      >
                        {fichas[producto.productoId] ? "Completar" : "Armar"} la
                        ficha de {producto.nombre}
                      </Link>{" "}
                      <span className="text-slate-500">
                        ({plata(producto.total)} vendidos)
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}

        {!sinNadaConCosto && (
          <p className="text-xs text-slate-500">
            Es una estimación con el costo de hoy. Si en la ficha cargaste tu
            hora de trabajo, ya está descontada: esto es lo que te queda además.
          </p>
        )}
      </TarjetaCuerpo>
    </Tarjeta>
  );
}
