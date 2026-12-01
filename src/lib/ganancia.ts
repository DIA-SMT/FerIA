import { calcularCostos, datosDeCostosSchema } from "@/lib/costos";
import { aCentavos } from "@/lib/dinero";
import type { ValorDecimal } from "@/lib/format";
import type { VentaConDescripcion } from "@/lib/libros";

/*
  «¿Cuánto ganaste?» en el Resumen de «Mis libros»: lo vendido menos lo que
  cuesta hacerlo o comprarlo.

  El costo de cada producto sale de lo que el emprendedor ya cargó, sin
  pedirle nada nuevo:

  1. Su ficha de «Precios y costos» atada a ese producto: el costo por unidad
     con insumos, su hora y otros gastos. Es la cuenta completa, la que armó
     a propósito, así que manda. Si tiene más de una, la última que tocó.
  2. Si no tiene ficha, lo que le salió cada unidad la última vez que entró
     mercadería con el costo cargado (en Stock, «Entró mercadería»). Es lo que
     tiene el que revende.

  Es una estimación con el costo de hoy, no el del día de cada venta: lo dice
  la pantalla. Lo que no tiene costo conocido —escrito a mano, un producto
  borrado, uno sin ficha ni entradas con costo— no se cuenta como ganancia
  entera ni como pérdida: se aparta y se avisa cuánto es.
*/

/** Una ficha de costos atada a un producto, como sale de la base. */
export interface FichaParaCosto {
  productoId: string | null;
  actualizadoEn: Date;
  datos: unknown;
}

/** Una entrada de mercadería con su costo total, como sale de la base. */
export interface EntradaParaCosto {
  productoId: string;
  cantidad: number;
  costo: ValorDecimal | null;
  creadoEn: Date;
}

export type OrigenDelCosto = "ficha" | "entrada";

export interface CostoDelProducto {
  /** Por unidad, en pesos. */
  porUnidad: number;
  origen: OrigenDelCosto;
}

/** El costo por unidad de una ficha, o `null` si no se puede calcular. */
export function costoDeLaFicha(datos: unknown): number | null {
  const lectura = datosDeCostosSchema.safeParse(datos);
  if (!lectura.success) return null;
  const resultado = calcularCostos(lectura.data);
  if ("error" in resultado) return null;
  // Una ficha vacía da 0: eso no es «no cuesta nada», es que no la completó.
  return resultado.porUnidad.total > 0 ? resultado.porUnidad.total : null;
}

/**
 * El costo por unidad de cada producto que se puede saber. Las fichas pueden
 * venir en cualquier orden; las entradas también.
 */
export function costosPorProducto(
  fichas: readonly FichaParaCosto[],
  entradas: readonly EntradaParaCosto[],
): Map<string, CostoDelProducto> {
  const costos = new Map<string, CostoDelProducto>();

  // Las entradas primero, de la más vieja a la más nueva: la última pisa.
  const porFecha = [...entradas].sort(
    (a, b) => a.creadoEn.getTime() - b.creadoEn.getTime(),
  );
  for (const entrada of porFecha) {
    if (entrada.costo === null || entrada.cantidad <= 0) continue;
    const porUnidad = aCentavos(entrada.costo) / entrada.cantidad / 100;
    if (porUnidad <= 0) continue;
    costos.set(entrada.productoId, {
      porUnidad: Math.round(porUnidad * 100) / 100,
      origen: "entrada",
    });
  }

  // Después las fichas, también de la más vieja a la más nueva: pisan a las
  // entradas, y entre ellas gana la última que tocó.
  const fichasPorFecha = [...fichas].sort(
    (a, b) => a.actualizadoEn.getTime() - b.actualizadoEn.getTime(),
  );
  for (const ficha of fichasPorFecha) {
    if (!ficha.productoId) continue;
    const porUnidad = costoDeLaFicha(ficha.datos);
    if (porUnidad === null) continue;
    costos.set(ficha.productoId, { porUnidad, origen: "ficha" });
  }

  return costos;
}

export interface GananciaDeUnProducto {
  productoId: string;
  nombre: string;
  unidades: number;
  /** Lo vendido, en pesos. */
  vendido: number;
  /** Lo que costó lo vendido, en pesos. */
  costo: number;
  ganancia: number;
  /** Lo que deja cada unidad, en promedio, al precio al que se vendió. */
  porUnidad: number;
  origen: OrigenDelCosto;
}

export interface GananciaDelPeriodo {
  /** Lo vendido de lo que tiene costo conocido, en pesos. */
  vendido: number;
  /** Lo que costó eso, en pesos. */
  costo: number;
  /** `vendido − costo`. Negativo es que perdió. */
  ganancia: number;
  /**
   * De cada $100 vendidos (con costo conocido), cuántos le quedan. Entero;
   * `null` si no vendió nada con costo.
   */
  dePorCien: number | null;
  /** Por producto, de la que más deja a la que menos (o la que pierde). */
  productos: GananciaDeUnProducto[];
  /** Lo vendido cuyo costo no se sabe: se aparta y se avisa. */
  sinCosto: {
    total: number;
    /** Los productos del catálogo que faltan, para mandarlo a su ficha. */
    productos: Array<{ productoId: string; nombre: string; total: number }>;
    /** Lo escrito a mano o de productos borrados, que no tiene ficha posible. */
    sueltas: number;
  };
}

/**
 * La ganancia de unas ventas con los costos de `costosPorProducto`.
 *
 * Las sumas van en centavos enteros, como el resto de «Mis libros». El costo
 * por unidad tiene centavos, así que costo × unidades también es exacto.
 * El nombre que se muestra es el de la primera venta de cada producto: quien
 * llama las pasa de la más nueva a la más vieja (como a `masVendido`).
 */
export function gananciaDeVentas(
  ventas: readonly VentaConDescripcion[],
  costos: ReadonlyMap<string, CostoDelProducto>,
): GananciaDelPeriodo {
  const conCosto = new Map<
    string,
    {
      nombre: string;
      unidades: number;
      vendido: number;
      costo: number;
      origen: OrigenDelCosto;
    }
  >();
  const faltan = new Map<string, { nombre: string; total: number }>();
  let sueltas = 0;

  for (const venta of ventas) {
    const vendido = aCentavos(venta.precioUnitario) * venta.cantidad;
    const costo = venta.productoId ? costos.get(venta.productoId) : undefined;

    if (venta.productoId && costo) {
      const grupo = conCosto.get(venta.productoId) ?? {
        nombre: venta.descripcion.trim(),
        unidades: 0,
        vendido: 0,
        costo: 0,
        origen: costo.origen,
      };
      grupo.unidades += venta.cantidad;
      grupo.vendido += vendido;
      grupo.costo += Math.round(costo.porUnidad * 100) * venta.cantidad;
      conCosto.set(venta.productoId, grupo);
    } else if (venta.productoId) {
      const grupo = faltan.get(venta.productoId) ?? {
        nombre: venta.descripcion.trim(),
        total: 0,
      };
      grupo.total += vendido;
      faltan.set(venta.productoId, grupo);
    } else {
      sueltas += vendido;
    }
  }

  const productos: GananciaDeUnProducto[] = [...conCosto.entries()]
    .map(([productoId, grupo]) => ({
      productoId,
      nombre: grupo.nombre,
      unidades: grupo.unidades,
      vendido: grupo.vendido / 100,
      costo: grupo.costo / 100,
      ganancia: (grupo.vendido - grupo.costo) / 100,
      porUnidad:
        Math.round((grupo.vendido - grupo.costo) / grupo.unidades) / 100,
      origen: grupo.origen,
    }))
    .sort((a, b) => b.ganancia - a.ganancia);

  const vendido = [...conCosto.values()].reduce((s, g) => s + g.vendido, 0);
  const costo = [...conCosto.values()].reduce((s, g) => s + g.costo, 0);
  const faltantes = [...faltan.entries()]
    .map(([productoId, grupo]) => ({
      productoId,
      nombre: grupo.nombre,
      total: grupo.total / 100,
    }))
    .sort((a, b) => b.total - a.total);
  const totalFaltan = [...faltan.values()].reduce((s, g) => s + g.total, 0);

  return {
    vendido: vendido / 100,
    costo: costo / 100,
    ganancia: (vendido - costo) / 100,
    dePorCien:
      vendido > 0 ? Math.round(((vendido - costo) / vendido) * 100) : null,
    productos,
    sinCosto: {
      total: (totalFaltan + sueltas) / 100,
      productos: faltantes,
      sueltas: sueltas / 100,
    },
  };
}
