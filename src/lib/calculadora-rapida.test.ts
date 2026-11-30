import { describe, expect, it } from "vitest";

import { calcularRapido, leerImporte } from "@/lib/calculadora-rapida";

describe("calcularRapido", () => {
  it("da el precio con el margen sobre el precio de venta", () => {
    // El ejemplo del pedido: 3500 + 1200, 30 % de margen y 15 % de descuento.
    const cuenta = calcularRapido({
      costo: 3500,
      gastos: 1200,
      margen: 30,
      descuento: 15,
    });
    expect(cuenta.costoTotal).toBe(4700);
    expect(cuenta.precioSugerido).toBe(6714.29);
    expect(cuenta.gananciaPorUnidad).toBe(2014.29);
    expect(cuenta.precioPromocional).toBe(5707.15);
    expect(cuenta.resultadoPromocional).toBe(1007.15);
    expect(cuenta.resignado).toBe(1007.14);
    expect(cuenta.precioRedondeado).toBe(6750);
  });

  it("avisa con un resultado negativo cuando el descuento se come la ganancia", () => {
    const cuenta = calcularRapido({
      costo: 1000,
      gastos: 0,
      margen: 10,
      descuento: 20,
    });
    expect(cuenta.resultadoPromocional).toBeLessThan(0);
  });

  it("no se va de los topes ni divide por cero", () => {
    const cuenta = calcularRapido({
      costo: 100,
      gastos: -50,
      margen: 100,
      descuento: 99,
    });
    expect(cuenta.costoTotal).toBe(100);
    expect(Number.isFinite(cuenta.precioSugerido)).toBe(true);
    expect(cuenta.precioSugerido).toBe(1000);
    expect(cuenta.precioPromocional).toBe(300);
  });
});

describe("leerImporte", () => {
  it("entiende cómo se escribe la plata acá", () => {
    expect(leerImporte("3500")).toBe(3500);
    expect(leerImporte("3.500")).toBe(3500);
    expect(leerImporte("12.000.000")).toBe(12_000_000);
    expect(leerImporte("3.500,50")).toBe(3500.5);
    expect(leerImporte("$ 1200")).toBe(1200);
    expect(leerImporte("3.5")).toBe(3.5);
  });

  it("devuelve null con lo que no es un importe", () => {
    expect(leerImporte("")).toBeNull();
    expect(leerImporte("mil")).toBeNull();
    expect(leerImporte("-200")).toBeNull();
  });
});
