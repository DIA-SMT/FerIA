import type { TipoDeOferta } from "@prisma/client";

import { esCarta } from "@/lib/catalogo";
import { FERIANTES_VISIBLES } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { mezclarPorStand } from "@/lib/descubri";
import { aNumero, hoyEnZona } from "@/lib/format";
import { hayPreciosPublicos } from "@/lib/marketplace";
import { hayUnidades } from "@/lib/pedidos";

/**
 * Lo que «Descubrí» lee de la base: qué productos entran y en qué orden. Lo
 * usan la página, que manda los primeros, y `masDeDescubri`, que manda los que
 * siguen a medida que el vecino baja.
 */

/** Un producto del feed, con lo justo para mostrarlo y consultarlo. */
export interface ProductoDelFeed {
  id: string;
  tipo: TipoDeOferta;
  nombre: string;
  /** Al menos una: el feed sólo trae productos con foto. */
  imagenes: string[];
  /** `null` si no tiene o si su stand no muestra precios. */
  precio: number | null;
  stand: {
    slug: string;
    emprendimiento: string;
    logo: string | null;
    whatsapp: string;
  };
}

/** Cuántos van en cada tanda: los de la página y los de cada pedido. */
export const POR_TANDA = 10;

/**
 * El día en Tucumán, `AAAA-MM-DD`: es la semilla del orden. Viaja del
 * servidor al navegador y vuelve en cada pedido, así que si el vecino cruza la
 * medianoche mirando, sigue con el orden con el que empezó.
 */
export function semillaDeHoy(): string {
  return hoyEnZona().toISOString().slice(0, 10);
}

export function esSemillaValida(semilla: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(semilla);
}

/**
 * La lista se arma una vez por minuto y se guarda: cada tanda que pide un
 * vecino al bajar no vuelve a leer los doscientos productos. Un producto nuevo
 * o uno que se quedó sin stock se nota, a lo sumo, un minuto después.
 */
const VIGENCIA_MS = 60_000;
let guardada: {
  semilla: string;
  hasta: number;
  lista: ProductoDelFeed[];
} | null = null;

/**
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
 * El orden lo decide `mezclarPorStand` (`src/lib/descubri.ts`).
 */
export async function productosDeDescubri(
  semilla: string,
  ahora = Date.now(),
): Promise<ProductoDelFeed[]> {
  if (guardada && guardada.semilla === semilla && guardada.hasta > ahora) {
    return guardada.lista;
  }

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
    .map(({ id, tipo, nombre, imagenes, precio, vendedor }) => {
      // El mismo criterio que el stand: si su stand no muestra precios, el
      // precio no sale del servidor.
      const conPrecio =
        preciosEnTodo || (esCarta(vendedor.rubro) && vendedor.preciosEnLaCarta);
      return {
        id,
        tipo,
        nombre,
        imagenes,
        precio: conPrecio && precio !== null ? aNumero(precio) : null,
        stand: {
          slug: vendedor.slug,
          emprendimiento: vendedor.emprendimiento,
          logo: vendedor.logo,
          whatsapp: vendedor.whatsapp,
        },
      };
    });

  const lista = mezclarPorStand(
    productos,
    {
      standDe: (producto) => producto.stand.slug,
      idDe: (producto) => producto.id,
    },
    semilla,
  );
  guardada = { semilla, hasta: ahora + VIGENCIA_MS, lista };
  return lista;
}
