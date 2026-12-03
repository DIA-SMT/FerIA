import type { TipoDeOferta } from "@prisma/client";
import { z } from "zod";

import {
  leerVariantes,
  MAXIMO_VALORES,
  MAXIMO_VARIANTES,
} from "@/lib/variantes-del-producto";
import {
  casilla,
  enteroOpcional,
  id,
  importeOpcional,
  texto,
  textoOpcional,
} from "@/lib/validations/comunes";

/**
 * Si es un producto o un servicio. Sin elegir es producto, que es lo que eran
 * todos antes de que existiera la opción.
 */
export const tipoDeOferta = z
  .enum(["PRODUCTO", "SERVICIO"] satisfies [TipoDeOferta, TipoDeOferta], {
    message: "Elegí si es un producto o un servicio.",
  })
  .default("PRODUCTO");

/**
 * Las variantes que el vecino elige (ver `src/lib/variantes-del-producto.ts`),
 * en JSON. Ausente es «el formulario no opina» y quedan como estaban, igual
 * que el precio de abajo; vacío, ninguna.
 */
export const variantesDelProducto = z
  .string()
  .optional()
  // Todo adentro del `transform` y no en `refine` aparte: en zod 3 un
  // `refine` corre aunque el JSON no se haya podido leer.
  .transform((valor, contexto) => {
    if (valor === undefined) return undefined;
    if (!valor.trim()) return [];
    let crudo: unknown;
    try {
      crudo = JSON.parse(valor);
    } catch {
      contexto.addIssue({
        code: "custom",
        message: "No se pudieron leer las variantes.",
      });
      return z.NEVER;
    }
    const lista = leerVariantes(crudo);
    if (lista.length > MAXIMO_VARIANTES) {
      contexto.addIssue({
        code: "custom",
        message: `Hasta ${MAXIMO_VARIANTES} variantes por producto.`,
      });
      return z.NEVER;
    }
    if (lista.some((variante) => variante.valores.length > MAXIMO_VALORES)) {
      contexto.addIssue({
        code: "custom",
        message: `Hasta ${MAXIMO_VALORES} valores en cada variante.`,
      });
      return z.NEVER;
    }
    return lista;
  });

/**
 * Alta y edición de un producto del catálogo del feriante.
 *
 * El precio es opcional incluso con el marketplace prendido: hay productos que
 * se hacen a medida y hay fichas que vinieron del padrón sin precio. Un
 * producto sin precio se muestra igual y se consulta por WhatsApp, como se hizo
 * siempre; lo que no se puede es ponerlo en el carrito.
 */
export const productoSchema = z.object({
  tipo: tipoDeOferta,
  nombre: texto(2, 140, "El nombre del producto"),
  descripcion: textoOpcional(1500, "La descripción"),
  /**
   * La sección de la carta («Entradas», «Bebidas»…). Sólo la dibuja el
   * formulario de un gastronómico; en los demás no llega y queda como estaba,
   * por el mismo motivo que el precio de abajo.
   */
  seccion: textoOpcional(60, "La sección").optional(),
  /*
    `.optional()` no es decorativo: con `PERMITIR_PRECIOS` apagado el formulario
    ni dibuja estos dos campos, así que no llegan en el `FormData`. Sin esto el
    `coerce` recibía `undefined`, daba NaN y el guardado fallaba entero con un
    «Revisá los datos ingresados» que no marcaba ningún campo en rojo, porque el
    campo del error no estaba en pantalla.

    Y tiene que ser `undefined`, no `null`: ausente significa «el formulario no
    opina», y Prisma lo deja como está. `null` significaría borrar el precio, que
    es lo que pasaría al editar una ficha importada con precio cargado.
  */
  precio: importeOpcional("El precio").optional(),
  stock: enteroOpcional(0, 1_000_000, "El stock").optional(),
  disponible: casilla,
  destacado: casilla,
  variantes: variantesDelProducto,
  /**
   * Imágenes ya cargadas que se conservan. Las nuevas llegan también como rutas
   * —no como archivos—: el selector de fotos ya las subió a Storage.
   */
  imagenesActuales: z
    .string()
    .optional()
    .transform((valor) =>
      valor
        ? valor
            .split(",")
            .map((ruta) => ruta.trim())
            .filter(Boolean)
        : [],
    ),
});

export type DatosProducto = z.infer<typeof productoSchema>;

export const eliminarProductoSchema = z.object({ productoId: id });

export const alternarDisponibilidadSchema = z.object({ productoId: id });
