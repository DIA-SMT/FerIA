"use server";

import { z } from "zod";

import { esCarta } from "@/lib/catalogo";
import { FERIANTES_VISIBLES } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { aNumero } from "@/lib/format";
import { MAXIMO_A_REVISAR, type ProductoRevisado } from "@/lib/lista";
import { hayPreciosPublicos } from "@/lib/marketplace";
import { hayUnidades } from "@/lib/pedidos";

const idsSchema = z
  .array(z.string().min(1).max(64))
  .min(1)
  .max(MAXIMO_A_REVISAR);

/**
 * Lo que hay hoy de los productos de «Tu lista» (ver `src/lib/lista.ts`). Se
 * pide al abrir el panel: la lista vive hasta dos horas en el navegador y en
 * ese rato el feriante puede cambiar un nombre, quedarse sin stock o sacar el
 * producto.
 *
 * Devuelve sólo lo que ya es público en el stand: productos publicados de
 * feriantes que se ven en el sitio, y el precio sólo donde el stand lo
 * muestra (con la misma regla que `PaginaStand`). Lo que no vuelve es lo que
 * ya no se ve, y la lista lo saca.
 *
 * Con una entrada que no cierra, tira: el panel deja la lista como estaba en
 * vez de vaciarla.
 */
export async function revisarLista(
  ids: readonly string[],
): Promise<ProductoRevisado[]> {
  const unicos = [...new Set(idsSchema.parse(ids))];

  const productos = await prisma.producto.findMany({
    where: {
      id: { in: unicos },
      publicado: true,
      vendedor: FERIANTES_VISIBLES,
    },
    select: {
      id: true,
      nombre: true,
      imagenes: true,
      precio: true,
      disponible: true,
      stock: true,
      vendedor: {
        select: {
          slug: true,
          emprendimiento: true,
          whatsapp: true,
          rubro: true,
          preciosEnLaCarta: true,
        },
      },
    },
  });

  const preciosPublicos = hayPreciosPublicos();
  return productos.map((producto) => {
    const { vendedor } = producto;
    const conPrecio =
      preciosPublicos || (esCarta(vendedor.rubro) && vendedor.preciosEnLaCarta);
    return {
      id: producto.id,
      nombre: producto.nombre,
      imagen: producto.imagenes[0] ?? null,
      precio:
        conPrecio && producto.precio !== null ? aNumero(producto.precio) : null,
      disponible: hayUnidades(producto),
      stand: {
        slug: vendedor.slug,
        emprendimiento: vendedor.emprendimiento,
        whatsapp: vendedor.whatsapp,
      },
    };
  });
}
