import { Tarjeta, TarjetaEncabezado } from "@/components/ui/tarjeta";
import { FilaDeVenta } from "@/components/vendedor/libros/fila-de-venta";
import { FormularioVenta } from "@/components/vendedor/libros/formulario-venta";
import { prisma } from "@/lib/db";
import { aNumero, aValorInputFecha, hoyEnZona } from "@/lib/format";
import { plata, resumirVentas } from "@/lib/libros";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Registrar venta" };

/**
 * Registrar una venta, con lo vendido hoy abajo: después de cada carga se ve
 * que quedó, y si se equivocó la borra ahí mismo.
 */
export default async function PaginaRegistrarVenta() {
  const { vendedor } = await requerirVendedorAprobado();
  const hoy = hoyEnZona();

  const [productos, deHoy] = await Promise.all([
    // Los borradores todavía no son parte del catálogo; lo que espera
    // revisión sí, y se puede vender en la feria aunque no se vea en la web.
    prisma.producto.findMany({
      where: { vendedorId: vendedor.id, borrador: false },
      orderBy: [{ orden: "asc" }, { nombre: "asc" }],
      select: { id: true, nombre: true, precio: true, stock: true },
    }),
    prisma.venta.findMany({
      where: { vendedorId: vendedor.id, fecha: hoy },
      orderBy: { creadoEn: "desc" },
      select: {
        id: true,
        fecha: true,
        descripcion: true,
        cantidad: true,
        precioUnitario: true,
        medioPago: true,
        nota: true,
      },
    }),
  ]);

  const resumen = resumirVentas(deHoy);

  return (
    <div className="space-y-6">
      <FormularioVenta
        hoy={aValorInputFecha(hoy)}
        productos={productos.map((producto) => ({
          id: producto.id,
          nombre: producto.nombre,
          precio: producto.precio === null ? null : aNumero(producto.precio),
          stock: producto.stock,
        }))}
      />

      {deHoy.length > 0 && (
        <Tarjeta>
          <TarjetaEncabezado
            titulo={`Hoy: ${plata(resumen.total)}`}
            descripcion={`${resumen.ventas} ${resumen.ventas === 1 ? "venta" : "ventas"}. Si cargaste algo mal, borralo y volvé a cargarlo.`}
          />
          <ul className="divide-y divide-slate-100">
            {deHoy.map((venta) => (
              <FilaDeVenta key={venta.id} venta={venta} conBorrar />
            ))}
          </ul>
        </Tarjeta>
      )}
    </div>
  );
}
