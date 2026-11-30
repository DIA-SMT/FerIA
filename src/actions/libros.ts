"use server";

import type { Prisma, TipoDeOferta } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { prisma } from "@/lib/db";
import {
  ejecutarAccion,
  estadoDeError,
  estadoDeExito,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { formatearFecha } from "@/lib/format";
import {
  ajustarStock,
  avisoDeEntrada,
  avisoDeVenta,
  conSigno,
  descontarVenta,
  devolverVenta,
  notaDeFaltante,
  RUTAS_LIBROS,
  sumarEntrada,
} from "@/lib/libros";
import { requerirVendedorAprobado } from "@/lib/session";
import {
  ajusteSchema,
  controlDeStockSchema,
  entradaSchema,
  proveedorSchema,
  ventaSchema,
} from "@/lib/validations/libros";

/*
  «Mis libros»: las ventas, el stock y los proveedores del emprendedor.

  Todo es suyo y de nadie más. Cada id que llega del navegador —producto,
  proveedor, venta— se busca junto con su `vendedorId`, así lo ajeno no se
  puede leer, mover ni borrar aunque alguien adivine el id: para la base, lo
  de otro simplemente no existe.

  El stock se toca en el momento, sin pasar por la revisión de la Dirección,
  igual que la cantidad en `actualizarProducto`: es el día a día del puesto, no
  contenido nuevo. La venta, el cambio de stock y su movimiento van en una
  sola transacción: o queda todo o no queda nada.
*/

type Transaccion = Prisma.TransactionClient;

interface ProductoBloqueado {
  id: string;
  nombre: string;
  stock: number | null;
  borrador: boolean;
  tipo: TipoDeOferta;
}

/**
 * Lee un producto del emprendedor **y lo bloquea** hasta que termine la
 * transacción. Devuelve `null` si no existe o es de otro.
 *
 * El `FOR UPDATE` es lo que vuelve segura la cuenta del stock: si el celular
 * y la compu registran a la vez dos ventas del mismo producto, la segunda
 * espera a la primera y lee el stock ya descontado. Sin el candado, las dos
 * leían 5 y las dos escribían 4.
 */
async function bloquearProducto(
  tx: Transaccion,
  productoId: string,
  vendedorId: string,
): Promise<ProductoBloqueado | null> {
  // `tipo` se pide como texto para que llegue como el string del enum, que es
  // lo que dice el tipo de arriba, sin depender de cómo lea el driver un tipo
  // propio de Postgres.
  const filas = await tx.$queryRaw<ProductoBloqueado[]>`
    SELECT "id", "nombre", "stock", "borrador", "tipo"::text AS "tipo"
    FROM "productos"
    WHERE "id" = ${productoId} AND "vendedorId" = ${vendedorId}
    FOR UPDATE
  `;
  return filas[0] ?? null;
}

/**
 * El producto de una entrada, un ajuste o el inicio del control, ya
 * bloqueado. Un borrador no está en el catálogo todavía: su stock se carga
 * desde su ficha, como el resto, y no tiene pantalla de stock acá.
 */
function productoDelCatalogo(
  producto: ProductoBloqueado | null,
): ProductoBloqueado {
  if (!producto || producto.borrador) {
    throw new Error("Ese producto no está en tu catálogo.");
  }
  return producto;
}

/** Lo que sólo cambia sus libros. */
function revalidarLibros(): void {
  revalidatePath(RUTAS_LIBROS.resumen, "layout");
}

/**
 * Lo que además cambió `Producto.stock`, que se ve afuera: con 0, la vidriera
 * muestra «Sin stock». Mismo criterio que `revalidarCatalogo` en
 * `src/actions/productos.ts`.
 */
function revalidarStock(slug: string): void {
  revalidarLibros();
  revalidatePath("/mi-stand");
  revalidatePath(`/stands/${slug}`);
}

// ---------------------------------------------------------------------------
// Ventas
// ---------------------------------------------------------------------------

/**
 * Registra una venta. No redirige: en la feria se cargan una atrás de otra, y
 * el formulario queda listo para la siguiente.
 */
export async function registrarVenta(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();

    const validacion = ventaSchema.safeParse(Object.fromEntries(datos));
    if (!validacion.success) return estadoDesdeZod(validacion.error);
    const entrada = validacion.data;

    const { nombre, cuenta } = await prisma.$transaction(async (tx) => {
      const producto = entrada.productoId
        ? await bloquearProducto(tx, entrada.productoId, vendedor.id)
        : null;
      // Un borrador no está en el catálogo todavía: no se vende.
      if (entrada.productoId && (!producto || producto.borrador)) {
        throw new Error(
          "Ese producto no está en tu catálogo. Elegí otro o escribí qué vendiste.",
        );
      }

      const cuenta = descontarVenta(producto?.stock ?? null, entrada.cantidad);
      // Con producto se guarda su nombre de hoy: si mañana lo cambia o lo
      // borra, la venta sigue diciendo qué se vendió.
      const descripcion = (producto?.nombre ?? entrada.descripcion ?? "").slice(
        0,
        140,
      );

      const venta = await tx.venta.create({
        data: {
          vendedorId: vendedor.id,
          fecha: entrada.fecha,
          productoId: producto?.id ?? null,
          descripcion,
          cantidad: entrada.cantidad,
          precioUnitario: entrada.precioUnitario,
          medioPago: entrada.medioPago,
          nota: entrada.nota,
          stockDescontado: cuenta.descontado,
        },
        select: { id: true },
      });

      if (producto && cuenta.stock !== null) {
        await tx.producto.update({
          where: { id: producto.id },
          data: { stock: cuenta.stock },
        });
        await tx.movimientoStock.create({
          data: {
            vendedorId: vendedor.id,
            productoId: producto.id,
            tipo: "VENTA",
            cantidad: -cuenta.descontado,
            stockResultante: cuenta.stock,
            ventaId: venta.id,
            nota: cuenta.faltante > 0 ? notaDeFaltante(cuenta.faltante) : null,
          },
        });
      }

      return { nombre: descripcion, cuenta };
    });

    if (cuenta.stock !== null) revalidarStock(vendedor.slug);
    else revalidarLibros();

    return estadoDeExito(avisoDeVenta(nombre, cuenta));
  });
}

/**
 * Borra una venta y devuelve al stock lo que esa venta había descontado.
 * Queda un movimiento de devolución en el historial, al lado del de la venta.
 */
export async function borrarVenta(datos: FormData): Promise<void> {
  const { vendedor } = await requerirVendedorAprobado();

  const ventaId = String(datos.get("ventaId") ?? "");
  if (!ventaId) return;

  const tocoStock = await prisma.$transaction(async (tx) => {
    const venta = await tx.venta.findFirst({
      where: { id: ventaId, vendedorId: vendedor.id },
      select: {
        id: true,
        fecha: true,
        productoId: true,
        stockDescontado: true,
      },
    });
    if (!venta) return false;

    // Se borra antes de devolver, y con `deleteMany`: si la misma venta se
    // borra dos veces a la vez, la segunda espera a la primera, borra cero
    // filas y no devuelve nada. Al revés, el stock volvía dos veces.
    const { count } = await tx.venta.deleteMany({
      where: { id: venta.id, vendedorId: vendedor.id },
    });
    if (count === 0 || !venta.productoId || venta.stockDescontado === 0) {
      return false;
    }

    const producto = await bloquearProducto(tx, venta.productoId, vendedor.id);
    const stock = producto
      ? devolverVenta(producto.stock, venta.stockDescontado)
      : null;
    // Sin producto, o con el control de stock apagado, no hay a qué devolver.
    if (!producto || stock === null) return false;

    await tx.producto.update({
      where: { id: producto.id },
      data: { stock },
    });
    await tx.movimientoStock.create({
      data: {
        vendedorId: vendedor.id,
        productoId: producto.id,
        tipo: "VENTA_BORRADA",
        cantidad: venta.stockDescontado,
        stockResultante: stock,
        nota: `Se borró la venta del ${formatearFecha(venta.fecha)}.`,
      },
    });
    return true;
  });

  if (tocoStock) revalidarStock(vendedor.slug);
  else revalidarLibros();
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

/** Una entrada: hizo más o compró. */
export async function registrarEntrada(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();

    const validacion = entradaSchema.safeParse(Object.fromEntries(datos));
    if (!validacion.success) return estadoDesdeZod(validacion.error);
    const entrada = validacion.data;

    const { nombre, stock } = await prisma.$transaction(async (tx) => {
      const producto = productoDelCatalogo(
        await bloquearProducto(tx, entrada.productoId, vendedor.id),
      );
      if (producto.stock === null) {
        throw new Error(
          "Este producto no lleva control de stock. Empezá a controlarlo primero.",
        );
      }

      const proveedor = entrada.proveedorId
        ? await tx.proveedor.findFirst({
            where: { id: entrada.proveedorId, vendedorId: vendedor.id },
            select: { id: true },
          })
        : null;
      if (entrada.proveedorId && !proveedor) {
        throw new Error("Ese proveedor no está en tu agenda.");
      }

      const stock = sumarEntrada(producto.stock, entrada.cantidad);
      await tx.producto.update({
        where: { id: producto.id },
        data: { stock },
      });
      await tx.movimientoStock.create({
        data: {
          vendedorId: vendedor.id,
          productoId: producto.id,
          tipo: entrada.tipo,
          cantidad: entrada.cantidad,
          stockResultante: stock,
          proveedorId: proveedor?.id ?? null,
          costo: entrada.costo,
          nota: entrada.nota,
        },
      });
      return { nombre: producto.nombre, stock };
    });

    revalidarStock(vendedor.slug);
    return estadoDeExito(avisoDeEntrada(nombre, entrada.cantidad, stock));
  });
}

/** Un ajuste: contó lo que tiene y corrige el número. */
export async function registrarAjuste(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();

    const validacion = ajusteSchema.safeParse(Object.fromEntries(datos));
    if (!validacion.success) return estadoDesdeZod(validacion.error);
    const entrada = validacion.data;

    const resultado = await prisma.$transaction(async (tx) => {
      const producto = productoDelCatalogo(
        await bloquearProducto(tx, entrada.productoId, vendedor.id),
      );
      if (producto.stock === null) {
        throw new Error(
          "Este producto no lleva control de stock. Empezá a controlarlo primero.",
        );
      }

      const ajuste = ajustarStock(producto.stock, entrada.stock);
      // Un ajuste que no cambia nada no deja movimiento: llenaría el
      // historial de renglones en cero.
      if (ajuste.diferencia === 0)
        return { nombre: producto.nombre, ...ajuste };

      await tx.producto.update({
        where: { id: producto.id },
        data: { stock: ajuste.stock },
      });
      await tx.movimientoStock.create({
        data: {
          vendedorId: vendedor.id,
          productoId: producto.id,
          tipo: "AJUSTE",
          cantidad: ajuste.diferencia,
          stockResultante: ajuste.stock,
          nota: entrada.nota,
        },
      });
      return { nombre: producto.nombre, ...ajuste };
    });

    if (resultado.diferencia === 0) {
      return estadoDeExito(
        `«${resultado.nombre}» ya figuraba con ${resultado.stock}: no hubo nada que corregir.`,
      );
    }

    revalidarStock(vendedor.slug);
    return estadoDeExito(
      resultado.stock === 0
        ? `Listo: «${resultado.nombre}» quedó en 0 (${conSigno(resultado.diferencia)}) y tu vidriera lo muestra «Sin stock».`
        : `Listo: «${resultado.nombre}» quedó en ${resultado.stock} (${conSigno(resultado.diferencia)}).`,
    );
  });
}

/**
 * Empieza a controlar el stock de un producto que no lo llevaba (`stock` en
 * null). Redirige a la misma pantalla, que cambia entera: de «empezá a
 * controlarlo» a las entradas, los ajustes y el historial.
 */
export async function empezarControlDeStock(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();

    const validacion = controlDeStockSchema.safeParse(
      Object.fromEntries(datos),
    );
    if (!validacion.success) return estadoDesdeZod(validacion.error);
    const entrada = validacion.data;

    await prisma.$transaction(async (tx) => {
      const producto = productoDelCatalogo(
        await bloquearProducto(tx, entrada.productoId, vendedor.id),
      );
      // Un servicio no se cuenta en unidades, y su ficha no tiene el campo:
      // al editarlo, el stock volvería a null sin que lo vea.
      if (producto.tipo === "SERVICIO") {
        throw new Error(
          "Un servicio no se cuenta en unidades: no lleva stock.",
        );
      }
      if (producto.stock !== null) {
        throw new Error("Este producto ya lleva control de stock.");
      }

      await tx.producto.update({
        where: { id: producto.id },
        data: { stock: entrada.stock },
      });
      await tx.movimientoStock.create({
        data: {
          vendedorId: vendedor.id,
          productoId: producto.id,
          tipo: "INICIO",
          cantidad: entrada.stock,
          stockResultante: entrada.stock,
        },
      });
    });

    revalidarStock(vendedor.slug);
    redirect(`${RUTAS_LIBROS.stock}/${entrada.productoId}?empezado=1`);
  });
}

// ---------------------------------------------------------------------------
// Proveedores
// ---------------------------------------------------------------------------

/** Alta o edición de un proveedor de su agenda. */
export async function guardarProveedor(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    const { vendedor } = await requerirVendedorAprobado();

    const validacion = proveedorSchema.safeParse(Object.fromEntries(datos));
    if (!validacion.success) return estadoDesdeZod(validacion.error);
    const { proveedorId, ...campos } = validacion.data;

    if (proveedorId) {
      const { count } = await prisma.proveedor.updateMany({
        where: { id: proveedorId, vendedorId: vendedor.id },
        data: campos,
      });
      if (count === 0) {
        return estadoDeError("Ese proveedor ya no está en tu agenda.");
      }
    } else {
      await prisma.proveedor.create({
        data: { ...campos, vendedorId: vendedor.id },
      });
    }

    revalidarLibros();
    redirect(`${RUTAS_LIBROS.proveedores}?guardado=1`);
  });
}

/**
 * Borra un proveedor. Las entradas que tenía cargadas quedan, sin proveedor:
 * la mercadería entró igual.
 */
export async function borrarProveedor(datos: FormData): Promise<void> {
  const { vendedor } = await requerirVendedorAprobado();

  const proveedorId = String(datos.get("proveedorId") ?? "");
  if (!proveedorId) return;

  await prisma.proveedor.deleteMany({
    where: { id: proveedorId, vendedorId: vendedor.id },
  });

  revalidarLibros();
  redirect(RUTAS_LIBROS.proveedores);
}
