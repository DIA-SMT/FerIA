import type { Metadata } from "next";

import {
  FeedDescubri,
  type ProductoDelFeed,
} from "@/components/public/feed-descubri";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoEtiqueta } from "@/components/ui/iconos";
import { esCarta } from "@/lib/catalogo";
import { FERIANTES_VISIBLES } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { mezclarPorStand } from "@/lib/descubri";
import { aNumero, hoyEnZona } from "@/lib/format";
import { hayPreciosPublicos } from "@/lib/marketplace";
import { hayUnidades } from "@/lib/pedidos";

export const metadata: Metadata = {
  title: "Descubrí",
  description:
    "Los productos de los emprendedores de las ferias municipales de San Miguel de Tucumán, uno por uno. Si algo te gusta, le escribís por WhatsApp.",
};

/**
 * «Descubrí»: todos los productos, mezclados, uno por pantalla (pedido del
 * 16/12/2026). Lo que se ve y en qué orden se decide acá y en
 * `src/lib/descubri.ts`; cómo se ve, en `FeedDescubri`.
 *
 * Entra lo mismo que se ve en los stands —publicado, de un feriante que se ve
 * en el sitio— con tres filtros más, porque acá la foto es todo:
 *
 * · Con al menos una foto: una pantalla con el relleno del ícono no muestra
 *   nada.
 * · Con unidades: un «sin stock» a pantalla completa es una pantalla perdida.
 *   En el stand se siguen viendo, al final.
 * · Sin aviso de foto con texto (`src/lib/fotos-con-texto.ts`): un flyer a
 *   pantalla completa se ve mal, y que no aparezca acá es un motivo más para
 *   cambiar la foto.
 *
 * Son unos doscientos productos y bajan todos juntos: los datos de cada uno
 * son pocos (nombre, rutas, el stand) y las fotos bajan recién cuando se llega
 * a ellas. Si el catálogo crece a miles, esto se pagina.
 */
export default async function PaginaDescubri() {
  const filas = await prisma.producto.findMany({
    where: {
      publicado: true,
      borrador: false,
      disponible: true,
      bajaPorFoto: false,
      avisoFoto: null,
      imagenes: { isEmpty: false },
      vendedor: FERIANTES_VISIBLES,
    },
    select: {
      id: true,
      tipo: true,
      nombre: true,
      imagenes: true,
      precio: true,
      disponible: true,
      stock: true,
      vendedor: {
        select: {
          slug: true,
          emprendimiento: true,
          logo: true,
          whatsapp: true,
          rubro: true,
          preciosEnLaCarta: true,
        },
      },
    },
  });

  const preciosEnTodo = hayPreciosPublicos();

  const productos: ProductoDelFeed[] = filas
    .filter(hayUnidades)
    .map(({ vendedor, precio, disponible: _d, stock: _s, ...producto }) => {
      // El mismo criterio que el stand: si su stand no muestra precios, el
      // precio no sale del servidor.
      const conPrecio =
        preciosEnTodo || (esCarta(vendedor.rubro) && vendedor.preciosEnLaCarta);
      return {
        ...producto,
        precio: conPrecio && precio !== null ? aNumero(precio) : null,
        stand: {
          slug: vendedor.slug,
          emprendimiento: vendedor.emprendimiento,
          logo: vendedor.logo,
          whatsapp: vendedor.whatsapp,
        },
      };
    });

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

  // La semilla es el día en Tucumán: el orden se mantiene todo el día y
  // cambia a la medianoche.
  const mezclados = mezclarPorStand(
    productos,
    {
      standDe: (producto) => producto.stand.slug,
      idDe: (producto) => producto.id,
    },
    hoyEnZona().toISOString().slice(0, 10),
  );

  return <FeedDescubri productos={mezclados} />;
}
