import Link from "next/link";
import type { ReactNode } from "react";

import { GraficoBarras } from "@/components/admin/graficos";
import { BotonLink, estilosBoton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoGrafico, IconoMas } from "@/components/ui/iconos";
import {
  Tarjeta,
  TarjetaCuerpo,
  TarjetaEncabezado,
} from "@/components/ui/tarjeta";
import { FilaDeVenta } from "@/components/vendedor/libros/fila-de-venta";
import { GananciaDelMes } from "@/components/vendedor/libros/ganancia-del-mes";
import { cn } from "@/lib/cn";
import { prisma } from "@/lib/db";
import { formatearNumero, hoyEnZona } from "@/lib/format";
import { costosPorProducto, gananciaDeVentas } from "@/lib/ganancia";
import {
  masVendido,
  plata,
  rangoDelPeriodo,
  resumirVentas,
  RUTAS_LIBROS,
  unidades,
  ventasPorDiaDeLaSemana,
} from "@/lib/libros";
import { requerirVendedorAprobado } from "@/lib/session";

const formateadorMes = new Intl.DateTimeFormat("es-AR", {
  month: "long",
  timeZone: "UTC",
});

/**
 * El tablero de «Mis libros»: cómo viene el mes, de un vistazo, y el botón
 * grande para registrar una venta, que es a lo que se entra en la feria.
 *
 * Las cuentas salen de `src/lib/libros.ts` sobre las ventas del mes: son las
 * de un solo emprendimiento, así que traerlas y sumarlas acá es más simple y
 * más claro que pedirle a la base cinco agregados distintos.
 */
export default async function PaginaResumenDeLibros() {
  const { vendedor } = await requerirVendedorAprobado();

  const hoy = hoyEnZona();
  const { desde, hasta } = rangoDelPeriodo("mes", hoy);

  const [delMes, ultimas, fichas, entradas] = await Promise.all([
    prisma.venta.findMany({
      where: { vendedorId: vendedor.id, fecha: { gte: desde, lte: hasta } },
      // De la más nueva a la más vieja: `masVendido` toma el nombre de la
      // primera, que así es el de hoy.
      orderBy: [{ fecha: "desc" }, { creadoEn: "desc" }],
      select: {
        fecha: true,
        productoId: true,
        descripcion: true,
        cantidad: true,
        precioUnitario: true,
      },
    }),
    prisma.venta.findMany({
      where: { vendedorId: vendedor.id },
      orderBy: [{ fecha: "desc" }, { creadoEn: "desc" }],
      take: 5,
      select: {
        id: true,
        fecha: true,
        descripcion: true,
        cantidad: true,
        precioUnitario: true,
        medioPago: true,
      },
    }),
    // Para «¿Cuánto ganaste?»: lo que ya sabe de lo que le cuesta cada cosa.
    // Son las de un solo emprendimiento, pocas filas.
    prisma.fichaDeCostos.findMany({
      where: { vendedorId: vendedor.id, productoId: { not: null } },
      select: { id: true, productoId: true, actualizadoEn: true, datos: true },
    }),
    prisma.movimientoStock.findMany({
      where: {
        vendedorId: vendedor.id,
        tipo: { in: ["PRODUCCION", "COMPRA"] },
        costo: { not: null },
      },
      select: {
        productoId: true,
        cantidad: true,
        costo: true,
        creadoEn: true,
      },
    }),
  ]);

  const mes = formateadorMes.format(hoy);
  const resumen = resumirVentas(delMes);
  const deHoy = resumirVentas(
    delMes.filter((venta) => venta.fecha.getTime() === hoy.getTime()),
  );
  const estrella = masVendido(delMes);
  const porDia = ventasPorDiaDeLaSemana(delMes);
  const ganancia = gananciaDeVentas(
    delMes,
    costosPorProducto(fichas, entradas),
  );
  const fichaDe = Object.fromEntries(
    fichas.flatMap((ficha) =>
      ficha.productoId ? [[ficha.productoId, ficha.id]] : [],
    ),
  );

  return (
    <div className="space-y-6">
      <Link
        href={RUTAS_LIBROS.nuevaVenta}
        className={cn(
          estilosBoton("primario", "lg", true),
          "h-auto flex-col gap-1 py-5",
        )}
      >
        <span className="flex items-center gap-2 text-lg font-semibold">
          <IconoMas className="size-6" />
          Registrar venta
        </span>
        <span className="text-sm font-normal opacity-90">
          {deHoy.ventas === 0
            ? "Hoy todavía no registraste ventas"
            : `Hoy llevás ${plata(deHoy.total)} en ${deHoy.ventas} ${deHoy.ventas === 1 ? "venta" : "ventas"}`}
        </span>
      </Link>

      <section aria-labelledby="titulo-mes">
        <h2
          id="titulo-mes"
          className="mb-3 text-sm font-semibold tracking-wide text-slate-500 uppercase"
        >
          En {mes}
        </h2>
        <dl className="grid grid-cols-2 gap-3">
          <Dato
            etiqueta="Vendiste"
            destacado
            detalle={
              hoy.getUTCDate() === 1
                ? "Hoy es el primer día"
                : `Del 1 al ${hoy.getUTCDate()}`
            }
          >
            {plata(resumen.total)}
          </Dato>
          <Dato etiqueta="Ventas" detalle={unidades(resumen.unidades)}>
            {formatearNumero(resumen.ventas)}
          </Dato>
          <Dato etiqueta="Ticket promedio" detalle="Lo que deja cada venta">
            {resumen.ventas > 0 ? plata(resumen.ticketPromedio) : "—"}
          </Dato>
          <Dato
            etiqueta="Lo más vendido"
            detalle={
              estrella
                ? `${unidades(estrella.unidades)} · ${plata(estrella.total)}`
                : "Todavía no hay ventas"
            }
            texto
          >
            {estrella ? estrella.nombre : "—"}
          </Dato>
        </dl>
      </section>

      {resumen.ventas > 0 && (
        <GananciaDelMes ganancia={ganancia} mes={mes} fichas={fichaDe} />
      )}

      <Tarjeta>
        <TarjetaEncabezado
          titulo="Por día de la semana"
          descripcion={`Cuánto vendiste cada día de la semana, en ${mes}.`}
        />
        <TarjetaCuerpo>
          {resumen.ventas === 0 ? (
            <EstadoVacio
              icono={IconoGrafico}
              titulo={`Todavía no hay ventas en ${mes}`}
              descripcion="Cuando registres ventas, acá vas a ver qué días te rinden más."
            />
          ) : (
            <GraficoBarras
              datos={porDia.map((dia) => ({
                etiqueta: dia.etiqueta,
                valor: dia.total,
                valorTexto: plata(dia.total),
              }))}
            />
          )}
        </TarjetaCuerpo>
      </Tarjeta>

      <Tarjeta>
        <TarjetaEncabezado
          titulo="Últimas ventas"
          accion={
            ultimas.length > 0 ? (
              <Link
                href={RUTAS_LIBROS.ventas}
                className={estilosBoton("fantasma", "sm")}
              >
                Ver todas
              </Link>
            ) : undefined
          }
        />
        {ultimas.length === 0 ? (
          <TarjetaCuerpo>
            <EstadoVacio
              titulo="Todavía no registraste ventas"
              descripcion="Cargalas en el momento, desde el celular: con un par de toques queda anotada."
              accion={
                <BotonLink href={RUTAS_LIBROS.nuevaVenta}>
                  Registrar la primera
                </BotonLink>
              }
            />
          </TarjetaCuerpo>
        ) : (
          <ul className="divide-y divide-slate-100">
            {ultimas.map((venta) => (
              <FilaDeVenta key={venta.id} venta={venta} conFecha />
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}

/**
 * Un número del mes. No es `TarjetaMetrica` del panel de la Dirección a
 * propósito: aquella lleva ícono y un número grande pensados para una
 * pantalla ancha, y de a dos por renglón en el celular «$ 150.000» se le salía
 * de la tarjeta. Esta es más chica y deja cortar el renglón.
 */
function Dato({
  etiqueta,
  detalle,
  destacado = false,
  texto = false,
  children,
}: {
  etiqueta: string;
  detalle: string;
  /** El total del mes, que es lo primero que se busca. */
  destacado?: boolean;
  /** Un nombre y no un número: más chico y hasta dos renglones. */
  texto?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border bg-superficie p-3 shadow-sm sm:p-4",
        destacado ? "border-municipal-200" : "border-slate-200",
      )}
    >
      <dt className="text-xs font-medium text-slate-500 sm:text-sm">
        {etiqueta}
      </dt>
      <dd
        className={cn(
          "mt-1 font-bold tracking-tight break-words text-slate-900",
          texto
            ? "line-clamp-2 text-base leading-snug sm:text-lg"
            : "text-xl tabular-nums sm:text-2xl",
        )}
      >
        {children}
      </dd>
      <dd className="mt-1 text-xs text-slate-500">{detalle}</dd>
    </div>
  );
}
