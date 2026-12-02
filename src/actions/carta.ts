"use server";

import type { EstiloDeImagen } from "@prisma/client";
import sharp from "sharp";

import { hayIAConfigurada } from "@/lib/ai";
import {
  cartaDelFeriante,
  consultarCupoDeCarta,
  disenoSinIA,
  entranLasSecciones,
  guardarArmado,
  logoParaLaCarta,
  platosDelFeriante,
  seccionesConPlatos,
} from "@/lib/carta-del-feriante";
import {
  armadoSaneado,
  cupoDeDisenos,
  DIAS_DEL_PERIODO_DE_DISENO,
  DISENOS_POR_PERIODO,
  PERIODO_DE_DISENO_MS,
  type PaletaDeCarta,
} from "@/lib/carta-impresa";
import { esCarta } from "@/lib/catalogo";
import { coloresDelLogo } from "@/lib/colores-del-logo";
import { prisma } from "@/lib/db";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import { carpetaDelVendedor, rutaEsDelVendedor } from "@/lib/fotos-producto";
import { disenoDesdeElLogo, ilustracionDeTapa } from "@/lib/ia-carta";
import { ErrorDeIA } from "@/lib/ia-imagenes";
import { ferianteDeLaSesion } from "@/lib/imagen-del-feriante";
import { cuandoPuedeOtra, type CupoDePublicidad } from "@/lib/publicidad";
import { almacenamiento } from "@/lib/storage";

/*
  Las acciones de la carta para imprimir (`/mi-stand/compartir`, pestaña
  «Carta para imprimir»). El PDF lo arma la ruta `/mi-stand/compartir/carta`.
*/

/** El gastronómico de la sesión, o `null`. */
async function gastronomicoDeLaSesion() {
  const feriante = await ferianteDeLaSesion();
  return feriante && esCarta(feriante.rubro) ? feriante : null;
}

export interface EstadoDeLaCarta {
  ok: boolean;
  mensaje?: string;
  /** Si lo que quedó entra en las dos caras de adentro. */
  entra: boolean;
}

/**
 * Guarda cómo armó la carta y dice si entra. Se llama cada vez que cambia
 * algo (la pantalla espera un momento, para no guardar en cada letra).
 */
export async function guardarCarta(armado: unknown): Promise<EstadoDeLaCarta> {
  try {
    const feriante = await gastronomicoDeLaSesion();
    if (!feriante) {
      return {
        ok: false,
        entra: false,
        mensaje: "La carta es para los gastronómicos.",
      };
    }
    const platos = await platosDelFeriante(feriante);
    const saneado = armadoSaneado(
      armado && typeof armado === "object"
        ? (armado as { grupos?: unknown; fuera?: unknown })
        : null,
      platos.map((plato) => plato.id),
    );
    await guardarArmado(feriante.id, saneado);
    return {
      ok: true,
      entra: await entranLasSecciones(
        feriante,
        seccionesConPlatos(saneado, platos),
      ),
    };
  } catch (error) {
    if (esControlDeFlujoDeNext(error)) throw error;
    return {
      ok: false,
      entra: false,
      mensaje: "No se pudo guardar la carta. Probá de nuevo en un momento.",
    };
  }
}

export interface EstadoDisenoDeCarta {
  ok: boolean;
  mensaje?: string;
  estilo?: EstiloDeImagen;
  paleta?: PaletaDeCarta;
  /** Cuántos le quedan después de este. */
  restantes?: number;
  /** Desde cuándo puede otro, si ya no le quedan (ISO). */
  proxima?: string | null;
}

/**
 * Mira el tope y, si hay lugar, anota el diseño antes de pedirlo, con la fila
 * del emprendedor bloqueada: como `reservarPublicidad`, para que dos pedidos a
 * la vez no pasen el tope. Se anota con el diseño sin IA y sin ilustración;
 * al terminar se completa, y si algo falla se borra.
 */
async function reservarDiseno(
  vendedorId: string,
  diseno: { estilo: EstiloDeImagen; paleta: PaletaDeCarta },
  ahora = new Date(),
): Promise<{ ok: true; id: string } | { ok: false; cupo: CupoDePublicidad }> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "vendedores" WHERE "id" = ${vendedorId} FOR UPDATE
    `;
    const disenados = await tx.disenoDeCarta.findMany({
      where: {
        vendedorId,
        creadoEn: { gt: new Date(ahora.getTime() - PERIODO_DE_DISENO_MS) },
      },
      select: { creadoEn: true },
    });
    const cupo = cupoDeDisenos(
      disenados.map((fila) => fila.creadoEn),
      ahora,
    );
    if (cupo.restantes === 0) return { ok: false as const, cupo };
    const fila = await tx.disenoDeCarta.create({
      data: {
        vendedorId,
        estilo: diseno.estilo,
        paleta: { ...diseno.paleta },
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return { ok: true as const, id: fila.id };
  });
}

/**
 * «Diseñar con IA»: el estilo y los colores, mirando el logo, y la
 * ilustración de la tapa. La carta sale después con el último diseño.
 */
export async function disenarCartaConIA(): Promise<EstadoDisenoDeCarta> {
  try {
    const feriante = await gastronomicoDeLaSesion();
    if (!feriante) {
      return { ok: false, mensaje: "La carta es para los gastronómicos." };
    }
    if (!hayIAConfigurada()) {
      return {
        ok: false,
        mensaje: "La IA no está disponible en este momento.",
      };
    }

    // La ilustración mira los platos que van en la carta, no los que sacó.
    const platos = (await cartaDelFeriante(feriante)).secciones.flatMap(
      (seccion) => seccion.platos.map((plato) => plato.nombre),
    );
    if (platos.length === 0) {
      return {
        ok: false,
        mensaje: "Primero poné algún plato en tu carta.",
      };
    }

    const logo = await logoParaLaCarta(feriante.logo);
    const respaldo = await disenoSinIA(feriante.estiloDeImagen, logo);

    const reserva = await reservarDiseno(feriante.id, respaldo);
    if (!reserva.ok) {
      const { cupo } = reserva;
      return {
        ok: false,
        restantes: 0,
        proxima: cupo.proxima?.toISOString() ?? null,
        mensaje: `Ya diseñaste ${DISENOS_POR_PERIODO} cartas con IA en los últimos ${DIAS_DEL_PERIODO_DE_DISENO} días. Vas a poder diseñar otra ${cupo.proxima ? cuandoPuedeOtra(cupo.proxima) : "en unos días"}; mientras tanto podés descargar la que tenés.`,
      };
    }

    let diseno = respaldo;
    let ruta: string;
    try {
      // Mirar el logo es lo de menos: si falla, la ilustración sale igual
      // con los colores medidos.
      if (logo) {
        const colores = await coloresDelLogo(logo).catch(() => []);
        diseno = await disenoDesdeElLogo(
          logo,
          { emprendimiento: feriante.emprendimiento, colores },
          respaldo,
        ).catch(() => respaldo);
      }
      const ilustracion = await ilustracionDeTapa({ ...diseno, platos });
      const jpeg = await sharp(ilustracion)
        .resize({ width: 1200, height: 960, fit: "cover" })
        .jpeg({ quality: 86 })
        .toBuffer();
      ruta = await almacenamiento.guardarBuffer(jpeg, "productos", {
        tipoMime: "image/jpeg",
        carpeta: `${carpetaDelVendedor(feriante.id)}/carta`,
      });
    } catch (error) {
      await prisma.disenoDeCarta
        .deleteMany({ where: { id: reserva.id } })
        .catch(() => undefined);
      throw error;
    }

    const anteriores = await prisma.disenoDeCarta.findMany({
      where: {
        vendedorId: feriante.id,
        id: { not: reserva.id },
        ilustracion: { not: null },
      },
      select: { id: true, ilustracion: true },
    });
    await prisma.disenoDeCarta.update({
      where: { id: reserva.id },
      data: {
        estilo: diseno.estilo,
        paleta: { ...diseno.paleta },
        ilustracion: ruta,
      },
    });
    // Las ilustraciones viejas no se usan más. La fila queda: cuenta para el
    // tope.
    for (const anterior of anteriores) {
      const vieja = anterior.ilustracion ?? "";
      if (rutaEsDelVendedor(vieja, feriante.id) && vieja.includes("/carta/")) {
        await almacenamiento.eliminar(vieja).catch(() => undefined);
      }
    }
    if (anteriores.length > 0) {
      await prisma.disenoDeCarta.updateMany({
        where: { id: { in: anteriores.map((anterior) => anterior.id) } },
        data: { ilustracion: null },
      });
    }

    const despues = await consultarCupoDeCarta(feriante.id);
    return {
      ok: true,
      estilo: diseno.estilo,
      paleta: diseno.paleta,
      restantes: despues.restantes,
      proxima: despues.proxima?.toISOString() ?? null,
    };
  } catch (error) {
    if (esControlDeFlujoDeNext(error)) throw error;
    return {
      ok: false,
      mensaje:
        error instanceof ErrorDeIA
          ? error.message
          : "No se pudo diseñar la carta. Probá de nuevo en un momento.",
    };
  }
}
