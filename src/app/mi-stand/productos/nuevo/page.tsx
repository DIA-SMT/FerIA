import { hayIAConfigurada } from "@/lib/ai";
import Link from "next/link";

import { crearProducto } from "@/actions/productos";
import {
  FormularioProducto,
  type ValoresProducto,
} from "@/components/vendedor/formulario-producto";
import { IconoFlechaIzquierda } from "@/components/ui/iconos";
import { PARAMETRO_BORRADOR } from "@/lib/borradores";
import { esCarta } from "@/lib/catalogo";
import { fotosIARestantes } from "@/lib/cupo-fotos-ia";
import { prisma } from "@/lib/db";
import { aNumero } from "@/lib/format";
import { hayPreciosPublicos } from "@/lib/marketplace";
import { requerirVendedorAprobado } from "@/lib/session";
import { leerVariantes } from "@/lib/variantes-del-producto";

export const metadata = { title: "Nuevo producto" };

/**
 * Hasta un minuto para esta ruta, por la mejora con IA.
 *
 * `maxDuration` es configuración de segmento de ruta, así que tiene que vivir
 * en la página y no en la acción: un archivo "use server" sólo puede exportar
 * funciones async. Y va acá y no en el layout porque Vercel la lee por ruta,
 * para dimensionar la función que la sirve.
 *
 * El número sale de lo medido: la llamada al modelo mide unos 11 segundos, más
 * el procesamiento con sharp y tres subidas a Storage. El límite por defecto de
 * una función de Vercel es de 10 segundos en el plan Hobby, así que sin esto la
 * foto con IA funciona en localhost y falla en el sitio publicado, que es la
 * peor forma de que falle.
 *
 * 60 es el techo del plan Hobby y entra cómodo en los de arriba, así que sirve
 * sin tener que saber en cuál está la Municipalidad. Si alguna vez se migra a
 * uno con más margen, se puede subir; bajarlo no.
 */
export const maxDuration = 60;

/**
 * El borrador que el alta ya guardó (`?borrador=`, lo pone el formulario con
 * el primer autoguardado), para seguir con él si el feriante recarga. Sólo si
 * es suyo y sigue siendo borrador: si ya lo mandó a revisión o se borró, el
 * alta arranca vacía.
 */
async function borradorParaSeguir(
  id: string | undefined,
  vendedorId: string,
): Promise<ValoresProducto | undefined> {
  if (!id) return undefined;
  const producto = await prisma.producto.findFirst({
    where: { id, vendedorId, borrador: true },
  });
  if (!producto) return undefined;
  return {
    id: producto.id,
    tipo: producto.tipo,
    nombre: producto.nombre,
    descripcion: producto.descripcion,
    imagenes: producto.imagenes,
    disponible: producto.disponible,
    destacado: producto.destacado,
    precio: producto.precio === null ? null : aNumero(producto.precio),
    stock: producto.stock,
    seccion: producto.seccion,
    variantes: leerVariantes(producto.variantes),
  };
}

export default async function PaginaNuevoProducto({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { vendedor } = await requerirVendedorAprobado();
  const conIA = hayIAConfigurada();
  const parametro = (await searchParams)[PARAMETRO_BORRADOR];
  const [restantesIA, borrador] = await Promise.all([
    conIA ? fotosIARestantes(vendedor.id) : 0,
    borradorParaSeguir(
      typeof parametro === "string" ? parametro : undefined,
      vendedor.id,
    ),
  ]);
  const carta = esCarta(vendedor.rubro)
    ? { conPrecios: vendedor.preciosEnLaCarta }
    : undefined;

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
          {carta ? "Agregar a la carta" : "Agregar producto"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Mientras lo armás se guarda solo como borrador, que ves sólo vos.
          Cuando esté listo, mandalo a revisión: los vecinos lo van a ver cuando
          lo apruebe la Dirección de Relaciones Institucionales. ¿Tenés varias
          fotos?{" "}
          <Link
            href="/mi-stand/productos/borradores"
            className="font-medium text-municipal-600 hover:text-municipal-700"
          >
            Subilas todas juntas
          </Link>
          .
        </p>
      </header>

      <FormularioProducto
        accion={crearProducto}
        producto={borrador}
        hayIA={conIA}
        conPrecios={hayPreciosPublicos()}
        restantesIA={restantesIA}
        carta={carta}
        rubro={vendedor.rubro}
        autoguardado
      />
    </div>
  );
}
