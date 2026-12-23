import type { Metadata } from "next";
import { Suspense } from "react";

import { EsqueletoGrilla } from "@/components/public/esqueleto-grilla";
import { FiltrosDirectorio } from "@/components/public/filtros-directorio";
import { TarjetaStand } from "@/components/public/tarjeta-stand";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoTienda } from "@/components/ui/iconos";
import { Paginacion } from "@/components/ui/paginacion";
import { vendedoresAprobados } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { formatearNumero } from "@/lib/format";
import { RUBROS } from "@/lib/labels";
import { leerPagina } from "@/lib/paginacion";

export const metadata: Metadata = {
  title: "Catálogo de emprendedores",
  description:
    "Los emprendedores de las ferias municipales de San Miguel de Tucumán. Buscá por emprendimiento, rubro o feria.",
};

const RUBROS_VALIDOS = new Set(Object.keys(RUBROS));

type ParametrosDirectorio = {
  q?: string;
  rubro?: string;
  feria?: string;
  pagina?: string;
};

export default function PaginaStands({
  searchParams,
}: {
  searchParams: Promise<ParametrosDirectorio>;
}) {
  // El esqueleto de carga va acá y no en un `loading.tsx` del grupo: colgado
  // del grupo envolvía también las fichas de feria y de stand, y ahí el límite
  // de streaming se comía el código 404 — ver el comentario largo en
  // src/components/public/esqueleto-grilla.tsx. Esta pantalla nunca llama a
  // `notFound()`, así que acá el límite no hace daño.
  return (
    <Suspense fallback={<EsqueletoGrilla />}>
      <ContenidoStands searchParams={searchParams} />
    </Suspense>
  );
}

async function ContenidoStands({
  searchParams,
}: {
  searchParams: Promise<ParametrosDirectorio>;
}) {
  const params = await searchParams;

  const q = params.q?.trim() ?? "";
  const rubro =
    params.rubro && RUBROS_VALIDOS.has(params.rubro) ? params.rubro : "";
  const feriaSlug = params.feria ?? "";

  const [{ stands, total, pagina, paginas }, ferias] = await Promise.all([
    vendedoresAprobados({
      busqueda: q || undefined,
      rubro: rubro || undefined,
      feriaSlug: feriaSlug || undefined,
      pagina: leerPagina(params.pagina),
    }),
    prisma.feria.findMany({
      where: { activa: true },
      select: { slug: true, nombre: true },
      orderBy: { nombre: "asc" },
    }),
  ]);

  // Si llegó una feria inexistente por la URL, no la damos por seleccionada.
  const feriaValida = ferias.some((feria) => feria.slug === feriaSlug)
    ? feriaSlug
    : "";

  const hayFiltros = Boolean(q || rubro || feriaValida);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Catálogo de emprendedores
        </h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          Los emprendimientos de las ferias municipales que ya están en el
          sitio. Entrá a cada stand para ver sus productos y escribirle
          directamente por WhatsApp.
        </p>
      </header>

      <div className="mt-8">
        <FiltrosDirectorio
          valores={{ q, rubro, feria: feriaValida }}
          ferias={ferias}
        />
      </div>

      <p className="mt-6 text-sm text-slate-500" aria-live="polite">
        {total === 0
          ? "Sin resultados"
          : `${formatearNumero(total)} ${total === 1 ? "emprendedor" : "emprendedores"}${
              paginas > 1 ? ` · página ${pagina} de ${paginas}` : ""
            }`}
      </p>

      {total === 0 ? (
        <EstadoVacio
          icono={IconoTienda}
          className="mt-4"
          titulo={
            hayFiltros
              ? "No encontramos emprendedores con esos filtros"
              : "Todavía no hay emprendedores publicados"
          }
          descripcion={
            hayFiltros
              ? "Probá con otra búsqueda, cambiá el rubro o quitá el filtro de feria."
              : "Los emprendedores van a aparecer acá a medida que entren al sitio."
          }
        />
      ) : (
        <>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {stands.map((stand, indice) => (
              <TarjetaStand
                key={stand.slug}
                stand={stand}
                prioridad={indice < 4}
                filtros={{ q, rubro, feria: feriaValida }}
              />
            ))}
          </div>

          {/* Los filtros viajan con la página: pasar a la 2 de «Gastronomía» no
              puede devolver la 2 de todo el directorio. */}
          <Paginacion
            pagina={pagina}
            paginas={paginas}
            ruta="/stands"
            parametros={{ q, rubro, feria: feriaValida }}
            className="mt-10"
          />
        </>
      )}
    </div>
  );
}
