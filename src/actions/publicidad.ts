"use server";

import sharp from "sharp";

import { prisma } from "@/lib/db";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import { esEstiloDeImagen } from "@/lib/estilos-de-imagen";
import { proximasFechasComerciales } from "@/lib/fechas-comerciales";
import { hoyEnZona } from "@/lib/format";
import { carpetaDelVendedor, rutaEsDelVendedor } from "@/lib/fotos-producto";
import { ErrorDeIA } from "@/lib/ia-imagenes";
import { generarEscenaPublicitaria } from "@/lib/ia-publicidad";
import { titularPublicitario } from "@/lib/ia-texto";
import { RUBROS } from "@/lib/labels";
import { consultarCupoDePublicidad } from "@/lib/imagen-del-feriante";
import {
  cuandoPuedeOtra,
  cupoDePublicidad,
  DIAS_DEL_PERIODO,
  MAXIMO_PRODUCTOS_PUBLICIDAD,
  PUBLICIDADES_POR_PERIODO,
  UN_PERIODO_MS,
  type CupoDePublicidad,
} from "@/lib/publicidad";
import { requerirVendedorAprobado } from "@/lib/session";
import { almacenamiento } from "@/lib/storage";

/*
  La imagen publicitaria de «Compartir»: la IA arma una escena de campaña con
  las fotos reales de hasta tres productos, y propone un título. El texto de la
  imagen lo pone el código después (`/mi-stand/compartir/publicidad`).

  La escena se guarda en la carpeta del feriante, en `publicidad/`, porque el
  título se puede cambiar sin volver a pagar la imagen. Cuando genera otra, la
  anterior se borra.
*/

export interface EstadoPublicidad {
  ok: boolean;
  mensaje?: string;
  /** La ruta de la escena guardada. */
  fondo?: string;
  titular?: string;
  /** Cuántas le quedan después de esta. */
  restantes?: number;
  /** Desde cuándo puede otra, si ya no le quedan (ISO). */
  proxima?: string | null;
}

/**
 * Mira el tope y, si hay lugar, anota la imagen antes de pedirla. Todo en una
 * transacción con la fila del emprendedor bloqueada (`FOR UPDATE`): si pide
 * dos a la vez, el segundo pedido espera a que el primero anote, lo cuenta y
 * no pasa el tope. Sin exportar: en un archivo `"use server"` todo lo
 * exportado pasa a ser una acción.
 */
async function reservarPublicidad(
  vendedorId: string,
  ahora = new Date(),
): Promise<{ ok: true; id: string } | { ok: false; cupo: CupoDePublicidad }> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "vendedores" WHERE "id" = ${vendedorId} FOR UPDATE
    `;
    const generadas = await tx.publicidadGenerada.findMany({
      where: {
        vendedorId,
        creadoEn: { gt: new Date(ahora.getTime() - UN_PERIODO_MS) },
      },
      select: { creadoEn: true },
    });
    const cupo = cupoDePublicidad(
      generadas.map((fila) => fila.creadoEn),
      ahora,
    );
    if (cupo.restantes === 0) return { ok: false as const, cupo };
    // Con el mismo reloj con el que se cuenta (ver `reservarTandaDeLogos`).
    const fila = await tx.publicidadGenerada.create({
      data: { vendedorId, creadoEn: ahora },
      select: { id: true },
    });
    return { ok: true as const, id: fila.id };
  });
}

export async function generarPublicidad(pedido: {
  productos: string[];
  /** La escena anterior, para borrarla. */
  anterior?: string | null;
  /**
   * El estilo que está viendo en el selector. Viaja con el pedido porque
   * puede haberlo tocado recién y que todavía no se haya guardado; si no es
   * uno válido, va el que tiene guardado.
   */
  estilo?: string | null;
}): Promise<EstadoPublicidad> {
  try {
    const { vendedor } = await requerirVendedorAprobado();

    const ids = (Array.isArray(pedido.productos) ? pedido.productos : [])
      .filter((id): id is string => typeof id === "string" && id.length <= 40)
      .slice(0, MAXIMO_PRODUCTOS_PUBLICIDAD);
    if (ids.length === 0) {
      return { ok: false, mensaje: "Elegí al menos un producto." };
    }

    const productos = await prisma.producto.findMany({
      where: { id: { in: ids }, vendedorId: vendedor.id, publicado: true },
      select: { id: true, nombre: true, descripcion: true, imagenes: true },
    });
    const elegidos = ids
      .map((id) => productos.find((producto) => producto.id === id))
      .filter((producto) => producto && producto.imagenes.length > 0);
    if (elegidos.length === 0) {
      return { ok: false, mensaje: "Esos productos no tienen foto." };
    }

    // Cada foto con su producto: si una no se puede leer, sale el par entero
    // y los nombres no se corren (la escena le dice al modelo «Foto 2: …»).
    const conFoto = (
      await Promise.all(
        elegidos.map(async (producto) => ({
          producto: producto!,
          foto: (await almacenamiento.abrir(producto!.imagenes[0]!))?.contenido,
        })),
      )
    ).filter(
      (par): par is { producto: (typeof par)["producto"]; foto: Buffer } =>
        Boolean(par.foto),
    );
    const fotos = conFoto.map((par) => par.foto);
    if (fotos.length === 0) {
      return { ok: false, mensaje: "No se pudieron leer las fotos." };
    }

    const ocasion =
      proximasFechasComerciales(hoyEnZona(), 21)[0]?.nombre ?? null;
    const rubro = RUBROS[vendedor.rubro];
    const estilo = esEstiloDeImagen(pedido.estilo)
      ? pedido.estilo
      : vendedor.estiloDeImagen;

    // El tope se cuenta en la base: la ventana es de días y el proceso se
    // reinicia con cada despliegue. La imagen se anota ANTES de llamar al
    // modelo y con candado, para que dos pedidos a la vez no pasen el tope;
    // si algo falla, se borra: lo que falla no cuenta.
    const reserva = await reservarPublicidad(vendedor.id);
    if (!reserva.ok) {
      const { cupo } = reserva;
      return {
        ok: false,
        restantes: 0,
        proxima: cupo.proxima?.toISOString() ?? null,
        mensaje: `Ya generaste ${PUBLICIDADES_POR_PERIODO} imágenes en los últimos ${DIAS_DEL_PERIODO} días. Vas a poder generar otra ${cupo.proxima ? cuandoPuedeOtra(cupo.proxima) : "en unos días"}; mientras tanto podés cambiar el título y el formato de la última.`,
      };
    }

    let fondo: string;
    let titular: string;
    try {
      const [escena, propuesto] = await Promise.all([
        generarEscenaPublicitaria(fotos, {
          productos: conFoto.map((par) => par.producto.nombre),
          rubro,
          ocasion,
          estilo,
        }),
        // El título es un extra: si falla, se escribe a mano.
        titularPublicitario({
          emprendimiento: vendedor.emprendimiento,
          rubro,
          productos: conFoto.map(({ producto: p }) => ({
            nombre: p.nombre,
            descripcion: p.descripcion,
          })),
          ocasion,
        }).catch(() => ""),
      ]);
      titular = propuesto;

      const webp = await sharp(escena)
        .resize({ width: 1080, withoutEnlargement: false })
        .webp({ quality: 88 })
        .toBuffer();
      fondo = await almacenamiento.guardarBuffer(webp, "productos", {
        tipoMime: "image/webp",
        carpeta: `${carpetaDelVendedor(vendedor.id)}/publicidad`,
      });
    } catch (error) {
      await prisma.publicidadGenerada
        .deleteMany({ where: { id: reserva.id } })
        .catch(() => undefined);
      throw error;
    }

    const anterior = pedido.anterior ?? "";
    if (
      rutaEsDelVendedor(anterior, vendedor.id) &&
      anterior.includes("/publicidad/")
    ) {
      await almacenamiento.eliminar(anterior);
    }

    const despues = await consultarCupoDePublicidad(vendedor.id);

    return {
      ok: true,
      fondo,
      titular,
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
          : "No se pudo generar la imagen. Probá de nuevo en un momento.",
    };
  }
}
