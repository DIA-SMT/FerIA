import type { EstiloDeImagen } from "@prisma/client";
import sharp from "sharp";

import {
  ESTILOS_DE_CARTA,
  paletaDesdeLosColores,
  paletaLegible,
  seccionesDeCarta,
  sinLasExcluidas,
  type PaletaDeCarta,
  type SeccionDeCarta,
} from "@/lib/carta-impresa";
import { entraLaCarta, type DatosDeLaCarta } from "@/lib/carta-pdf";
import { ORDEN_DEL_CATALOGO } from "@/lib/catalogo";
import { coloresDelLogo } from "@/lib/colores-del-logo";
import { prisma } from "@/lib/db";
import {
  abrirArchivo,
  enlaceParaImagen,
  whatsappParaImagen,
} from "@/lib/imagen-del-feriante";
import { hayPreciosPublicos } from "@/lib/marketplace";
import {
  cupoDePublicidad,
  UN_PERIODO_MS,
  type CupoDePublicidad,
} from "@/lib/publicidad";

/*
  La carta para imprimir de un feriante, a partir de la base: los platos, el
  diseño y el cupo de «Diseñar con IA». Lo usan la ruta que arma el PDF, las
  acciones y la pantalla de «Compartir».

  Es la misma carta que se ve en el stand: los mismos platos, en el mismo
  orden y con las mismas secciones, y con precios sólo si el stand los
  muestra. Lo agotado también va: una carta impresa dura semanas.
*/

/** Lo que se usa del feriante. Sale de `ferianteDeLaSesion`. */
export interface FerianteDeLaCarta {
  id: string;
  emprendimiento: string;
  slug: string;
  logo: string | null;
  whatsapp: string;
  instagram: string | null;
  preciosEnLaCarta: boolean;
  estiloDeImagen: EstiloDeImagen;
}

export interface DisenoDeLaCarta {
  estilo: EstiloDeImagen;
  paleta: PaletaDeCarta;
  /** La ruta de la ilustración de la tapa, si la diseñó con IA. */
  ilustracion: string | null;
}

/** Si los precios van, con la misma regla que la carta del stand. */
export function cartaConPrecios(feriante: FerianteDeLaCarta): boolean {
  return hayPreciosPublicos() || feriante.preciosEnLaCarta;
}

/** Todas las secciones, con los platos publicados en el orden del stand. */
export async function seccionesDelFeriante(
  feriante: FerianteDeLaCarta,
): Promise<SeccionDeCarta[]> {
  const conPrecios = cartaConPrecios(feriante);
  const productos = await prisma.producto.findMany({
    where: { vendedorId: feriante.id, publicado: true },
    orderBy: ORDEN_DEL_CATALOGO,
    select: { nombre: true, descripcion: true, precio: true, seccion: true },
  });
  return seccionesDeCarta(
    productos.map((producto) => ({
      nombre: producto.nombre,
      descripcion: producto.descripcion,
      seccion: producto.seccion,
      precio:
        conPrecios && producto.precio !== null ? Number(producto.precio) : null,
    })),
  );
}

/**
 * El logo listo para el PDF: PNG y chico. El PDF lleva la imagen adentro, y
 * una foto de 3000 píxeles lo haría pesar megas para verse de cuatro
 * centímetros. `null` si no tiene o no se puede leer.
 */
export async function logoParaLaCarta(
  ruta: string | null,
): Promise<Buffer | null> {
  const archivo = await abrirArchivo(ruta);
  if (!archivo) return null;
  try {
    return await sharp(archivo)
      .rotate()
      .resize({ width: 480, height: 480, fit: "inside" })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

/**
 * El diseño sin IA: el estilo que el feriante eligió para sus imágenes, con
 * los colores medidos en su logo. Sin logo, los colores del estilo.
 */
export async function disenoSinIA(
  estilo: EstiloDeImagen,
  logo: Buffer | null,
): Promise<{ estilo: EstiloDeImagen; paleta: PaletaDeCarta }> {
  const base = ESTILOS_DE_CARTA[estilo].paleta;
  if (!logo) return { estilo, paleta: base };
  const colores = await coloresDelLogo(logo).catch(() => []);
  return { estilo, paleta: paletaDesdeLosColores(colores, base) };
}

/**
 * El diseño con que sale la carta: el último que hizo con IA y, si nunca
 * hizo uno, el de `disenoSinIA`. Los que todavía se están generando no
 * cuentan: no tienen ilustración.
 */
export async function disenoDeLaCarta(
  feriante: FerianteDeLaCarta,
  logo: Buffer | null,
): Promise<DisenoDeLaCarta> {
  const ultimo = await prisma.disenoDeCarta.findFirst({
    where: { vendedorId: feriante.id, ilustracion: { not: null } },
    orderBy: { creadoEn: "desc" },
    select: { estilo: true, paleta: true, ilustracion: true },
  });
  if (ultimo) {
    return {
      estilo: ultimo.estilo,
      paleta: paletaLegible(
        ultimo.paleta as Partial<Record<keyof PaletaDeCarta, unknown>>,
        ESTILOS_DE_CARTA[ultimo.estilo].paleta,
      ),
      ilustracion: ultimo.ilustracion,
    };
  }
  return {
    ...(await disenoSinIA(feriante.estiloDeImagen, logo)),
    ilustracion: null,
  };
}

/**
 * Cuántas veces más puede «Diseñar con IA»: tres cada tres días, como la
 * imagen publicitaria, porque también es una imagen paga.
 */
export async function consultarCupoDeCarta(
  vendedorId: string,
  ahora = new Date(),
): Promise<CupoDePublicidad> {
  const disenados = await prisma.disenoDeCarta.findMany({
    where: {
      vendedorId,
      creadoEn: { gt: new Date(ahora.getTime() - UN_PERIODO_MS) },
    },
    select: { creadoEn: true },
  });
  return cupoDePublicidad(
    disenados.map((fila) => fila.creadoEn),
    ahora,
  );
}

/**
 * Todo lo que necesita el PDF. Con `soloMedir` no lee las imágenes: para
 * saber si la carta entra alcanza con los platos y el estilo.
 */
export async function datosDeLaCarta(
  feriante: FerianteDeLaCarta,
  excluidas: readonly string[],
  { soloMedir = false }: { soloMedir?: boolean } = {},
): Promise<DatosDeLaCarta> {
  // Para medir, los colores no importan: sí el estilo, que pone las letras.
  const logo = soloMedir ? null : await logoParaLaCarta(feriante.logo);
  const [todas, diseno] = await Promise.all([
    seccionesDelFeriante(feriante),
    disenoDeLaCarta(feriante, logo),
  ]);
  const ilustracion =
    soloMedir || !diseno.ilustracion
      ? null
      : await abrirArchivo(diseno.ilustracion);
  const sitio = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://feria.smt.gob.ar"
  ).replace(/\/+$/, "");

  return {
    emprendimiento: feriante.emprendimiento,
    secciones: sinLasExcluidas(todas, excluidas),
    estilo: diseno.estilo,
    paleta: diseno.paleta,
    logo,
    ilustracion,
    whatsapp: feriante.whatsapp ? whatsappParaImagen(feriante.whatsapp) : null,
    instagram: feriante.instagram || null,
    enlace: `${sitio}/stands/${feriante.slug}`,
    enlaceVisible: enlaceParaImagen(feriante.slug),
  };
}

/** Las secciones que no van, como llegan en la dirección: `?sin=a&sin=b`. */
export function excluidasDeLaDireccion(parametros: URLSearchParams): string[] {
  return parametros
    .getAll("sin")
    .map((clave) => clave.slice(0, 80))
    .slice(0, 50);
}

/** Lo que necesita la pestaña «Carta para imprimir» al abrir «Compartir». */
export async function pantallaDeLaCarta(feriante: FerianteDeLaCarta) {
  const conPrecios = cartaConPrecios(feriante);
  const logo = await logoParaLaCarta(feriante.logo);
  const [secciones, diseno, cupo] = await Promise.all([
    seccionesDelFeriante(feriante),
    disenoDeLaCarta(feriante, logo),
    consultarCupoDeCarta(feriante.id),
  ]);
  const entra =
    secciones.length > 0 &&
    (await entraLaCarta({
      emprendimiento: feriante.emprendimiento,
      secciones,
      estilo: diseno.estilo,
      paleta: diseno.paleta,
      logo: null,
      ilustracion: null,
      whatsapp: null,
      instagram: null,
      enlace: "",
      enlaceVisible: "",
    }));

  return {
    secciones: secciones.map((seccion) => ({
      clave: seccion.clave,
      nombre: seccion.nombre,
      platos: seccion.platos.length,
      sinPrecio: seccion.platos.filter((plato) => plato.precio === null).length,
    })),
    entraInicial: entra,
    conPrecios,
    disenoInicial: {
      estilo: diseno.estilo,
      paleta: diseno.paleta,
      conIA: diseno.ilustracion !== null,
    },
    cupoInicial: {
      restantes: cupo.restantes,
      proxima: cupo.proxima?.toISOString() ?? null,
    },
  };
}
