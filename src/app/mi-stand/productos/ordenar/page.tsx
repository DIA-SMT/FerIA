import Link from "next/link";

import { estilosBoton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoFlechaIzquierda, IconoOrdenar } from "@/components/ui/iconos";
import {
  OrdenarCatalogo,
  type ItemParaOrdenar,
} from "@/components/vendedor/ordenar-catalogo";
import { esCarta, ORDEN_DEL_CATALOGO } from "@/lib/catalogo";
import { prisma } from "@/lib/db";
import { urlPublica } from "@/lib/media";
import { cambiosAbiertos, productoDelDueno } from "@/lib/revision";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Ordenar" };

/**
 * «Ordenar catálogo»: el feriante elige en qué orden se ve su catálogo, en
 * «Mi stand» y en la vidriera. No pasa por la revisión (ver `Producto.orden`).
 *
 * Están todos menos los borradores, que no los ve nadie más. Los nuevos que
 * esperan revisión sí, con su cartel: así quedan en su lugar el día que se
 * aprueban.
 */
export default async function PaginaOrdenarCatalogo() {
  const { vendedor } = await requerirVendedorAprobado();

  const [productos, cambios] = await Promise.all([
    prisma.producto.findMany({
      where: { vendedorId: vendedor.id, borrador: false },
      orderBy: ORDEN_DEL_CATALOGO,
      select: {
        id: true,
        tipo: true,
        seccion: true,
        nombre: true,
        descripcion: true,
        imagenes: true,
        disponible: true,
        destacado: true,
        publicado: true,
        precio: true,
        stock: true,
      },
    }),
    cambiosAbiertos(vendedor.id),
  ]);

  // Con nombre y fotos como los ve él: si cambió algo que espera revisión,
  // lo reconoce por lo que cambió.
  const items = productos.map((publicado): ItemParaOrdenar => {
    const { producto, revision } = productoDelDueno(publicado, cambios);
    const avisos: string[] = [];
    if (revision?.estado === "PENDIENTE") avisos.push("En revisión");
    if (revision?.estado === "RECHAZADO") avisos.push("No se aprobó");
    if (!producto.disponible) {
      avisos.push(producto.tipo === "SERVICIO" ? "No disponible" : "Sin stock");
    }
    return {
      id: producto.id,
      nombre: producto.nombre,
      foto: urlPublica(producto.imagenes[0]),
      tipo: producto.tipo,
      avisos,
      seccion: producto.seccion,
    };
  });
  const carta = esCarta(vendedor.rubro);

  return (
    <div className="max-w-3xl">
      <header className="mb-6">
        <Link
          href="/mi-stand#catalogo"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-municipal-700"
        >
          <IconoFlechaIzquierda className="size-4" />
          Volver a mi stand
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          {carta ? "Ordenar carta" : "Ordenar catálogo"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {carta
            ? "Así se ve tu carta, de arriba hacia abajo. Subí o bajá cada sección con las flechas de su título, y cada plato dentro de su sección. Se guarda solo y se ve enseguida, sin pasar por revisión. Lo agotado se muestra al final de su sección."
            : "Así se ve tu catálogo, de arriba hacia abajo, en tu stand y en tu vidriera. Movelo con las flechas: se guarda solo y se ve enseguida, sin pasar por revisión. Lo que esté sin stock se muestra al final hasta que vuelvas a tener."}
        </p>
      </header>

      {items.length < 2 ? (
        <EstadoVacio
          icono={IconoOrdenar}
          titulo="Todavía no hay nada que ordenar"
          descripcion={
            carta
              ? "Cuando tengas dos o más platos en tu carta, los vas a poder ordenar acá."
              : "Cuando tengas dos o más productos o servicios en tu catálogo, los vas a poder ordenar acá."
          }
          accion={
            <Link
              href="/mi-stand#catalogo"
              className={estilosBoton("contorno")}
            >
              Volver a mi stand
            </Link>
          }
        />
      ) : (
        <OrdenarCatalogo items={items} porSeccion={carta} />
      )}
    </div>
  );
}
