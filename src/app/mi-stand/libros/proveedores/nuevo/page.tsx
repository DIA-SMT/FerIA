import { FormularioProveedor } from "@/components/vendedor/libros/formulario-proveedor";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Nuevo proveedor" };

export default async function PaginaNuevoProveedor() {
  await requerirVendedorAprobado();

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-slate-900">Nuevo proveedor</h2>
      <FormularioProveedor />
    </div>
  );
}
