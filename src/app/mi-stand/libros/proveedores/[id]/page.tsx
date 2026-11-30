import { notFound } from "next/navigation";

import { FormularioProveedor } from "@/components/vendedor/libros/formulario-proveedor";
import { prisma } from "@/lib/db";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Editar proveedor" };

export default async function PaginaEditarProveedor({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { vendedor } = await requerirVendedorAprobado();
  const { id } = await params;

  // Por id **y** por dueño: el proveedor de otro, para esta página, no existe.
  const proveedor = await prisma.proveedor.findFirst({
    where: { id, vendedorId: vendedor.id },
    select: {
      id: true,
      nombre: true,
      provee: true,
      telefono: true,
      email: true,
      notas: true,
    },
  });
  if (!proveedor) notFound();

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-slate-900">Editar proveedor</h2>
      <FormularioProveedor proveedor={proveedor} />
    </div>
  );
}
