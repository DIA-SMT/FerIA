import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";

import { CatalogoFiltrable } from "@/components/public/catalogo-filtrable";
import { FichaDeProducto } from "@/components/public/ficha-de-producto";
import { FlechasEntreStands } from "@/components/public/flechas-entre-stands";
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
import {
  EDICIONES_PUBLICAS,
  seVeEnElSitio,
  vecinosEnElDirectorio,
} from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { aNumero, hoyEnZona, truncar } from "@/lib/format";
import { registrarApertura } from "@/lib/interes";
import { RUBROS } from "@/lib/labels";
import { hayPedidos, hayPreciosPublicos } from "@/lib/marketplace";
import { PARAMETRO_PRODUCTO } from "@/lib/ficha-de-producto";
import { urlPublica } from "@/lib/media";
import { hayUnidades } from "@/lib/pedidos";
import { obtenerSesion } from "@/lib/session";
import { leerVariantes } from "@/lib/variantes-del-producto";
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

/**
 * El título y la vista previa al compartir el link.
 *
 * Con `?producto=…` (el link de un producto, ver `FichaDeProducto`) la vista
 * previa es la del producto: su nombre, su descripción y su primera foto. Así
 * el que recibe el link por WhatsApp ve el producto y no la portada del stand.
 *
 * Las imágenes pasan por `urlPublica`: la ruta guardada en la base
 * (`vendedores/…`) no es una dirección del sitio, y hasta el 3/12/2026 la
 * vista previa de los stands apuntaba a una que daba 404.
 */
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { slug } = await params;
  const vendedor = await prisma.vendedor.findFirst({
    where: { slug, estado: "APROBADO" },
    select: {
      id: true,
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

  const idProducto = (await searchParams)[PARAMETRO_PRODUCTO];
  const producto =
    typeof idProducto === "string"
      ? await prisma.producto.findFirst({
          where: {
            id: idProducto,
            vendedorId: vendedor.id,
            publicado: true,
          },
          select: { nombre: true, descripcion: true, imagenes: true },
        })
      : null;

  if (producto) {
    const titulo = `${producto.nombre} — ${vendedor.emprendimiento}`;
    const descripcion = producto.descripcion
      ? truncar(producto.descripcion, 155)
      : `De ${vendedor.emprendimiento}, en las ferias municipales de San Miguel de Tucumán.`;
    const imagen =
      urlPublica(producto.imagenes[0]) ?? urlPublica(vendedor.imagenPortada);
    return {
      title: titulo,
      description: descripcion,
      // Los filtros del catálogo (`?rubro=…`, que usan las flechas) no
      // hacen otra página: la dirección que vale es la del producto.
      alternates: {
        canonical: `/stands/${slug}?${PARAMETRO_PRODUCTO}=${encodeURIComponent(String(idProducto))}`,
      },
      openGraph: {
        title: titulo,
        description: descripcion,
        ...(imagen ? { images: [imagen] } : {}),
      },
    };
  }

  const descripcion = vendedor.descripcion
    ? truncar(vendedor.descripcion, 155)
    : `${RUBROS[vendedor.rubro]} en las ferias municipales de San Miguel de Tucumán.`;
  const imagen = urlPublica(vendedor.imagenPortada);

  return {
    title: vendedor.emprendimiento,
    description: descripcion,
    // Con o sin los filtros del catálogo (`?rubro=…`), es la misma ficha.
    alternates: { canonical: `/stands/${slug}` },
    openGraph: {
      title: vendedor.emprendimiento,
      description: descripcion,
      ...(imagen ? { images: [imagen] } : {}),
    },
  };
}

export default async function PaginaStand({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const consulta = await searchParams;
  // Los filtros del catálogo desde el que se llegó: las flechas recorren esa
  // lista. Un rubro inventado en la URL se ignora.
  const texto = (clave: string) => {
    const valor = consulta[clave];
    return typeof valor === "string" ? valor.trim() : "";
  };
  const filtros = {
    q: texto("q"),
    rubro: texto("rubro") in RUBROS ? texto("rubro") : "",
    feria: texto("feria"),
  };
  const [vendedor, vecinos] = await Promise.all([
    obtenerStand(slug),
    vecinosEnElDirectorio(slug, {
      busqueda: filtros.q || undefined,
      rubro: filtros.rubro || undefined,
      feriaSlug: filtros.feria || undefined,
    }),
  ]);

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

  // Un gastronómico muestra carta: filas por sección y, si lo eligió, sus
  // precios aunque el resto del catálogo no los publique.
  const carta = esCarta(vendedor.rubro);
  const preciosVisibles =
    hayPreciosPublicos() || (carta && vendedor.preciosEnLaCarta);

  // El `Decimal` de Prisma no se puede serializar hacia un Client Component,
  // y el botón de agregar al carrito lo es. Se convierte acá, una sola vez.
  // Las variantes son JSON en la base: se leen acá también. Si el stand no
  // muestra precios, el precio no sale del servidor: viajaba igual, escondido
  // en los datos de la página (visto el 14/12/2026).
  const productos = vendedor.productos.map((producto) => ({
    ...producto,
    precio:
      !preciosVisibles || producto.precio === null
        ? null
        : aNumero(producto.precio),
    variantes: leerVariantes(producto.variantes),
  }));

  const disponibles = productos.filter(hayUnidades);
  const agotados = productos.filter((producto) => !hayUnidades(producto));

  const enPantalla = ordenarParaMostrar(productos, { carta, hay: hayUnidades });

  const marketplace = {
    precios: preciosVisibles,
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
          <>
            <CatalogoFiltrable
              disposicion={carta ? "carta" : "grilla"}
              dosEnElCelular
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
            {/* La ficha que se abre al tocar una foto o un nombre, o con el
              link de un producto. Va una sola para todo el stand, con lo que
              se muestra de cada producto y nada más. `Suspense` porque lee la
              URL del lado del cliente. */}
            <Suspense fallback={null}>
              <FichaDeProducto
                productos={enPantalla.map((producto) => ({
                  id: producto.id,
                  tipo: producto.tipo,
                  nombre: producto.nombre,
                  descripcion: producto.descripcion,
                  imagenes: producto.imagenes,
                  disponible: producto.disponible,
                  precio: producto.precio,
                  stock: producto.stock,
                  seccion: producto.seccion,
                  variantes: producto.variantes,
                }))}
                stand={stand}
                whatsapp={vendedor.whatsapp}
                marketplace={marketplace}
              />
            </Suspense>
          </>
        )
      }
    />
  );

  if (!oculta) {
    return (
      <>
        {vista}
        {vecinos && (
          <FlechasEntreStands
            anterior={vecinos.anterior}
            siguiente={vecinos.siguiente}
            filtros={filtros}
          />
        )}
      </>
    );
  }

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
