import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";

import { CatalogoFiltrable } from "@/components/public/catalogo-filtrable";
import {
  FilaDeCarta,
  TarjetaProducto,
} from "@/components/public/tarjeta-producto";
import { VistaStand } from "@/components/public/vista-stand";
import { Alerta } from "@/components/ui/alerta";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoCubiertos, IconoEtiqueta } from "@/components/ui/iconos";
import {
  esCarta,
  FILTRO_DISPONIBLES,
  FILTRO_TIPO,
  filtroDeSecciones,
  ORDEN_DEL_CATALOGO,
  ordenarParaMostrar,
  valoresPublicos,
} from "@/lib/catalogo";
import { EDICIONES_PUBLICAS, seVeEnElSitio } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { aNumero, hoyEnZona, truncar } from "@/lib/format";
import { registrarApertura } from "@/lib/interes";
import { RUBROS } from "@/lib/labels";
import { hayPedidos, hayPreciosPublicos } from "@/lib/marketplace";
import { hayUnidades } from "@/lib/pedidos";
import { obtenerSesion } from "@/lib/session";
import { esVisitaDeUnaPersona } from "@/lib/visitas";

/**
 * ¿Quien mira puede abrir esta ficha?
 *
 * Una ficha que todavía no se ve en el sitio (`seVeEnElSitio`) da 404 al
 * vecino, igual que una que no existe. La administración sí la abre: el panel
 * tiene «Ver stand» en todas las fichas, y desde el 1/12/2026 la mayoría del
 * padrón está oculta hasta que su dueño entre. Sin esto, ese botón llevaba a
 * «no encontramos esta página».
 */
async function puedeVerla(vendedor: {
  estado: string;
  usuarioId: string | null;
}): Promise<boolean> {
  if (seVeEnElSitio(vendedor)) return true;
  return (await obtenerSesion())?.rol === "ADMIN";
}

async function obtenerStand(slug: string) {
  return prisma.vendedor.findFirst({
    where: { slug, estado: "APROBADO" },
    include: {
      // Sólo los aprobados: uno nuevo se ve recién cuando lo aprueba la
      // administración (ver `src/lib/revision.ts`).
      productos: {
        where: { publicado: true },
        // El orden que eligió el feriante (ver `src/lib/catalogo.ts`).
        orderBy: ORDEN_DEL_CATALOGO,
      },
      stands: {
        where: { edicion: EDICIONES_PUBLICAS },
        orderBy: { edicion: { fechaInicio: "asc" } },
        include: {
          edicion: {
            include: {
              feria: { select: { nombre: true, slug: true, direccion: true } },
            },
          },
        },
      },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const vendedor = await prisma.vendedor.findFirst({
    where: { slug, estado: "APROBADO" },
    select: {
      estado: true,
      usuarioId: true,
      emprendimiento: true,
      descripcion: true,
      rubro: true,
      imagenPortada: true,
    },
  });

  if (!vendedor || !(await puedeVerla(vendedor))) {
    return { title: "Stand no encontrado" };
  }

  const descripcion = vendedor.descripcion
    ? truncar(vendedor.descripcion, 155)
    : `${RUBROS[vendedor.rubro]} en las ferias municipales de San Miguel de Tucumán.`;

  return {
    title: vendedor.emprendimiento,
    description: descripcion,
    openGraph: {
      title: vendedor.emprendimiento,
      description: descripcion,
      ...(vendedor.imagenPortada ? { images: [vendedor.imagenPortada] } : {}),
    },
  };
}

export default async function PaginaStand({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const vendedor = await obtenerStand(slug);

  /**
   * El 404 se decide acá, y tiene que decidirse ANTES de que salga el primer
   * byte de la respuesta: el status viaja en la cabecera, así que una vez que
   * Next empezó a streamear, `notFound()` alcanza a cambiar el cuerpo pero no
   * el código.
   *
   * Hasta el 23/10 había un `loading.tsx` en `(public)` que envolvía todas las
   * páginas del market en un Suspense. El cascarón salía apenas este
   * componente se quedaba esperando la consulta, y entonces
   * /stands/no-existe respondía **HTTP 200** con la pantalla de «no
   * encontramos esta página». Para un buscador eso no es una URL muerta: es
   * una página válida, y la indexa. Por eso se borró ese `loading.tsx`: sin
   * límite de streaming por encima, la página se renderiza entera antes de
   * responder y el 404 sale con su código.
   *
   * Si alguien quiere devolver el esqueleto de carga, va con un `<Suspense>`
   * propio dentro de las páginas de listado (/ferias y /stands), que es donde
   * tenía sentido —el esqueleto era una grilla de tarjetas, que no se parece
   * en nada a esta pantalla—. Un `loading.tsx` por encima de esta ruta vuelve
   * a convertir el 404 en 200 sin romper nada visible, que es lo que lo hace
   * difícil de notar.
   */
  if (!vendedor || !(await puedeVerla(vendedor))) notFound();
  const oculta = !seVeEnElSitio(vendedor);

  /**
   * El denominador: cuántas veces se abrió esta vidriera.
   *
   * Va dentro de `after()` para que el incremento ocurra con la respuesta ya
   * enviada: contar no le puede agregar un milisegundo a la página de un
   * feriante. Lo que descarta `esVisitaDeUnaPersona` son sobre todo los
   * prefetch de Next —pasar el mouse por la lista de stands se traería veinte
   * vidrieras— y los bots. Ver docs/interes-en-la-vidriera.md.
   */
  // La vista previa del panel no es una visita: no se cuenta.
  if (!oculta && esVisitaDeUnaPersona(await headers())) {
    after(() => registrarApertura(vendedor.id));
  }

  const hoy = hoyEnZona();
  const participaciones = vendedor.stands.filter(
    (stand) => stand.edicion.fechaFin >= hoy,
  );

  // El `Decimal` de Prisma no se puede serializar hacia un Client Component,
  // y el botón de agregar al carrito lo es. Se convierte acá, una sola vez.
  const productos = vendedor.productos.map((producto) => ({
    ...producto,
    precio: producto.precio === null ? null : aNumero(producto.precio),
  }));

  const disponibles = productos.filter(hayUnidades);
  const agotados = productos.filter((producto) => !hayUnidades(producto));

  // Un gastronómico muestra carta: filas por sección y, si lo eligió, sus
  // precios aunque el resto del catálogo no los publique.
  const carta = esCarta(vendedor.rubro);
  const enPantalla = ordenarParaMostrar(productos, { carta, hay: hayUnidades });

  const marketplace = {
    precios: hayPreciosPublicos() || (carta && vendedor.preciosEnLaCarta),
    pedidos: hayPedidos(),
  };
  const stand = {
    slug: vendedor.slug,
    emprendimiento: vendedor.emprendimiento,
  };

  const resumenCatalogo =
    productos.length === 0
      ? null
      : carta
        ? `${productos.length} en la carta${
            agotados.length > 0
              ? ` · ${agotados.length} ${agotados.length === 1 ? "agotado" : "agotados"}`
              : ""
          }`
        : `${disponibles.length} ${disponibles.length === 1 ? "disponible" : "disponibles"}${
            agotados.length > 0 ? ` · ${agotados.length} sin stock` : ""
          }`;

  const vista = (
    <VistaStand
      vendedor={vendedor}
      participaciones={participaciones}
      resumenCatalogo={resumenCatalogo}
      tituloCatalogo={carta ? "Carta" : "Catálogo"}
      catalogo={
        productos.length === 0 ? (
          <EstadoVacio
            icono={carta ? IconoCubiertos : IconoEtiqueta}
            className="mt-4"
            titulo={carta ? "Carta en preparación" : "Catálogo en preparación"}
            descripcion={
              carta
                ? "Todavía no cargó su carta. Podés escribirle por WhatsApp para consultarle qué tiene hoy."
                : "Este feriante todavía no cargó sus productos. Podés escribirle por WhatsApp para consultarle qué tiene disponible."
            }
          />
        ) : (
          <CatalogoFiltrable
            disposicion={carta ? "carta" : "grilla"}
            grupos={
              carta
                ? [filtroDeSecciones(productos), FILTRO_DISPONIBLES]
                : [FILTRO_TIPO, FILTRO_DISPONIBLES]
            }
            items={enPantalla.map((producto) => ({
              id: producto.id,
              seccion: producto.seccion,
              valores: valoresPublicos({
                tipo: producto.tipo,
                hayUnidades: hayUnidades(producto),
                seccion: producto.seccion,
              }),
              contenido: carta ? (
                <FilaDeCarta
                  producto={producto}
                  stand={stand}
                  whatsapp={vendedor.whatsapp}
                  marketplace={marketplace}
                />
              ) : (
                <TarjetaProducto
                  producto={producto}
                  stand={stand}
                  whatsapp={vendedor.whatsapp}
                  marketplace={marketplace}
                />
              ),
            }))}
          />
        )
      }
    />
  );

  if (!oculta) return vista;

  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <Alerta tipo="advertencia" titulo="Esta ficha no se ve en el sitio">
          El feriante todavía no entró. Aparece en el catálogo apenas entre por
          primera vez; la ves porque sos de la Dirección.
        </Alerta>
      </div>
      {vista}
    </>
  );
}
