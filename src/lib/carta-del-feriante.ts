import type { EstiloDeImagen } from "@prisma/client";
import sharp from "sharp";

import {
  armadoInicial,
  armadoSaneado,
  cupoDeDisenos,
  ESTILOS_DE_CARTA,
  paletaDesdeLosColores,
  paletaLegible,
  PERIODO_DE_DISENO_MS,
  seccionesDelArmado,
  type ArmadoDeCarta,
  type PaletaDeCarta,
  type PlatoDeCarta,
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
import type { CupoDePublicidad } from "@/lib/publicidad";
import { enlaceDelQr } from "@/lib/qr";

/*
  La carta para imprimir de un feriante, a partir de la base: los platos, cómo
  la armó, el diseño y el cupo de «Diseñar con IA». Lo usan la ruta que arma
  el PDF, las acciones y la pantalla de «Compartir».

  Qué platos van y en qué grupo lo arma el feriante, aparte de las secciones
  del stand (`CartaImpresa`; las reglas, en `carta-impresa.ts`). Mientras no la
  arme, sale como el stand. Los nombres y los precios son los del plato, con
  precios sólo si el stand los muestra. Lo agotado también puede ir: una carta
  impresa dura semanas.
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

export interface PlatoDelFeriante extends PlatoDeCarta {
  id: string;
}

/** Si los precios van, con la misma regla que la carta del stand. */
export function cartaConPrecios(feriante: FerianteDeLaCarta): boolean {
  return hayPreciosPublicos() || feriante.preciosEnLaCarta;
}

/** Los platos publicados, en el orden del stand. */
export async function platosDelFeriante(
  feriante: FerianteDeLaCarta,
): Promise<PlatoDelFeriante[]> {
  const conPrecios = cartaConPrecios(feriante);
  const productos = await prisma.producto.findMany({
    where: { vendedorId: feriante.id, publicado: true },
    orderBy: ORDEN_DEL_CATALOGO,
    select: {
      id: true,
      nombre: true,
      descripcion: true,
      precio: true,
      seccion: true,
    },
  });
  return productos.map((producto) => ({
    id: producto.id,
    nombre: producto.nombre,
    descripcion: producto.descripcion,
    seccion: producto.seccion,
    precio:
      conPrecios && producto.precio !== null ? Number(producto.precio) : null,
  }));
}

/** Las secciones del PDF para este armado. */
export function seccionesConPlatos(
  armado: ArmadoDeCarta,
  platos: readonly PlatoDelFeriante[],
): SeccionDeCarta[] {
  return seccionesDelArmado(
    armado,
    new Map(platos.map((plato) => [plato.id, plato])),
  );
}

/**
 * La carta del feriante: sus platos, cómo la armó (como el stand, si nunca la
 * armó) y las secciones que salen en el PDF.
 */
export async function cartaDelFeriante(feriante: FerianteDeLaCarta): Promise<{
  platos: PlatoDelFeriante[];
  armado: ArmadoDeCarta;
  secciones: SeccionDeCarta[];
}> {
  const [platos, guardada] = await Promise.all([
    platosDelFeriante(feriante),
    prisma.cartaImpresa.findUnique({
      where: { vendedorId: feriante.id },
      select: { grupos: true, fuera: true },
    }),
  ]);
  const armado = guardada
    ? armadoSaneado(
        guardada,
        platos.map((plato) => plato.id),
      )
    : armadoInicial(platos);
  return { platos, armado, secciones: seccionesConPlatos(armado, platos) };
}

/** Guarda cómo la armó. Lo que llega tiene que venir saneado. */
export async function guardarArmado(
  vendedorId: string,
  armado: ArmadoDeCarta,
): Promise<void> {
  const datos = {
    grupos: armado.grupos.map((grupo) => ({ ...grupo })),
    fuera: [...armado.fuera],
  };
  await prisma.cartaImpresa.upsert({
    where: { vendedorId },
    create: { vendedorId, ...datos },
    update: datos,
  });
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
 * cuentan: no tienen ilustración. Lo usa también el cartel del QR, para que
 * los dos papeles del puesto combinen.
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
 * Cuántas veces más puede «Diseñar con IA»: tres cada 30 días, porque es una
 * imagen paga (ver `DISENOS_POR_PERIODO`).
 */
export async function consultarCupoDeCarta(
  vendedorId: string,
  ahora = new Date(),
): Promise<CupoDePublicidad> {
  const disenados = await prisma.disenoDeCarta.findMany({
    where: {
      vendedorId,
      creadoEn: { gt: new Date(ahora.getTime() - PERIODO_DE_DISENO_MS) },
    },
    select: { creadoEn: true },
  });
  return cupoDeDisenos(
    disenados.map((fila) => fila.creadoEn),
    ahora,
  );
}

/**
 * Todo lo que necesita el PDF. Con `soloMedir` no lee las imágenes: para
 * saber si la carta entra alcanza con los platos y el estilo. Con
 * `secciones`, usa ésas en vez de leer la carta guardada.
 */
export async function datosDeLaCarta(
  feriante: FerianteDeLaCarta,
  {
    soloMedir = false,
    secciones,
  }: { soloMedir?: boolean; secciones?: SeccionDeCarta[] } = {},
): Promise<DatosDeLaCarta> {
  // Para medir, los colores no importan: sí el estilo, que pone las letras.
  const logo = soloMedir ? null : await logoParaLaCarta(feriante.logo);
  const [deLaCarta, diseno] = await Promise.all([
    secciones ?? cartaDelFeriante(feriante).then((carta) => carta.secciones),
    disenoDeLaCarta(feriante, logo),
  ]);
  const ilustracion =
    soloMedir || !diseno.ilustracion
      ? null
      : await abrirArchivo(diseno.ilustracion);

  return {
    emprendimiento: feriante.emprendimiento,
    secciones: deLaCarta,
    estilo: diseno.estilo,
    paleta: diseno.paleta,
    logo,
    ilustracion,
    whatsapp: feriante.whatsapp ? whatsappParaImagen(feriante.whatsapp) : null,
    instagram: feriante.instagram || null,
    // El QR no va directo al stand: ver `src/lib/qr.ts`.
    enlace: enlaceDelQr(feriante.id, "carta"),
    enlaceVisible: enlaceParaImagen(feriante.slug),
  };
}

/** ¿Entran estas secciones en las dos caras de adentro? */
export async function entranLasSecciones(
  feriante: FerianteDeLaCarta,
  secciones: SeccionDeCarta[],
): Promise<boolean> {
  if (secciones.length === 0) return false;
  return entraLaCarta(
    await datosDeLaCarta(feriante, { soloMedir: true, secciones }),
  );
}

/** Lo que necesita la pestaña «Carta para imprimir» al abrir «Compartir». */
export async function pantallaDeLaCarta(feriante: FerianteDeLaCarta) {
  const logo = await logoParaLaCarta(feriante.logo);
  const [carta, diseno, cupo] = await Promise.all([
    cartaDelFeriante(feriante),
    disenoDeLaCarta(feriante, logo),
    consultarCupoDeCarta(feriante.id),
  ]);
  const entra =
    carta.secciones.length > 0 &&
    (await entraLaCarta({
      emprendimiento: feriante.emprendimiento,
      secciones: carta.secciones,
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
    platos: carta.platos.map((plato) => ({
      id: plato.id,
      nombre: plato.nombre,
      precio: plato.precio,
      seccion: plato.seccion,
    })),
    armadoInicial: carta.armado,
    entraInicial: entra,
    conPrecios: cartaConPrecios(feriante),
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
