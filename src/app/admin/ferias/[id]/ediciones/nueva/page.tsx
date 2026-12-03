import { notFound } from "next/navigation";

import { crearEdicion } from "@/actions/ediciones";
import { EncabezadoPagina } from "@/components/admin/encabezado-pagina";
import { FormularioEdicion } from "@/components/admin/formulario-edicion";
import { prisma } from "@/lib/db";
import { hayCanon } from "@/lib/modulo-canon";

export const metadata = { title: "Cargar fecha" };

export default async function PaginaCargarFecha({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const feria = await prisma.feria.findUnique({
    where: { id },
    select: { id: true, nombre: true, direccion: true },
  });

  if (!feria) notFound();

  return (
    <div className="max-w-3xl">
      <EncabezadoPagina
        titulo="Cargar fecha"
        descripcion={`Una fecha nueva de ${feria.nombre}.`}
        migas={[
          { href: "/admin/ferias", texto: "Ferias" },
          { href: `/admin/ferias/${feria.id}`, texto: feria.nombre },
          { texto: "Cargar fecha" },
        ]}
      />
      <FormularioEdicion
        accion={crearEdicion}
        feriaId={feria.id}
        direccionFeria={feria.direccion}
        mostrarCanon={hayCanon()}
      />
    </div>
  );
}
