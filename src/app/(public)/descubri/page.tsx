import type { Metadata } from "next";

import { FeedDescubri } from "@/components/public/feed-descubri";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoEtiqueta } from "@/components/ui/iconos";
import {
  POR_TANDA,
  productosDeDescubri,
  semillaDeHoy,
} from "@/lib/descubri-datos";

export const metadata: Metadata = {
  title: "Descubrí",
  description:
    "Los productos de los emprendedores de las ferias municipales de San Miguel de Tucumán, uno por uno. Si algo te gusta, le escribís por WhatsApp.",
};

/**
 * «Descubrí»: todos los productos, mezclados, uno por pantalla (pedido del
 * 16/12/2026). Qué entra y en qué orden, en `src/lib/descubri-datos.ts`;
 * cómo se ve, en `FeedDescubri`.
 *
 * La página manda sólo la primera tanda y el total; el resto lo pide el feed
 * a medida que el vecino baja (`masDeDescubri`). Con los casi doscientos
 * productos en una sola respuesta la página pesaba 2,3 MB y tardaba 1,3 s
 * en llegar, contra menos de medio segundo de las demás (visto el
 * 16/12/2026).
 */
export default async function PaginaDescubri() {
  const semilla = semillaDeHoy();
  const productos = await productosDeDescubri(semilla);

  if (productos.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <EstadoVacio
          icono={IconoEtiqueta}
          titulo="Todavía no hay productos para mostrar"
          descripcion="Los emprendedores están cargando sus catálogos. Mientras tanto, podés recorrer las ferias."
        />
      </div>
    );
  }

  return (
    <FeedDescubri
      inicial={productos.slice(0, POR_TANDA)}
      total={productos.length}
      semilla={semilla}
    />
  );
}
