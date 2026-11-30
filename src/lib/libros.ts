import type { MedioPago, TipoMovimientoStock } from "@prisma/client";

import { aCentavos } from "@/lib/dinero";
import { formatearMoneda, type ValorDecimal } from "@/lib/format";

/**
 * «Mis libros»: las cuentas del cuaderno del emprendedor.
 *
 * Todo lo que suma plata, cuenta unidades o mueve el stock está acá y no en
 * las pantallas ni en las acciones, por lo mismo que los pedidos: un número
 * que se calcula en dos lugares termina dando dos números. Son funciones
 * puras, sin base, y se prueban en `libros.test.ts`.
 */

const MS_POR_DIA = 24 * 60 * 60 * 1000;

/** Dónde vive cada parte, para que las pantallas y las acciones no lo repitan. */
export const RUTAS_LIBROS = {
  resumen: "/mi-stand/libros",
  ventas: "/mi-stand/libros/ventas",
  nuevaVenta: "/mi-stand/libros/ventas/nueva",
  stock: "/mi-stand/libros/stock",
  proveedores: "/mi-stand/libros/proveedores",
} as const;

// ---------------------------------------------------------------------------
// Períodos
// ---------------------------------------------------------------------------

/** Los filtros de la lista de ventas, en el orden en que se muestran. */
export const PERIODOS = {
  hoy: "Hoy",
  semana: "Esta semana",
  mes: "Este mes",
} as const;

export type Periodo = keyof typeof PERIODOS;

/**
 * El período que pide la URL. Sin uno válido, hoy: la lista se mira sobre
 * todo en la feria, para saber cuánto se lleva vendido en el día.
 */
export function leerPeriodo(valor: unknown): Periodo {
  // `hasOwn` y no `in`: con `in`, «?periodo=toString» pasaba por un período.
  return typeof valor === "string" && Object.hasOwn(PERIODOS, valor)
    ? (valor as Periodo)
    : "hoy";
}

/**
 * Desde y hasta qué día (los dos incluidos) abarca un período.
 *
 * `hoy` es la medianoche UTC del día de Tucumán (`hoyEnZona`), igual que las
 * fechas de las ventas, que son columnas `DATE`. Por eso acá todo se cuenta
 * con los métodos UTC: con los locales, el servidor movería el día.
 *
 * La semana arranca el lunes, como la cuenta la gente y como se ordenan los
 * días en el resto de la plataforma. No hay «hasta» futuro: una venta no se
 * puede cargar en un día que todavía no llegó.
 */
export function rangoDelPeriodo(
  periodo: Periodo,
  hoy: Date,
): { desde: Date; hasta: Date } {
  switch (periodo) {
    case "hoy":
      return { desde: hoy, hasta: hoy };
    case "semana": {
      // getUTCDay: 0 es domingo. Corrido para que 0 sea lunes.
      const desdeElLunes = (hoy.getUTCDay() + 6) % 7;
      return {
        desde: new Date(hoy.getTime() - desdeElLunes * MS_POR_DIA),
        hasta: hoy,
      };
    }
    case "mes":
      return { desde: inicioDelMes(hoy), hasta: hoy };
  }
}

/** El primer día del mes de `fecha`, a medianoche UTC. */
export function inicioDelMes(fecha: Date): Date {
  return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), 1));
}

/** Si una fecha de venta cae después de hoy (las dos a medianoche UTC). */
export function esFechaFutura(fecha: Date, hoy: Date): boolean {
  return fecha.getTime() > hoy.getTime();
}

// ---------------------------------------------------------------------------
// Plata
// ---------------------------------------------------------------------------

/** Lo mínimo de una venta para hacer cuentas de plata. */
export interface LineaDeVenta {
  cantidad: number;
  precioUnitario: ValorDecimal;
}

/**
 * Lo que dejó una venta, en pesos.
 *
 * En centavos enteros, como `subtotalLinea` de los pedidos: `cantidad` es un
 * entero, así que centavos × cantidad es exacto y no hay nada que redondear.
 */
export function importeDeVenta(venta: LineaDeVenta): number {
  return (aCentavos(venta.precioUnitario) * venta.cantidad) / 100;
}

/** Suma de varias ventas, en pesos, sumando en centavos. */
export function totalDeVentas(ventas: readonly LineaDeVenta[]): number {
  return centavosDe(ventas) / 100;
}

function centavosDe(ventas: readonly LineaDeVenta[]): number {
  return ventas.reduce(
    (suma, venta) => suma + aCentavos(venta.precioUnitario) * venta.cantidad,
    0,
  );
}

export interface ResumenDeVentas {
  /** Lo que se vendió, en pesos. */
  total: number;
  /** Cuántas ventas se registraron. */
  ventas: number;
  /** Cuántas unidades salieron entre todas. */
  unidades: number;
  /**
   * Lo que deja en promedio cada venta registrada, en pesos. Cada registro es
   * una línea (un producto por una cantidad), así que si alguien se llevó dos
   * cosas distintas y se cargaron por separado, cuenta como dos.
   */
  ticketPromedio: number;
}

export function resumirVentas(
  ventas: readonly LineaDeVenta[],
): ResumenDeVentas {
  const centavos = centavosDe(ventas);
  return {
    total: centavos / 100,
    ventas: ventas.length,
    unidades: ventas.reduce((suma, venta) => suma + venta.cantidad, 0),
    // Redondeado al centavo: el promedio de $100 en tres ventas no es un
    // importe que alguien pueda cobrar.
    ticketPromedio:
      ventas.length > 0 ? Math.round(centavos / ventas.length) / 100 : 0,
  };
}

/**
 * Lee un importe como lo escribe la gente: «1500», «1.500», «1500,50»,
 * «1.500,50», «$ 12.000». Devuelve `null` si no es un número.
 *
 * El punto es el problema. En la Argentina «1.500» son mil quinientos, pero
 * el teclado numérico del celular a veces sólo ofrece punto como decimal, y ahí
 * «1500.5» es mil quinientos y medio. La regla: con coma, la coma es el decimal
 * y los puntos son de miles; sin coma, el punto es de miles sólo si separa
 * grupos de exactamente tres cifras. Nadie vende algo a $1,50 escribiendo
 * «1.500», y leerlo así le habría cobrado mil veces menos.
 */
export function leerImporte(texto: string): number | null {
  const limpio = texto.replace(/\$/g, "").replace(/\s/g, "");
  if (!limpio) return null;

  let normal: string;
  if (limpio.includes(",")) {
    normal = limpio.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) {
    normal = limpio.replace(/\./g, "");
  } else {
    normal = limpio;
  }

  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  const valor = Number(normal);
  return Number.isFinite(valor) ? valor : null;
}

/**
 * Un importe para mostrar, con centavos sólo si los tiene: «$ 1.500»,
 * «$ 1.500,50». `formatearMoneda` sin centavos redondea al peso, y en estos
 * libros $1.500,50 cobrados no pueden figurar como $1.501.
 */
export function plata(valor: number): string {
  return formatearMoneda(valor, { centavos: !Number.isInteger(valor) });
}

/**
 * Un importe para precargar en un campo de texto: con coma decimal y sin
 * puntos de miles, así `leerImporte` lo vuelve a leer igual. 1500 → «1500»,
 * 1500.5 → «1500,50».
 */
export function importeParaCampo(valor: number): string {
  return Number.isInteger(valor)
    ? String(valor)
    : valor.toFixed(2).replace(".", ",");
}

// ---------------------------------------------------------------------------
// Lo más vendido
// ---------------------------------------------------------------------------

export interface VentaConDescripcion extends LineaDeVenta {
  productoId: string | null;
  descripcion: string;
}

export interface MasVendido {
  nombre: string;
  unidades: number;
  total: number;
}

/**
 * Para juntar lo que se escribió a mano: «Alfajor de maicena», «alfajor de
 * maicena » y «Alfajor de Maicená» son lo mismo.
 */
function normalizarDescripcion(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * El producto que más salió, por unidades. Si empatan, el que dejó más plata.
 *
 * Las ventas de un producto del catálogo se juntan por su id, aunque el nombre
 * haya cambiado entre una y otra; las de texto libre, por lo escrito. Una
 * venta cuyo producto se borró queda con `productoId` en null y se junta por
 * su texto, que es el nombre que tenía.
 *
 * El nombre que se muestra es el de la primera venta del grupo: quien llama
 * las pasa de la más nueva a la más vieja, así sale el nombre de hoy.
 */
export function masVendido(
  ventas: readonly VentaConDescripcion[],
): MasVendido | null {
  const grupos = new Map<
    string,
    { nombre: string; unidades: number; centavos: number }
  >();

  for (const venta of ventas) {
    const clave = venta.productoId
      ? `producto:${venta.productoId}`
      : `texto:${normalizarDescripcion(venta.descripcion)}`;
    const grupo = grupos.get(clave) ?? {
      nombre: venta.descripcion.trim(),
      unidades: 0,
      centavos: 0,
    };
    grupo.unidades += venta.cantidad;
    grupo.centavos += aCentavos(venta.precioUnitario) * venta.cantidad;
    grupos.set(clave, grupo);
  }

  let mejor: { nombre: string; unidades: number; centavos: number } | null =
    null;
  for (const grupo of grupos.values()) {
    if (
      !mejor ||
      grupo.unidades > mejor.unidades ||
      (grupo.unidades === mejor.unidades && grupo.centavos > mejor.centavos)
    ) {
      mejor = grupo;
    }
  }

  return mejor
    ? {
        nombre: mejor.nombre,
        unidades: mejor.unidades,
        total: mejor.centavos / 100,
      }
    : null;
}

// ---------------------------------------------------------------------------
// Por día
// ---------------------------------------------------------------------------

/** Lunes primero, como en `DiaSemana`. */
export const DIAS_DE_LA_SEMANA = [
  "Lun",
  "Mar",
  "Mié",
  "Jue",
  "Vie",
  "Sáb",
  "Dom",
] as const;

export interface VentasDelDia {
  etiqueta: (typeof DIAS_DE_LA_SEMANA)[number];
  total: number;
  ventas: number;
}

/**
 * Cuánto se vendió cada día de la semana, de lunes a domingo, con los siete
 * aunque alguno esté en cero: un día sin ventas también dice algo, y que las
 * barras no cambien de lugar es lo que permite compararlas de un vistazo.
 */
export function ventasPorDiaDeLaSemana(
  ventas: readonly (LineaDeVenta & { fecha: Date })[],
): VentasDelDia[] {
  const centavos = Array<number>(7).fill(0);
  const cantidad = Array<number>(7).fill(0);

  for (const venta of ventas) {
    // `fecha` es un `DATE` a medianoche UTC: el día de la semana sale en UTC.
    const indice = (venta.fecha.getUTCDay() + 6) % 7;
    centavos[indice]! += aCentavos(venta.precioUnitario) * venta.cantidad;
    cantidad[indice]! += 1;
  }

  return DIAS_DE_LA_SEMANA.map((etiqueta, indice) => ({
    etiqueta,
    total: centavos[indice]! / 100,
    ventas: cantidad[indice]!,
  }));
}

/**
 * Ventas agrupadas por fecha, en el orden en que llegan (quien llama las pasa
 * de la más nueva a la más vieja), con el total de cada día.
 */
export function agruparPorDia<V extends LineaDeVenta & { fecha: Date }>(
  ventas: readonly V[],
): Array<{ fecha: Date; ventas: V[]; total: number }> {
  const dias = new Map<number, { fecha: Date; ventas: V[] }>();
  for (const venta of ventas) {
    const clave = venta.fecha.getTime();
    const dia = dias.get(clave) ?? { fecha: venta.fecha, ventas: [] };
    dia.ventas.push(venta);
    dias.set(clave, dia);
  }
  return [...dias.values()].map((dia) => ({
    ...dia,
    total: totalDeVentas(dia.ventas),
  }));
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------
//
// `null` es «sin control de stock» y `0` es «no me queda»: no son lo mismo
// (ver `hayUnidades` en `src/lib/pedidos.ts`). Ninguna de estas cuentas deja
// el stock por debajo de 0, que en la base además es un CHECK.

export interface DescuentoPorVenta {
  /** El stock que queda. `null` si el producto no lleva control. */
  stock: number | null;
  /** Lo que efectivamente se descontó: lo que se devuelve si se borra la venta. */
  descontado: number;
  /** Lo que se vendió de más sobre lo que figuraba. */
  faltante: number;
}

/**
 * Lo que una venta le hace al stock.
 *
 * Si vende más de lo que figura, la venta vale igual —la plata entró—, el
 * stock queda en 0 y se le avisa: lo más probable es que el número estuviera
 * desactualizado, no que haya vendido algo que no tenía.
 */
export function descontarVenta(
  stock: number | null,
  cantidad: number,
): DescuentoPorVenta {
  if (stock === null) return { stock: null, descontado: 0, faltante: 0 };
  const habia = Math.max(0, stock);
  const descontado = Math.min(habia, cantidad);
  return {
    stock: habia - descontado,
    descontado,
    faltante: cantidad - descontado,
  };
}

/**
 * El stock después de borrar una venta: vuelve lo que esa venta descontó, ni
 * más ni menos. Si mientras tanto apagó el control de stock del producto, no
 * hay nada a qué devolverlo y sigue sin control.
 */
export function devolverVenta(
  stock: number | null,
  descontado: number,
): number | null {
  if (stock === null) return null;
  return Math.max(0, stock) + Math.max(0, descontado);
}

/** El stock después de una entrada (producción o compra). */
export function sumarEntrada(stock: number, cantidad: number): number {
  return Math.max(0, stock) + cantidad;
}

/**
 * Un ajuste: contó lo que tiene y corrige el número. Lo que se guarda en el
 * movimiento es la diferencia, positiva o negativa.
 */
export function ajustarStock(
  stock: number,
  contado: number,
): { stock: number; diferencia: number } {
  const nuevo = Math.max(0, contado);
  return { stock: nuevo, diferencia: nuevo - stock };
}

/** Cuánto le salió cada unidad de una entrada, si cargó el costo total. */
export function costoUnitario(
  costo: ValorDecimal | null | undefined,
  cantidad: number,
): number | null {
  if (costo === null || costo === undefined || cantidad <= 0) return null;
  return Math.round(aCentavos(costo) / cantidad) / 100;
}

// ---------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------

const formateadorDia = new Intl.DateTimeFormat("es-AR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  // `DATE` a medianoche UTC: leída en otra zona, sería el día anterior.
  timeZone: "UTC",
});

/**
 * El título de un día en la lista de ventas: «Hoy», «Ayer» o «Sábado 28 de
 * noviembre».
 */
export function nombreDelDia(fecha: Date, hoy: Date): string {
  const dias = Math.round((hoy.getTime() - fecha.getTime()) / MS_POR_DIA);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  const texto = formateadorDia.format(fecha).replace(",", "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** «1 unidad», «3 unidades». */
export function unidades(cantidad: number): string {
  return `${cantidad} ${cantidad === 1 ? "unidad" : "unidades"}`;
}

/**
 * La nota del movimiento de una venta que vendió más de lo que figuraba:
 * «Se vendió 1 unidad más…», «Se vendieron 3 unidades más…».
 */
export function notaDeFaltante(faltante: number): string {
  return `${faltante === 1 ? "Se vendió" : "Se vendieron"} ${unidades(faltante)} más de las que figuraban.`;
}

/** Lo que se le dice después de cargar una entrada de mercadería. */
export function avisoDeEntrada(
  nombre: string,
  cantidad: number,
  stock: number,
): string {
  const entraron = cantidad === 1 ? "entró" : "entraron";
  return `Listo: ${entraron} ${unidades(cantidad)} de «${nombre}». Ahora tenés ${stock}.`;
}

/** «+3», «−2», «0»: con el signo menos tipográfico, que se lee mejor. */
export function conSigno(cantidad: number): string {
  if (cantidad > 0) return `+${cantidad}`;
  if (cantidad < 0) return `−${Math.abs(cantidad)}`;
  return "0";
}

/**
 * Lo que se le dice después de registrar una venta.
 *
 * Si tocó el stock, se lo cuenta: es la única parte de sus libros que se ve
 * afuera, y quedar en «Sin stock» en la vidriera no le puede pasar sin
 * enterarse.
 */
export function avisoDeVenta(
  nombre: string,
  cuenta: DescuentoPorVenta,
): string {
  if (cuenta.stock === null) return "Venta registrada.";

  if (cuenta.faltante > 0) {
    const vendidas = cuenta.descontado + cuenta.faltante;
    const figuraban =
      cuenta.descontado === 0
        ? `«${nombre}» figuraba sin stock`
        : `De «${nombre}» ${cuenta.descontado === 1 ? "figuraba 1" : `figuraban ${cuenta.descontado}`}`;
    return (
      `Venta registrada. ${figuraban} y vendiste ${vendidas}: ` +
      "el stock quedó en 0 y tu vidriera lo muestra «Sin stock». " +
      "Si te quedan, cargá una entrada en Stock."
    );
  }

  if (cuenta.stock === 0) {
    return `Venta registrada. Se terminó el stock de «${nombre}»: tu vidriera lo muestra «Sin stock».`;
  }

  return `Venta registrada. ${cuenta.stock === 1 ? "Te queda 1" : `Te quedan ${cuenta.stock}`} de «${nombre}».`;
}

// ---------------------------------------------------------------------------
// Etiquetas
// ---------------------------------------------------------------------------

export const TIPOS_DE_MOVIMIENTO: Record<TipoMovimientoStock, string> = {
  INICIO: "Empezó el control",
  PRODUCCION: "Producción",
  COMPRA: "Compra",
  AJUSTE: "Ajuste",
  VENTA: "Venta",
  VENTA_BORRADA: "Venta borrada",
};

/**
 * Los medios de pago, cortos para los botones del formulario de venta, que en
 * el celular van de a varios por renglón. Los largos están en `MEDIOS_PAGO`.
 */
export const MEDIOS_DE_PAGO_CORTOS: Record<MedioPago, string> = {
  EFECTIVO: "Efectivo",
  TRANSFERENCIA: "Transferencia",
  TARJETA_DEBITO: "Débito",
  TARJETA_CREDITO: "Crédito",
  OTRO: "Otro",
};
