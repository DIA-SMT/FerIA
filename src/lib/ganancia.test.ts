import { describe, expect, it } from "vitest";

import type { DatosDeCostos } from "@/lib/costos";
import {
  costoDeLaFicha,
  costosPorProducto,
  gananciaDeVentas,
  type CostoDelProducto,
} from "@/lib/ganancia";

/*
  «¿Cuánto ganaste?»: de dónde sale el costo de cada producto (la ficha manda,
  si no la última entrada con costo) y cómo se reparte lo vendido entre lo que
  tiene costo y lo que no.
*/

/** Una tanda de 10 con $1.000 de insumos y una hora a $2.000: $300 cada una. */
const FICHA: DatosDeCostos = {
  unidades: 10,
  insumos: [{ nombre: "Harina y dulce", precio: 1000 }],
  minutos: 60,
  valorHora: 2000,
  otros: [],
  margen: 50,
};

const venta = (
  productoId: string | null,
  descripcion: string,
  cantidad: number,
  precioUnitario: number,
) => ({ productoId, descripcion, cantidad, precioUnitario });

describe("el costo de una ficha", () => {
  it("es el costo por unidad con la hora incluida", () => {
    expect(costoDeLaFicha(FICHA)).toBe(300);
  });

  it("una ficha rota o vacía no da costo", () => {
    expect(costoDeLaFicha({ cualquier: "cosa" })).toBeNull();
    expect(
      costoDeLaFicha({ ...FICHA, insumos: [], minutos: 0, valorHora: 0 }),
    ).toBeNull();
  });
});

describe("el costo de cada producto", () => {
  const dia = (d: number) => new Date(Date.UTC(2026, 10, d));

  it("la ficha manda sobre las entradas", () => {
    const costos = costosPorProducto(
      [{ productoId: "p1", actualizadoEn: dia(1), datos: FICHA }],
      [{ productoId: "p1", cantidad: 10, costo: 1500, creadoEn: dia(20) }],
    );
    expect(costos.get("p1")).toEqual({ porUnidad: 300, origen: "ficha" });
  });

  it("sin ficha, la última entrada con costo", () => {
    const costos = costosPorProducto(
      [],
      [
        { productoId: "p2", cantidad: 12, costo: 6000, creadoEn: dia(20) },
        { productoId: "p2", cantidad: 10, costo: 4000, creadoEn: dia(5) },
        { productoId: "p2", cantidad: 5, costo: null, creadoEn: dia(25) },
      ],
    );
    expect(costos.get("p2")).toEqual({ porUnidad: 500, origen: "entrada" });
  });

  it("entre dos fichas del mismo producto, la última que tocó", () => {
    const costos = costosPorProducto(
      [
        { productoId: "p1", actualizadoEn: dia(20), datos: FICHA },
        {
          productoId: "p1",
          actualizadoEn: dia(2),
          datos: { ...FICHA, unidades: 5 },
        },
      ],
      [],
    );
    expect(costos.get("p1")?.porUnidad).toBe(300);
  });

  it("una ficha sin producto no cuenta para ninguno", () => {
    const costos = costosPorProducto(
      [{ productoId: null, actualizadoEn: dia(1), datos: FICHA }],
      [],
    );
    expect(costos.size).toBe(0);
  });

  it("los centavos se redondean", () => {
    const costos = costosPorProducto(
      [],
      [{ productoId: "p3", cantidad: 3, costo: 1000, creadoEn: dia(1) }],
    );
    expect(costos.get("p3")?.porUnidad).toBe(333.33);
  });
});

describe("la ganancia de las ventas", () => {
  const costos = new Map<string, CostoDelProducto>([
    ["alfajor", { porUnidad: 300, origen: "ficha" }],
    ["vela", { porUnidad: 2500, origen: "entrada" }],
  ]);

  it("resta el costo de lo vendido y dice cuánto queda de cada $100", () => {
    const resultado = gananciaDeVentas(
      [
        venta("alfajor", "Alfajor de maicena", 10, 500),
        venta("alfajor", "Alfajor", 2, 450),
      ],
      costos,
    );
    // 5.000 + 900 vendidos, 12 × 300 = 3.600 de costo.
    expect(resultado.vendido).toBe(5900);
    expect(resultado.costo).toBe(3600);
    expect(resultado.ganancia).toBe(2300);
    expect(resultado.dePorCien).toBe(39);
    expect(resultado.productos).toEqual([
      {
        productoId: "alfajor",
        nombre: "Alfajor de maicena",
        unidades: 12,
        vendido: 5900,
        costo: 3600,
        ganancia: 2300,
        porUnidad: 191.67,
        origen: "ficha",
      },
    ]);
    expect(resultado.sinCosto).toEqual({
      total: 0,
      productos: [],
      sueltas: 0,
    });
  });

  it("lo que se vende por debajo del costo queda último y en negativo", () => {
    const resultado = gananciaDeVentas(
      [
        venta("vela", "Vela de soja", 2, 2000),
        venta("alfajor", "Alfajor", 4, 500),
      ],
      costos,
    );
    expect(resultado.productos.map((p) => [p.nombre, p.ganancia])).toEqual([
      ["Alfajor", 800],
      ["Vela de soja", -1000],
    ]);
    expect(resultado.ganancia).toBe(-200);
    expect(resultado.dePorCien).toBe(-3);
  });

  it("aparta lo que no tiene costo y dice qué productos faltan", () => {
    const resultado = gananciaDeVentas(
      [
        venta("alfajor", "Alfajor", 1, 500),
        venta("torta", "Torta galesa", 1, 8000),
        venta("torta", "Torta galesa", 1, 8000),
        venta(null, "Bolsa de regalo", 3, 200),
      ],
      costos,
    );
    expect(resultado.vendido).toBe(500);
    expect(resultado.ganancia).toBe(200);
    expect(resultado.sinCosto).toEqual({
      total: 16_600,
      productos: [
        { productoId: "torta", nombre: "Torta galesa", total: 16_000 },
      ],
      sueltas: 600,
    });
  });

  it("sin nada con costo no inventa un porcentaje", () => {
    const resultado = gananciaDeVentas([venta(null, "Algo", 1, 100)], costos);
    expect(resultado.dePorCien).toBeNull();
    expect(resultado.productos).toEqual([]);
  });
});
