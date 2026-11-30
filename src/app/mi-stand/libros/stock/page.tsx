import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoCaja, IconoChevronDerecha } from "@/components/ui/iconos";
import { Tarjeta, TarjetaEncabezado } from "@/components/ui/tarjeta";
import { prisma } from "@/lib/db";
import { formatearFechaHora } from "@/lib/format";
import { RUTAS_LIBROS } from "@/lib/libros";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Stock" };

/**
 * Cuánto figura de cada producto. Arriba los que llevan control de stock, con
 * su número; abajo los que no, con el acceso para empezar a controlarlos.
 */
export default async function PaginaStock() {
  const { vendedor } = await requerirVendedorAprobado();

  const productos = await prisma.producto.findMany({
    where: { vendedorId: vendedor.id, borrador: false },
    orderBy: [{ orden: "asc" }, { nombre: "asc" }],
    select: {
      id: true,
      nombre: true,
      tipo: true,
      stock: true,
      movimientosDeStock: {
        orderBy: { creadoEn: "desc" },
        take: 1,
        select: { creadoEn: true },
      },
    },
  });

  const conControl = productos.filter((producto) => producto.stock !== null);
  // Un servicio no se cuenta en unidades: no se ofrece controlarlo.
  const sinControl = productos.filter(
    (producto) => producto.stock === null && producto.tipo === "PRODUCTO",
  );

  if (productos.length === 0) {
    return (
      <EstadoVacio
        icono={IconoCaja}
        titulo="Todavía no tenés productos en tu catálogo"
        descripcion="El stock se lleva por producto. Cargá los tuyos y volvé acá."
        accion={
          <BotonLink href="/mi-stand/productos/nuevo">
            Agregar producto
          </BotonLink>
        }
      />
    );
  }

  // Tiene catálogo, pero son todos servicios: decirle «no tenés productos»
  // sería falso.
  if (conControl.length === 0 && sinControl.length === 0) {
    return (
      <EstadoVacio
        icono={IconoCaja}
        titulo="Tu catálogo es de servicios"
        descripcion="Los servicios no se cuentan en unidades, así que no llevan stock. Si sumás productos, acá vas a poder controlar cuántos te quedan."
      />
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        Cada venta que registrás descuenta del stock. Cuando un producto llega a
        0, tu vidriera lo muestra «Sin stock».
      </p>

      {conControl.length > 0 && (
        <Tarjeta>
          <TarjetaEncabezado
            titulo="Con control de stock"
            descripcion="Tocá uno para cargar lo que entró, corregir el número o ver su historial."
          />
          <ul className="divide-y divide-slate-100">
            {conControl.map((producto) => {
              const ultimo = producto.movimientosDeStock[0];
              return (
                <li key={producto.id}>
                  <Link
                    href={`${RUTAS_LIBROS.stock}/${producto.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900">
                        {producto.nombre}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ultimo
                          ? `Último movimiento: ${formatearFechaHora(ultimo.creadoEn)}`
                          : "Sin movimientos cargados acá"}
                      </p>
                    </div>
                    {producto.stock === 0 ? (
                      <Badge tono="rojo" tamanio="sm">
                        Sin stock
                      </Badge>
                    ) : (
                      <span className="text-xl font-bold text-slate-900 tabular-nums">
                        {producto.stock}
                      </span>
                    )}
                    <IconoChevronDerecha className="size-4 shrink-0 text-slate-400" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Tarjeta>
      )}

      {sinControl.length > 0 && (
        <Tarjeta>
          <TarjetaEncabezado
            titulo="Sin control de stock"
            descripcion="Lo normal en lo que hacés a pedido. Si querés que las ventas lo descuenten, empezá a controlarlo."
          />
          <ul className="divide-y divide-slate-100">
            {sinControl.map((producto) => (
              <li key={producto.id}>
                <Link
                  href={`${RUTAS_LIBROS.stock}/${producto.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 sm:px-5"
                >
                  <p className="min-w-0 flex-1 truncate text-slate-700">
                    {producto.nombre}
                  </p>
                  <span className="shrink-0 text-sm font-medium text-municipal-700">
                    Controlar stock
                  </span>
                  <IconoChevronDerecha className="size-4 shrink-0 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </div>
  );
}
