import Link from "next/link";
import { notFound } from "next/navigation";

import { Alerta } from "@/components/ui/alerta";
import { AvisoDeLlegada } from "@/components/ui/aviso-flotante";
import { Badge } from "@/components/ui/badge";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoCaja, IconoChevronIzquierda } from "@/components/ui/iconos";
import {
  Tarjeta,
  TarjetaCuerpo,
  TarjetaEncabezado,
} from "@/components/ui/tarjeta";
import {
  FormularioEmpezarControl,
  MovimientoDeStock,
} from "@/components/vendedor/libros/formularios-stock";
import { cn } from "@/lib/cn";
import { prisma } from "@/lib/db";
import { aNumero, formatearFechaHora } from "@/lib/format";
import {
  conSigno,
  costoUnitario,
  plata,
  RUTAS_LIBROS,
  TIPOS_DE_MOVIMIENTO,
} from "@/lib/libros";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Stock" };

/** Cuántos movimientos se muestran: los últimos, que son los que se miran. */
const MOVIMIENTOS_EN_PANTALLA = 100;

/** El stock de un producto: el número, cómo moverlo y su historial. */
export default async function PaginaStockDelProducto({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ empezado?: string }>;
}) {
  const { vendedor } = await requerirVendedorAprobado();
  const { id } = await params;
  const { empezado } = await searchParams;

  // Por id **y** por dueño: el de otro emprendimiento, para esta página, no
  // existe.
  const producto = await prisma.producto.findFirst({
    where: { id, vendedorId: vendedor.id, borrador: false },
    select: {
      id: true,
      nombre: true,
      tipo: true,
      stock: true,
      disponible: true,
    },
  });
  if (!producto) notFound();
  // Un servicio no se cuenta en unidades (la lista de Stock ni lo muestra):
  // si llega acá por un enlace viejo, no se le ofrece empezar a controlarlo.
  const servicioSinControl =
    producto.tipo === "SERVICIO" && producto.stock === null;

  const [movimientos, proveedores] = await Promise.all([
    prisma.movimientoStock.findMany({
      where: { productoId: producto.id, vendedorId: vendedor.id },
      orderBy: { creadoEn: "desc" },
      take: MOVIMIENTOS_EN_PANTALLA,
      select: {
        id: true,
        tipo: true,
        cantidad: true,
        stockResultante: true,
        costo: true,
        nota: true,
        creadoEn: true,
        proveedor: { select: { nombre: true } },
      },
    }),
    prisma.proveedor.findMany({
      where: { vendedorId: vendedor.id },
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      {empezado && (
        <AvisoDeLlegada
          mensaje="Listo: desde ahora las ventas descuentan del stock de este producto."
          parametro="empezado"
        />
      )}

      <div>
        <Link
          href={RUTAS_LIBROS.stock}
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <IconoChevronIzquierda className="size-4" />
          Stock
        </Link>
        <div className="mt-2 flex items-start justify-between gap-4">
          <h2 className="min-w-0 text-xl font-semibold text-slate-900">
            {producto.nombre}
          </h2>
          {producto.stock === null ? (
            <Badge tamanio="sm">Sin control de stock</Badge>
          ) : (
            <div className="shrink-0 text-right">
              <p className="text-3xl leading-none font-bold text-slate-900 tabular-nums">
                {producto.stock}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {producto.stock === 1 ? "unidad" : "unidades"}
              </p>
            </div>
          )}
        </div>
      </div>

      {producto.stock === 0 && (
        <Alerta tipo="advertencia">
          Tu vidriera lo muestra «Sin stock». Cuando entre mercadería, cargala
          acá y vuelve a estar disponible.
        </Alerta>
      )}
      {!producto.disponible && !servicioSinControl && (
        <Alerta tipo="info">
          Lo tenés marcado como no disponible: tu vidriera lo muestra «Sin
          stock» aunque acá figuren unidades. Eso se cambia desde tu catálogo.
        </Alerta>
      )}

      <Tarjeta>
        {servicioSinControl ? (
          <TarjetaCuerpo>
            <p className="text-sm text-slate-600">
              Es un servicio: no se cuenta en unidades, así que no lleva stock.
              Sus ventas se registran igual en Ventas.
            </p>
          </TarjetaCuerpo>
        ) : producto.stock === null ? (
          <>
            <TarjetaEncabezado
              titulo="Empezar a controlar el stock"
              descripcion="Desde ese momento, cada venta que registres de este producto descuenta del stock, y cuando llegue a 0 tu vidriera lo va a mostrar «Sin stock»."
            />
            <TarjetaCuerpo>
              <FormularioEmpezarControl productoId={producto.id} />
            </TarjetaCuerpo>
          </>
        ) : (
          <TarjetaCuerpo>
            <MovimientoDeStock
              productoId={producto.id}
              stock={producto.stock}
              proveedores={proveedores}
            />
          </TarjetaCuerpo>
        )}
      </Tarjeta>

      <Tarjeta>
        <TarjetaEncabezado
          titulo="Historial"
          descripcion="Lo que se movió desde Mis libros. Si cambiás la cantidad desde la ficha del producto, eso no queda acá."
        />
        {movimientos.length === 0 ? (
          <TarjetaCuerpo>
            <EstadoVacio
              icono={IconoCaja}
              titulo="Sin movimientos todavía"
              descripcion="Las entradas, los ajustes y las ventas de este producto van a aparecer acá."
            />
          </TarjetaCuerpo>
        ) : (
          <ul className="divide-y divide-slate-100">
            {movimientos.map((movimiento) => {
              const costo =
                movimiento.costo === null ? null : aNumero(movimiento.costo);
              const porUnidad = costoUnitario(costo, movimiento.cantidad);
              const detalles = [
                movimiento.proveedor?.nombre,
                costo !== null
                  ? `Costo ${plata(costo)}${porUnidad !== null && movimiento.cantidad > 1 ? ` (${plata(porUnidad)} c/u)` : ""}`
                  : null,
              ].filter(Boolean);

              return (
                <li
                  key={movimiento.id}
                  className="flex items-start gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">
                      {TIPOS_DE_MOVIMIENTO[movimiento.tipo]}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatearFechaHora(movimiento.creadoEn)}
                    </p>
                    {detalles.length > 0 && (
                      <p className="mt-0.5 text-sm text-slate-600">
                        {detalles.join(" · ")}
                      </p>
                    )}
                    {movimiento.nota && (
                      <p className="mt-0.5 text-sm text-slate-600 italic">
                        {movimiento.nota}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={cn(
                        "font-semibold tabular-nums",
                        movimiento.tipo === "INICIO"
                          ? "text-slate-900"
                          : movimiento.cantidad > 0
                            ? "text-emerald-700"
                            : movimiento.cantidad < 0
                              ? "text-red-700"
                              : "text-slate-500",
                      )}
                    >
                      {movimiento.tipo === "INICIO"
                        ? movimiento.cantidad
                        : conSigno(movimiento.cantidad)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Quedan {movimiento.stockResultante}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}
