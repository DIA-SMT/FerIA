import type { MedioPago } from "@prisma/client";
import { z } from "zod";

import { hoyEnZona } from "@/lib/format";
import { esFechaFutura, leerImporte } from "@/lib/libros";
import {
  entero,
  fecha,
  id,
  idOpcional,
  textoOpcional,
  texto,
} from "@/lib/validations/comunes";
import { normalizarWhatsapp } from "@/lib/whatsapp";

/**
 * Formularios de «Mis libros». Los ids que vienen del navegador acá sólo se
 * leen: que el producto, el proveedor o la venta sean de quien los manda lo
 * verifica cada acción contra la base (`src/actions/libros.ts`).
 */

/** Tope de unidades por movimiento: holgado, y lejos del límite de un INTEGER. */
const MAXIMO_UNIDADES = 1_000_000;

/**
 * Importe escrito como lo escribe la gente («1.500», «1500,50»): ver
 * `leerImporte`. El `importe` de `comunes.ts` leería «1.500» como 1,5.
 */
function importeEscrito(etiqueta: string) {
  return z
    .string({ required_error: `Poné ${etiqueta}.` })
    .trim()
    .min(1, `Poné ${etiqueta}.`)
    .transform((valor, ctx) => {
      const numero = leerImporte(valor);
      if (numero === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Escribí ${etiqueta} con números, por ejemplo 1500 o 1.500,50.`,
        });
        return z.NEVER;
      }
      // Al centavo, que es lo que guarda la columna: si no, «1500,555» se
      // redondearía en la base sin que nadie lo vea.
      return Math.round(numero * 100) / 100;
    })
    .pipe(z.number().max(999_999_999, "Es demasiado grande."));
}

/** Igual, pero vacío es «no lo cargó» (`null`), que no es lo mismo que 0. */
function importeEscritoOpcional(etiqueta: string) {
  return z.preprocess(
    (valor) =>
      typeof valor === "string" && valor.trim() === "" ? null : valor,
    z.union([z.null(), importeEscrito(etiqueta)]),
  );
}

export const medioDePago = z.enum(
  [
    "EFECTIVO",
    "TRANSFERENCIA",
    "TARJETA_DEBITO",
    "TARJETA_CREDITO",
    "OTRO",
  ] satisfies [MedioPago, ...MedioPago[]],
  { errorMap: () => ({ message: "Elegí cómo te pagaron." }) },
);

/** Qué se vendió: un producto de su catálogo, o lo que escribió. */
const queSeVendio = z
  .object({
    /** Un producto de su catálogo, o vacío si escribió qué vendió. */
    productoId: idOpcional,
    descripcion: textoOpcional(140, "Lo que vendiste"),
  })
  .superRefine((venta, ctx) => {
    if (!venta.productoId && !venta.descripcion) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["descripcion"],
        message: "Elegí un producto o escribí qué vendiste.",
      });
    }
  });

/**
 * Una venta. Va en dos partes unidas con `.and()` y no con un `superRefine`
 * sobre todo el objeto porque zod no corre ese `superRefine` si otro campo
 * falló: quien tocaba «Registrar venta» sin elegir producto ni poner precio
 * veía sólo lo del precio, lo arreglaba, y recién ahí le pedía el producto.
 * La intersección valida las dos partes y junta todos los errores.
 */
export const ventaSchema = z
  .object({
    fecha: fecha("La fecha")
      .refine(
        (valor) => !esFechaFutura(valor, hoyEnZona()),
        "La fecha no puede ser posterior a hoy.",
      )
      // Un año mal tipeado («0226») pasa la forma AAAA-MM-DD y ensuciaría
      // las cuentas sin que se note: no hay ventas de antes de la plataforma.
      .refine(
        (valor) => valor.getUTCFullYear() >= 2020,
        "Revisá el año de la fecha.",
      ),
    cantidad: entero(1, MAXIMO_UNIDADES, "La cantidad"),
    precioUnitario: importeEscrito("el precio"),
    medioPago: medioDePago,
    nota: textoOpcional(500, "La nota"),
  })
  .and(queSeVendio);

export type DatosVenta = z.infer<typeof ventaSchema>;

/** Una entrada de mercadería: la hizo o la compró. */
export const entradaSchema = z.object({
  productoId: id,
  tipo: z.enum(["PRODUCCION", "COMPRA"], {
    errorMap: () => ({ message: "Elegí si la hiciste o la compraste." }),
  }),
  cantidad: entero(1, MAXIMO_UNIDADES, "La cantidad"),
  proveedorId: idOpcional,
  costo: importeEscritoOpcional("el costo"),
  nota: textoOpcional(300, "La nota"),
});

/** Un ajuste: contó lo que tiene y corrige el número. */
export const ajusteSchema = z.object({
  productoId: id,
  stock: entero(0, MAXIMO_UNIDADES, "Lo que tenés"),
  nota: textoOpcional(300, "La nota"),
});

/** Prender el control de stock de un producto que no lo tenía. */
export const controlDeStockSchema = z.object({
  productoId: id,
  stock: entero(0, MAXIMO_UNIDADES, "Lo que tenés"),
});

/**
 * Teléfono o WhatsApp de un proveedor. Si es un celular argentino se guarda
 * normalizado para `wa.me`; si no (un fijo raro, un número de afuera), tal
 * cual: es una agenda, y un número que no sirve para WhatsApp igual sirve para
 * llamar.
 */
const telefonoDeProveedor = textoOpcional(40, "El teléfono").transform(
  (valor) => (valor ? (normalizarWhatsapp(valor) ?? valor) : null),
);

export const proveedorSchema = z.object({
  proveedorId: idOpcional,
  nombre: texto(2, 120, "El nombre"),
  provee: textoOpcional(200, "Lo que te provee"),
  telefono: telefonoDeProveedor,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160, "El correo es demasiado largo.")
    .optional()
    .transform((valor) => (valor && valor.length > 0 ? valor : null))
    .refine(
      (valor) => valor === null || z.string().email().safeParse(valor).success,
      { message: "El correo no es válido." },
    ),
  notas: textoOpcional(1000, "Las notas"),
});
