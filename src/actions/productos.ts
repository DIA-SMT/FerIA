"use server";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  fotosDelProducto,
  fotosQueSobran,
  MAXIMO_FOTOS,
  FALTA_LA_FOTO,
} from "@/lib/borradores";
import { prisma } from "@/lib/db";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import {
  ejecutarAccion,
  estadoDeError,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { rutaEsDelVendedor } from "@/lib/fotos-producto";
import { guardarOrden, lugarAlFinal } from "@/lib/lugar-en-el-catalogo";
import {
  esProductoNuevo,
  imagenesDelCambio,
  leerDatos,
  proponerCambio,
} from "@/lib/revision";
import { requerirVendedorAprobado } from "@/lib/session";
import { almacenamiento } from "@/lib/storage";
import { productoSchema, type DatosProducto } from "@/lib/validations/producto";
import {
  leerVariantes,
  variantesDelCambio,
} from "@/lib/variantes-del-producto";

/*
  Los productos pasan por la revisión de la administración (ver
  `src/lib/revision.ts`): uno nuevo nace sin publicar, y los cambios a uno
  publicado esperan aprobación mientras el vecino ve el de antes. Marcarlo sin
  stock y eliminarlo, en cambio, son inmediatos: sólo sacan algo de la vista.
  Ordenar el catálogo también: cambia dónde está cada cosa, no qué se publica.
*/

function revalidarCatalogo(slug: string): void {
  revalidatePath("/mi-stand");
  revalidatePath("/stands");
  revalidatePath(`/stands/${slug}`);
  revalidatePath("/admin/revisiones");
  revalidatePath("/mi-stand/productos/borradores");
}

/** Separa un campo de rutas separadas por coma. */
function leerRutas(datos: FormData, campo: string): string[] {
  return String(datos.get(campo) ?? "")
    .split(",")
    .map((ruta) => ruta.trim())
    .filter(Boolean);
}

/**
 * Rutas de las fotos nuevas elegidas en el selector, ya subidas a Storage.
 *
 * **Se filtra por propiedad.** Las rutas viajan al cliente y vuelven en el
 * formulario, así que hay que verificar que cada una esté dentro de la carpeta
 * de quien la manda. Sin esto, un feriante podría mandar la ruta de la foto de
 * otro y hacérnosla guardar en su catálogo —o borrar, más abajo.
 */
function fotosElegidas(
  datos: FormData,
  vendedorId: string,
  yaCargadas: number,
): string[] {
  const disponibles = Math.max(0, MAXIMO_FOTOS - yaCargadas);

  return leerRutas(datos, "imagenesNuevas")
    .filter((ruta) => rutaEsDelVendedor(ruta, vendedorId))
    .slice(0, disponibles);
}

/**
 * Borra las variantes que el feriante no eligió.
 *
 * Es limpieza, no parte del negocio: si alguna falla, la operación principal
 * sigue. Mismo filtro de propiedad que arriba, y por el mismo motivo.
 */
async function descartarVariantes(
  datos: FormData,
  vendedorId: string,
): Promise<void> {
  const rutas = leerRutas(datos, "imagenesDescartadas").filter((ruta) =>
    rutaEsDelVendedor(ruta, vendedorId),
  );

  await Promise.all(rutas.map((ruta) => almacenamiento.eliminar(ruta)));
}

/** Lo que hay que hacer con `Producto.stock` al guardar la ficha. */
type CantidadDeLaFicha =
  { tocar: false } | { tocar: true; stock: number | null };

/**
 * La cantidad que dejó el formulario, sin pisar lo que pasó mientras estaba
 * abierto.
 *
 * Desde «Mis libros» una venta descuenta el stock en el momento. Si la ficha
 * del producto estaba abierta con «10» y en el medio se vendieron 2, guardarla
 * escribía 10 otra vez y la venta desaparecía del stock. Por eso el formulario
 * manda también cuánto había al abrirlo (`stockAlAbrir`): si no lo cambió, la
 * cantidad no se toca. Un servicio no lleva stock.
 */
function cantidadDeLaFicha(
  datos: FormData,
  entrada: DatosProducto,
): CantidadDeLaFicha {
  if (entrada.tipo === "SERVICIO") return { tocar: true, stock: null };
  if (entrada.stock === undefined) return { tocar: false };
  const alAbrir = datos.get("stockAlAbrir");
  if (alAbrir !== null) {
    const antes = String(alAbrir).trim() === "" ? null : Number(alAbrir);
    if ((entrada.stock ?? null) === antes) return { tocar: false };
  }
  return { tocar: true, stock: entrada.stock ?? null };
}

/**
 * Guarda la fila del producto y, si cambió la cantidad, la deja en el
 * historial de «Mis libros» como un ajuste (o el inicio del control). Con el
 * producto bloqueado, como las ventas, para que no se crucen.
 */
async function guardarConCantidad(
  productoId: string,
  vendedorId: string,
  cantidad: CantidadDeLaFicha,
  resto: Prisma.ProductoUpdateInput,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const [fila] = await tx.$queryRaw<Array<{ stock: number | null }>>`
      SELECT "stock" FROM "productos"
      WHERE "id" = ${productoId} AND "vendedorId" = ${vendedorId}
      FOR UPDATE
    `;
    await tx.producto.update({
      where: { id: productoId },
      data: { ...resto, ...(cantidad.tocar ? { stock: cantidad.stock } : {}) },
    });
    if (
      cantidad.tocar &&
      cantidad.stock !== null &&
      fila &&
      fila.stock !== cantidad.stock
    ) {
      await tx.movimientoStock.create({
        data: {
          vendedorId,
          productoId,
          tipo: fila.stock === null ? "INICIO" : "AJUSTE",
          cantidad: cantidad.stock - (fila.stock ?? 0),
          stockResultante: cantidad.stock,
          nota: "Cambiado desde la ficha del producto.",
        },
      });
    }
  });
}

export async function crearProducto(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();

    const validacion = productoSchema.safeParse(Object.fromEntries(datos));
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    const entrada = validacion.data;

    // Si se fue guardando como borrador mientras lo armaba, se manda ese
    // mismo: crear otro dejaría el borrador con las mismas fotos, y al
    // vencerse las borraría.
    const borradorId = String(datos.get("productoId") ?? "");
    const borrador = borradorId
      ? await prisma.producto.findFirst({
          where: { id: borradorId, vendedorId: vendedor.id, borrador: true },
          select: { id: true, imagenes: true },
        })
      : null;
    if (borradorId && !borrador) {
      return estadoDeError(
        "Este borrador ya no existe: se borró, o ya lo mandaste a revisión.",
      );
    }

    const imagenes = borrador
      ? fotosDelProducto({
          enElProducto: borrador.imagenes,
          conservadas: leerRutas(datos, "imagenesActuales"),
          nuevas: leerRutas(datos, "imagenesNuevas"),
          vendedorId: vendedor.id,
        })
      : fotosElegidas(datos, vendedor.id, 0);
    if (imagenes.length === 0) return estadoDeError(FALTA_LA_FOTO);

    const campos = {
      tipo: entrada.tipo,
      seccion: entrada.seccion,
      nombre: entrada.nombre,
      descripcion: entrada.descripcion,
      precio: entrada.precio,
      stock: entrada.stock,
      disponible: entrada.disponible,
      destacado: entrada.destacado,
      variantes: entrada.variantes,
      imagenes,
    };

    // Nace sin publicar: el vecino lo ve recién cuando se aprueba su alta.
    const producto = borrador
      ? await prisma.producto.update({
          where: { id: borrador.id },
          data: { ...campos, borrador: false },
          select: { id: true },
        })
      : await prisma.producto.create({
          data: {
            ...campos,
            vendedorId: vendedor.id,
            publicado: false,
            orden: await lugarAlFinal(vendedor.id),
          },
          select: { id: true },
        });
    if (borrador) {
      const sobran = fotosQueSobran({
        antes: borrador.imagenes,
        descartadas: [],
        ahora: imagenes,
        vendedorId: vendedor.id,
      });
      for (const ruta of sobran) await almacenamiento.eliminar(ruta);
    }
    await proponerCambio({
      vendedorId: vendedor.id,
      seccion: "PRODUCTO",
      productoId: producto.id,
      datos: { nuevo: true },
    });

    // Recién con el producto guardado se borran las variantes sin elegir: si el
    // guardado falla, siguen ahí y el feriante puede reintentar sin rehacerlas.
    await descartarVariantes(datos, vendedor.id);

    revalidarCatalogo(vendedor.slug);

    // A «Mi stand», al catálogo, donde se ve el producto recién agregado.
    // Quedarse en el formulario lo dejaba con el nombre y las fotos todavía
    // cargados, y un segundo toque creaba otro producto con los mismos
    // archivos: al borrar uno, el otro se quedaba sin fotos.
    redirect("/mi-stand?agregado=1#catalogo");
  });
}

export async function actualizarProducto(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();

    const productoId = String(datos.get("productoId") ?? "");
    if (!productoId)
      return estadoDeError("Falta el identificador del producto.");

    const actual = await prisma.producto.findUnique({
      where: { id: productoId },
      select: {
        id: true,
        vendedorId: true,
        imagenes: true,
        variantes: true,
        publicado: true,
      },
    });

    // Un feriante sólo puede tocar su propio catálogo.
    if (!actual || actual.vendedorId !== vendedor.id) {
      return estadoDeError("El producto no existe o no te pertenece.");
    }

    const validacion = productoSchema.safeParse(Object.fromEntries(datos));
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    const entrada = validacion.data;

    // La versión que el feriante tenía en pantalla: la propuesta pendiente si
    // había una, o la publicada. Sus fotos son las que puede conservar.
    const pendiente = actual.publicado
      ? await prisma.cambioDelStand.findFirst({
          where: { productoId, seccion: "PRODUCTO", estado: "PENDIENTE" },
          select: { datos: true },
        })
      : null;
    const propuesta = pendiente ? leerDatos("PRODUCTO", pendiente.datos) : null;
    const enRevision =
      propuesta && !esProductoNuevo(propuesta) ? propuesta : null;
    const imagenesEnPantalla = enRevision?.imagenes ?? actual.imagenes;

    // Las que el feriante dejó marcadas + las que eligió en el selector.
    const conservadas = entrada.imagenesActuales.filter((ruta) =>
      imagenesEnPantalla.includes(ruta),
    );
    const nuevas = fotosElegidas(datos, vendedor.id, conservadas.length);
    const imagenes = [...conservadas, ...nuevas];
    if (imagenes.length === 0) return estadoDeError(FALTA_LA_FOTO);

    if (!actual.publicado) {
      // Todavía no lo ve nadie: se corrige en su propia fila y vuelve a
      // revisión (si lo habían rechazado, con esto queda pendiente de nuevo).
      // Si era un borrador, deja de serlo: guardar acá es mandarlo.
      await guardarConCantidad(
        productoId,
        vendedor.id,
        cantidadDeLaFicha(datos, entrada),
        {
          borrador: false,
          tipo: entrada.tipo,
          seccion: entrada.seccion,
          nombre: entrada.nombre,
          descripcion: entrada.descripcion,
          precio: entrada.precio,
          disponible: entrada.disponible,
          destacado: entrada.destacado,
          variantes: entrada.variantes,
          imagenes,
        },
      );
      for (const ruta of actual.imagenes) {
        if (!conservadas.includes(ruta)) await almacenamiento.eliminar(ruta);
      }
      await proponerCambio({
        vendedorId: vendedor.id,
        seccion: "PRODUCTO",
        productoId,
        datos: { nuevo: true },
      });
    } else {
      // Publicado: el vecino lo sigue viendo como está hasta que se apruebe.
      // La disponibilidad, la cantidad, el precio y la sección de la carta se
      // aplican ya, como el botón «Marcar sin stock»: son el día a día del
      // puesto, no contenido nuevo, y esperar una revisión los dejaría
      // desactualizados —una carta con los precios de la semana pasada no le
      // sirve a nadie—. Las fotos publicadas que el feriante sacó no se borran
      // todavía: se siguen viendo.
      await guardarConCantidad(
        productoId,
        vendedor.id,
        cantidadDeLaFicha(datos, entrada),
        {
          disponible: entrada.disponible,
          precio: entrada.precio,
          seccion: entrada.seccion,
        },
      );
      await proponerCambio({
        vendedorId: vendedor.id,
        seccion: "PRODUCTO",
        productoId,
        datos: {
          tipo: entrada.tipo,
          nombre: entrada.nombre,
          descripcion: entrada.descripcion,
          imagenes,
          stock: entrada.stock ?? null,
          destacado: entrada.destacado,
          // Sin el campo en el formulario, las que tenía en pantalla.
          variantes:
            entrada.variantes ??
            (enRevision ? variantesDelCambio(enRevision) : undefined) ??
            leerVariantes(actual.variantes),
        },
      });
    }
    await descartarVariantes(datos, vendedor.id);

    revalidarCatalogo(vendedor.slug);

    // De vuelta al stand, para ver cómo quedó entre los demás: la edición se
    // abre desde la tarjeta del catálogo y ahí vuelve.
    redirect("/mi-stand?actualizado=1#catalogo");
  });
}

export async function eliminarProducto(datos: FormData): Promise<void> {
  const { vendedor } = await requerirVendedorAprobado();

  const productoId = String(datos.get("productoId") ?? "");
  if (!productoId) return;

  const producto = await prisma.producto.findUnique({
    where: { id: productoId },
    select: {
      vendedorId: true,
      imagenes: true,
      cambios: { select: { seccion: true, datos: true } },
    },
  });

  if (!producto || producto.vendedorId !== vendedor.id) return;

  // Se van con el producto: los cambios en revisión caen en cascada.
  await prisma.producto.delete({ where: { id: productoId } });

  const fotos = new Set([
    ...producto.imagenes,
    ...producto.cambios.flatMap((cambio) =>
      imagenesDelCambio(cambio.seccion, cambio.datos),
    ),
  ]);
  for (const ruta of fotos) {
    await almacenamiento.eliminar(ruta);
  }

  revalidarCatalogo(vendedor.slug);
}

/** Marca o desmarca un producto como disponible desde el listado. */
export async function alternarDisponibilidad(datos: FormData): Promise<void> {
  const { vendedor } = await requerirVendedorAprobado();

  const productoId = String(datos.get("productoId") ?? "");
  if (!productoId) return;

  const producto = await prisma.producto.findUnique({
    where: { id: productoId },
    select: { vendedorId: true, disponible: true },
  });

  if (!producto || producto.vendedorId !== vendedor.id) return;

  await prisma.producto.update({
    where: { id: productoId },
    data: { disponible: !producto.disponible },
  });

  revalidarCatalogo(vendedor.slug);
}

export type ResultadoDelOrden = { ok: true } | { ok: false; mensaje: string };

/** Los ids en el orden elegido. El tope es holgado: nadie tiene mil. */
const pedidoDeOrden = z.array(z.string().min(1).max(64)).max(1000);

/**
 * Guarda el orden del catálogo, desde «Ordenar catálogo». Devuelve un
 * resultado en vez de redirigir: la pantalla guarda después de cada movida y
 * se queda donde está.
 */
export async function ordenarCatalogo(
  ids: string[],
): Promise<ResultadoDelOrden> {
  try {
    const { vendedor } = await requerirVendedorAprobado();

    const pedido = pedidoDeOrden.safeParse(ids);
    if (!pedido.success) {
      return { ok: false, mensaje: "No se pudo leer el orden." };
    }

    await guardarOrden(vendedor.id, pedido.data);
    revalidarCatalogo(vendedor.slug);
    return { ok: true };
  } catch (error) {
    if (esControlDeFlujoDeNext(error)) throw error;
    console.error("[catalogo] no se pudo guardar el orden", error);
    return {
      ok: false,
      mensaje: "No se pudo guardar el orden. Probá de nuevo.",
    };
  }
}

/**
 * Prende o apaga los precios de la carta de un gastronómico. Es su decisión
 * (ver `Vendedor.preciosEnLaCarta`) y se aplica en el momento, sin revisión:
 * los precios ya están cargados en cada plato, esto sólo elige si se ven.
 */
export async function alternarPreciosEnLaCarta(): Promise<void> {
  const { vendedor } = await requerirVendedorAprobado();
  await prisma.vendedor.update({
    where: { id: vendedor.id },
    data: { preciosEnLaCarta: !vendedor.preciosEnLaCarta },
  });
  revalidarCatalogo(vendedor.slug);
}
