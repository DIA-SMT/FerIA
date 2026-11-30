import Link from "next/link";

import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoMas } from "@/components/ui/iconos";
import { Tarjeta } from "@/components/ui/tarjeta";
import { FilaDeVenta } from "@/components/vendedor/libros/fila-de-venta";
import { cn } from "@/lib/cn";
import { prisma } from "@/lib/db";
import { hoyEnZona } from "@/lib/format";
import {
  agruparPorDia,
  leerPeriodo,
  nombreDelDia,
  PERIODOS,
  plata,
  rangoDelPeriodo,
  resumirVentas,
  RUTAS_LIBROS,
  unidades,
  type Periodo,
} from "@/lib/libros";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Ventas" };

/**
 * Hasta cuántas ventas se dibujan. El total del período se suma con todas;
 * esto sólo evita una página eterna en el celular de un puesto que vende
 * mucho.
 */
const MAXIMO_EN_PANTALLA = 300;

/** Las ventas registradas, por período, con el total de cada día. */
export default async function PaginaVentas({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const { vendedor } = await requerirVendedorAprobado();
  const periodo = leerPeriodo((await searchParams).periodo);

  const hoy = hoyEnZona();
  const { desde, hasta } = rangoDelPeriodo(periodo, hoy);

  // Acotado por el período, que como mucho es un mes.
  const ventas = await prisma.venta.findMany({
    where: { vendedorId: vendedor.id, fecha: { gte: desde, lte: hasta } },
    orderBy: [{ fecha: "desc" }, { creadoEn: "desc" }],
    select: {
      id: true,
      fecha: true,
      descripcion: true,
      cantidad: true,
      precioUnitario: true,
      medioPago: true,
      nota: true,
    },
  });

  const resumen = resumirVentas(ventas);
  const dias = agruparPorDia(ventas.slice(0, MAXIMO_EN_PANTALLA));

  return (
    <div className="space-y-5">
      <BotonLink href={RUTAS_LIBROS.nuevaVenta} tamanio="lg" ancho>
        <IconoMas className="size-5" />
        Registrar venta
      </BotonLink>

      <nav aria-label="Período" className="flex gap-2 overflow-x-auto pb-1">
        {(Object.keys(PERIODOS) as Periodo[]).map((opcion) => (
          <Link
            key={opcion}
            href={
              opcion === "hoy"
                ? RUTAS_LIBROS.ventas
                : `${RUTAS_LIBROS.ventas}?periodo=${opcion}`
            }
            aria-current={opcion === periodo ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors",
              opcion === periodo
                ? "border-municipal-500 bg-municipal-50 text-municipal-800"
                : "border-slate-300 bg-superficie text-slate-600 hover:border-slate-400",
            )}
          >
            {PERIODOS[opcion]}
          </Link>
        ))}
      </nav>

      <div className="rounded-xl border border-slate-200 bg-superficie px-4 py-3 shadow-sm sm:px-5">
        <p className="text-sm text-slate-500">{PERIODOS[periodo]}</p>
        <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
          {plata(resumen.total)}
        </p>
        <p className="text-sm text-slate-600">
          {resumen.ventas} {resumen.ventas === 1 ? "venta" : "ventas"} ·{" "}
          {unidades(resumen.unidades)}
        </p>
      </div>

      {ventas.length === 0 ? (
        <EstadoVacio
          titulo={
            periodo === "hoy"
              ? "Hoy todavía no registraste ventas"
              : "No hay ventas en este período"
          }
          descripcion="Las ventas que registres van a aparecer acá, agrupadas por día."
        />
      ) : (
        <div className="space-y-5">
          {dias.map((dia) => (
            <section key={dia.fecha.toISOString()}>
              <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
                <h2 className="text-sm font-semibold text-slate-700">
                  {nombreDelDia(dia.fecha, hoy)}
                </h2>
                <p className="text-sm font-semibold text-slate-900 tabular-nums">
                  {plata(dia.total)}
                </p>
              </div>
              <Tarjeta>
                <ul className="divide-y divide-slate-100">
                  {dia.ventas.map((venta) => (
                    <FilaDeVenta key={venta.id} venta={venta} conBorrar />
                  ))}
                </ul>
              </Tarjeta>
            </section>
          ))}
          {ventas.length > MAXIMO_EN_PANTALLA && (
            <p className="text-center text-sm text-slate-500">
              Se muestran las {MAXIMO_EN_PANTALLA} más nuevas. El total de
              arriba las cuenta a todas.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
