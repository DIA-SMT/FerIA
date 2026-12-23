import { describe, expect, it } from "vitest";

import { barajarConSemilla, mezclarPorStand } from "@/lib/descubri";

interface Item {
  id: string;
  stand: string;
}

function productos(stand: string, cantidad: number): Item[] {
  return Array.from({ length: cantidad }, (_, i) => ({
    id: `${stand}-${i}`,
    stand,
  }));
}

const standDe = (item: Item) => item.stand;
const claves = { standDe, idDe: (item: Item) => item.id };

describe("mezclarPorStand", () => {
  // Uno grande y varios chicos: la situación de verdad.
  const lista = [
    ...productos("grande", 40),
    ...["a", "b", "c", "d", "e", "f"].flatMap((stand) => productos(stand, 4)),
  ];

  it("devuelve los mismos productos, sin perder ni repetir", () => {
    const mezclados = mezclarPorStand(lista, claves, "2026-12-16");
    expect(mezclados).toHaveLength(lista.length);
    expect(new Set(mezclados.map((item) => item.id)).size).toBe(lista.length);
  });

  it("con la misma semilla da el mismo orden, aunque lleguen en otro orden", () => {
    const una = mezclarPorStand(lista, claves, "2026-12-16");
    const otra = mezclarPorStand([...lista].reverse(), claves, "2026-12-16");
    expect(otra.map((item) => item.id)).toEqual(una.map((item) => item.id));
  });

  it("otro día, otro orden", () => {
    const hoy = mezclarPorStand(lista, claves, "2026-12-16");
    const manana = mezclarPorStand(lista, claves, "2026-12-17");
    expect(manana.map((item) => item.id)).not.toEqual(
      hoy.map((item) => item.id),
    );
  });

  it("no pone dos del mismo stand seguidos cuando hay con qué separarlos", () => {
    const pocos = [
      ...productos("x", 3),
      ...productos("y", 3),
      ...productos("z", 3),
    ];
    for (const semilla of ["1", "2", "3", "4", "5"]) {
      const mezclados = mezclarPorStand(pocos, claves, semilla);
      for (let i = 1; i < mezclados.length; i++) {
        expect(mezclados[i]?.stand).not.toBe(mezclados[i - 1]?.stand);
      }
    }
  });

  it("el stand con muchos productos se reparte en todo el recorrido", () => {
    const mezclados = mezclarPorStand(lista, claves, "2026-12-16");
    const mitad = mezclados.slice(0, mezclados.length / 2);
    const delGrande = mitad.filter((item) => item.stand === "grande").length;
    // Son 40 de 64: en la primera mitad tienen que caer cerca de 20.
    expect(delGrande).toBeGreaterThanOrEqual(16);
    expect(delGrande).toBeLessThanOrEqual(24);
  });

  it("los stands chicos aparecen temprano", () => {
    const mezclados = mezclarPorStand(lista, claves, "2026-12-16");
    const primeros = new Set(mezclados.slice(0, 20).map(standDe));
    for (const stand of ["a", "b", "c", "d", "e", "f"]) {
      expect(primeros).toContain(stand);
    }
  });
});

describe("barajarConSemilla", () => {
  const ids = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}` }));
  const idDe = (item: { id: string }) => item.id;

  it("con la misma semilla da el mismo orden, aunque lleguen en otro orden", () => {
    const una = barajarConSemilla(ids, idDe, "2026-12-23").map(idDe);
    const otra = barajarConSemilla([...ids].reverse(), idDe, "2026-12-23").map(
      idDe,
    );
    expect(otra).toEqual(una);
    expect(new Set(una).size).toBe(30);
  });

  it("otro día, otros primeros", () => {
    const hoy = barajarConSemilla(ids, idDe, "2026-12-23").slice(0, 8);
    const manana = barajarConSemilla(ids, idDe, "2026-12-24").slice(0, 8);
    expect(manana).not.toEqual(hoy);
  });
});
