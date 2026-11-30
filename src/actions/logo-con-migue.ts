"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";

import { esControlDeFlujoDeNext } from "@/lib/errores";
import {
  ejecutarAccion,
  estadoDeError,
  estadoDeExito,
  type EstadoFormulario,
} from "@/lib/form";
import { ErrorDeIA } from "@/lib/ia-imagenes";
import { generarPropuestaDeLogo } from "@/lib/ia-logo";
import { comprimirImagen, LADO_LOGO } from "@/lib/imagenes";
import { RUBROS } from "@/lib/labels";
import {
  DIAS_DEL_PERIODO_DE_LOGOS,
  promptDelLogo,
  PROPUESTAS_POR_TANDA,
  respuestasDelLogoSchema,
  TANDAS_DE_LOGOS_POR_PERIODO,
} from "@/lib/logo-con-migue";
import {
  anotarPropuesta,
  borrarPropuestas,
  carpetaDePropuestas,
  cerrarTanda,
  consultarCupoDeLogos,
  esPropuestaDelEmprendedor,
  podarPropuestasSinFrenar,
  propuestasDelEmprendedor,
  reservarTandaDeLogos,
} from "@/lib/logos-del-emprendedor";
import { cuandoPuedeOtra } from "@/lib/publicidad";
import { proponerCambio } from "@/lib/revision";
import { requerirVendedorAprobado } from "@/lib/session";
import { almacenamiento } from "@/lib/storage";

/*
  «Crear mi logo con Migue»: con las respuestas, el modelo de imagen arma tres
  propuestas; el emprendedor elige una y pasa a ser su logo por la revisión de
  siempre, igual que si lo hubiera subido con la cámara de «Mi stand».

  `maxDuration` va en la página (`/mi-stand/logo`): un archivo `"use server"`
  sólo puede exportar funciones async.
*/

export interface EstadoPropuestasDeLogo {
  ok: boolean;
  mensaje?: string;
  /** Todas las que puede elegir, de la más nueva a la más vieja. */
  propuestas?: string[];
  /** Cuántas tandas le quedan después de esta. */
  restantes?: number;
  /** Desde cuándo puede otra, si ya no le quedan (ISO). */
  proxima?: string | null;
}

/**
 * Cuadrada y sobre blanco aunque el modelo se desvíe un poco: un logo se
 * muestra siempre en un cuadrado o en un círculo. Sin exportar: en un archivo
 * `"use server"` todo lo exportado pasa a ser una acción.
 */
async function propuestaCuadrada(imagen: Buffer): Promise<Buffer> {
  return sharp(imagen, { failOn: "none" })
    .resize(1024, 1024, { fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .webp({ quality: 90 })
    .toBuffer();
}

/** Arma una tanda de propuestas con las respuestas que le dio a Migue. */
export async function generarPropuestasDeLogo(
  respuestas: unknown,
): Promise<EstadoPropuestasDeLogo> {
  try {
    const { vendedor } = await requerirVendedorAprobado();

    const validacion = respuestasDelLogoSchema.safeParse(respuestas);
    if (!validacion.success) {
      return {
        ok: false,
        mensaje:
          validacion.error.issues[0]?.message ??
          "Revisá las respuestas y probá de nuevo.",
      };
    }

    // Las de todos que pasaron la semana sin elegirse: limpieza, no frena.
    await podarPropuestasSinFrenar();

    // El tope se cuenta y la tanda se anota ANTES de llamar al modelo, en una
    // transacción con candado: dos pedidos a la vez no pasan el tope. Si
    // fallan las tres, la tanda se borra y no cuenta.
    const reserva = await reservarTandaDeLogos(vendedor.id);
    if (!reserva.ok) {
      const { cupo } = reserva;
      return {
        ok: false,
        restantes: 0,
        proxima: cupo.proxima?.toISOString() ?? null,
        mensaje: `Ya pediste ${TANDAS_DE_LOGOS_POR_PERIODO} tandas de propuestas en los últimos ${DIAS_DEL_PERIODO_DE_LOGOS} días. Vas a poder pedir otra ${cupo.proxima ? cuandoPuedeOtra(cupo.proxima) : "en unos días"}; mientras tanto podés elegir entre las que ya tenés.`,
      };
    }

    const datos = {
      emprendimiento: vendedor.emprendimiento,
      rubro: RUBROS[vendedor.rubro],
    };
    // Las tres a la vez: cada una tarda lo que tarda una sola. Cada una se
    // guarda y se anota en la tanda apenas llega, así ninguna queda suelta
    // en el almacenamiento si algo se corta a mitad de camino.
    const resultados = await Promise.allSettled(
      Array.from({ length: PROPUESTAS_POR_TANDA }, async (_, variante) => {
        const imagen = await generarPropuestaDeLogo(
          promptDelLogo(validacion.data, datos, variante),
        );
        const ruta = await almacenamiento.guardarBuffer(
          await propuestaCuadrada(imagen),
          "productos",
          { tipoMime: "image/webp", carpeta: carpetaDePropuestas(vendedor.id) },
        );
        await anotarPropuesta(reserva.tandaId, ruta);
        return ruta;
      }),
    );

    const rutas = resultados.flatMap((resultado) =>
      resultado.status === "fulfilled" ? [resultado.value] : [],
    );
    for (const resultado of resultados) {
      if (resultado.status === "rejected") {
        console.error("[logos] falló una propuesta", resultado.reason);
      }
    }
    await cerrarTanda(reserva.tandaId, rutas);

    if (rutas.length === 0) {
      const error = resultados.find(
        (resultado): resultado is PromiseRejectedResult =>
          resultado.status === "rejected",
      )?.reason;
      const cupo = await consultarCupoDeLogos(vendedor.id);
      return {
        ok: false,
        restantes: cupo.restantes,
        proxima: cupo.proxima?.toISOString() ?? null,
        mensaje:
          error instanceof ErrorDeIA
            ? `${error.message.replace(/\.?\s*$/, ".")} No se descontó de tus tandas.`
            : "No se pudieron armar las propuestas, y no se descontó de tus tandas. Probá de nuevo en un momento.",
      };
    }

    const [propuestas, despues] = await Promise.all([
      propuestasDelEmprendedor(vendedor.id),
      consultarCupoDeLogos(vendedor.id),
    ]);

    return {
      ok: true,
      propuestas,
      restantes: despues.restantes,
      proxima: despues.proxima?.toISOString() ?? null,
      mensaje:
        rutas.length < PROPUESTAS_POR_TANDA
          ? `Salieron ${rutas.length === 1 ? "1 propuesta" : `${rutas.length} propuestas`} de ${PROPUESTAS_POR_TANDA}: las otras fallaron.`
          : undefined,
    };
  } catch (error) {
    if (esControlDeFlujoDeNext(error)) throw error;
    return {
      ok: false,
      mensaje:
        error instanceof ErrorDeIA
          ? error.message
          : "No se pudieron armar las propuestas. Probá de nuevo en un momento.",
    };
  }
}

/**
 * Se queda con una propuesta: la manda a revisión como su logo nuevo, igual
 * que `actualizarSeccionDelStand` con la sección `logo`, y borra las demás.
 *
 * La elegida se copia comprimida a `vendedores/`, donde van los logos subidos
 * a mano: así un logo hecho con Migue no se distingue de otro, y la carpeta de
 * propuestas queda vacía.
 */
export async function elegirPropuestaDeLogo(
  ruta: string,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();

    // La ruta viene del navegador: tiene que ser una de sus propuestas
    // guardadas, no cualquier archivo del bucket.
    if (
      typeof ruta !== "string" ||
      !(await esPropuestaDelEmprendedor(vendedor.id, ruta))
    ) {
      return estadoDeError(
        "Esa propuesta ya no está guardada. Pedí otras y elegí de nuevo.",
      );
    }

    const archivo = await almacenamiento.abrir(ruta);
    if (!archivo) {
      return estadoDeError("No se pudo leer la propuesta. Probá de nuevo.");
    }

    const logo = await almacenamiento.guardarBuffer(
      await comprimirImagen(archivo.contenido, LADO_LOGO),
      "vendedores",
    );
    await proponerCambio({
      vendedorId: vendedor.id,
      seccion: "LOGO",
      datos: { logo },
    });
    await borrarPropuestas(vendedor.id);

    revalidatePath("/mi-stand");
    revalidatePath("/mi-stand/logo");
    revalidatePath("/admin/revisiones");
    return estadoDeExito(
      "¡Listo! Tu logo nuevo quedó en revisión. Los vecinos lo van a ver cuando la Dirección lo apruebe.",
    );
  });
}
