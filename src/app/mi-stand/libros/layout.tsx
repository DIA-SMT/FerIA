import type { ReactNode } from "react";

import { TransicionDePagina } from "@/components/ui/transicion-de-pagina";
import { NavegacionLibros } from "@/components/vendedor/libros/navegacion-libros";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = {
  title: { default: "Mis libros", template: "%s · Mis libros" },
};

/**
 * «Mis libros»: el cuaderno privado del emprendimiento, con sus ventas, su
 * stock y sus proveedores. Lo ve sólo el emprendedor: ni la Dirección ni
 * nadie más. Cada página vuelve a pedir la sesión, porque un layout no
 * protege por sí solo a las páginas que envuelve.
 */
export default async function LayoutMisLibros({
  children,
}: {
  children: ReactNode;
}) {
  await requerirVendedorAprobado();

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Mis libros
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Tus ventas, tu stock y tus proveedores, al día. Lo ves sólo vos.
        </p>
      </header>

      <div className="mb-6">
        <NavegacionLibros />
      </div>

      <TransicionDePagina interna>{children}</TransicionDePagina>
    </div>
  );
}
