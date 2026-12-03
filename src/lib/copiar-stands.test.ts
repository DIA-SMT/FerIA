import { describe, expect, it } from "vitest";

import {
  planDeCopia,
  resumenDeCopia,
  type StandDeDestino,
  type StandDeOrigen,
} from "@/lib/copiar-stands";

const origen = (
  numero: number,
  vendedorId: string,
  habilitado = true,
): StandDeOrigen => ({
  numero,
  vendedorId,
  emprendimiento: `Emprendimiento ${vendedorId}`,
  habilitado,
});

/** Una grilla de `n` stands libres, más los ocupados que se indiquen. */
function grilla(
  n: number,
  ocupados: Record<number, string> = {},
): StandDeDestino[] {
  return Array.from({ length: n }, (_, indice) => {
    const numero = indice + 1;
    const vendedorId = ocupados[numero] ?? null;
    return {
      id: `s${numero}`,
      numero,
      vendedorId,
      emprendimiento: vendedorId ? `Emprendimiento ${vendedorId}` : null,
    };
  });
}

describe("copiar los stands de otra fecha", () => {
  it("pone a cada feriante en el mismo número", () => {
    const plan = planDeCopia([origen(3, "b"), origen(1, "a")], grilla(5));
    expect(plan.asignar).toEqual([
      { standId: "s1", vendedorId: "a", numero: 1 },
      { standId: "s3", vendedorId: "b", numero: 3 },
    ]);
    expect(plan.omitidos).toEqual([]);
  });

  it("no pisa un stand ya asignado acá", () => {
    const plan = planDeCopia([origen(2, "a")], grilla(5, { 2: "z" }));
    expect(plan.asignar).toEqual([]);
    expect(plan.omitidos).toEqual([
      {
        numero: 2,
        emprendimiento: "Emprendimiento a",
        motivo: "el stand ya es de Emprendimiento z.",
      },
    ]);
  });

  it("copiar dos veces no cambia nada", () => {
    const plan = planDeCopia(
      [origen(1, "a"), origen(2, "b")],
      grilla(5, { 1: "a", 2: "b" }),
    );
    expect(plan.asignar).toEqual([]);
    expect(plan.yaEstaban).toBe(2);
    expect(plan.omitidos).toEqual([]);
  });

  it("respeta al que ya tiene otro stand en esta fecha", () => {
    const plan = planDeCopia([origen(1, "a")], grilla(5, { 4: "a" }));
    expect(plan.asignar).toEqual([]);
    expect(plan.omitidos[0]?.motivo).toBe("ya tiene el stand 4 en esta fecha.");
  });

  it("avisa cuando esta fecha tiene menos stands", () => {
    const plan = planDeCopia([origen(21, "a")], grilla(20));
    expect(plan.omitidos[0]?.motivo).toBe("esta fecha tiene 20 stands.");
    expect(planDeCopia([origen(1, "a")], []).omitidos[0]?.motivo).toBe(
      "esta fecha no tiene stands.",
    );
  });

  it("no le da lugar al que ya no está habilitado", () => {
    const plan = planDeCopia([origen(1, "a", false)], grilla(5));
    expect(plan.asignar).toEqual([]);
    expect(plan.omitidos[0]?.motivo).toBe("ya no está habilitado en la feria.");
  });
});

describe("el resumen de la copia", () => {
  const desde = "«Sábado 5 de diciembre»";

  it("cuenta los copiados y los que ya estaban", () => {
    const plan = planDeCopia(
      [origen(1, "a"), origen(2, "b"), origen(3, "c")],
      grilla(5, { 3: "c" }),
    );
    expect(resumenDeCopia(plan, desde)).toBe(
      "Se copiaron 2 stands de «Sábado 5 de diciembre». 1 ya estaba.",
    );
  });

  it("con uno solo, en singular", () => {
    const plan = planDeCopia([origen(1, "a")], grilla(5));
    expect(resumenDeCopia(plan, desde)).toBe(
      "Se copió 1 stand de «Sábado 5 de diciembre».",
    );
  });

  it("si ya estaba todo, lo dice", () => {
    const plan = planDeCopia([origen(1, "a")], grilla(5, { 1: "a" }));
    expect(resumenDeCopia(plan, desde)).toBe(
      "Ya estaban todos copiados: no había nada para cambiar.",
    );
  });

  it("los que quedaron afuera se anuncian para resolverlos a mano", () => {
    const plan = planDeCopia(
      [origen(1, "a"), origen(2, "b"), origen(9, "c")],
      grilla(5, { 1: "a", 2: "z" }),
    );
    expect(resumenDeCopia(plan, desde)).toBe(
      "No se copió ningún stand. 1 ya estaba. Estos 2 quedaron afuera, asignalos a mano en la grilla:",
    );
  });
});
