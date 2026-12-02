import { describe, expect, it } from "vitest";

import {
  conOpcion,
  LARGO_DE_OPCION,
  leerOpciones,
  MAXIMO_OPCIONES,
  sumarOpciones,
} from "@/lib/opciones-producto";
import { opcionesDelProducto } from "@/lib/validations/producto";

/*
  Las opciones de un producto: colores, modelos o talles que el vecino elige
  al consultar.
*/

describe("sumar opciones", () => {
  it("suma una o varias separadas por coma o en renglones", () => {
    expect(sumarOpciones([], "Rosa")).toEqual(["Rosa"]);
    expect(sumarOpciones(["Rosa"], "Fucsia, Lila\nCeleste")).toEqual([
      "Rosa",
      "Fucsia",
      "Lila",
      "Celeste",
    ]);
  });

  it("limpia los espacios y no suma vacías ni repetidas", () => {
    expect(sumarOpciones(["Rosa"], "  rosa ,  , Verde   agua ")).toEqual([
      "Rosa",
      "Verde agua",
    ]);
  });

  it("corta cada una al largo máximo y la lista en el máximo", () => {
    const larga = "x".repeat(LARGO_DE_OPCION + 10);
    expect(sumarOpciones([], larga)[0]).toHaveLength(LARGO_DE_OPCION);

    const muchas = Array.from({ length: 40 }, (_, i) => `Color ${i}`).join(",");
    expect(sumarOpciones([], muchas)).toHaveLength(MAXIMO_OPCIONES);
  });
});

describe("leer las opciones del formulario", () => {
  it("una por renglón, limpias y sin repetidas", () => {
    expect(leerOpciones("Rosa\n\n fucsia \nFUCSIA\nHello  Kitty")).toEqual([
      "Rosa",
      "fucsia",
      "Hello Kitty",
    ]);
  });

  it("vacío es ninguna", () => {
    expect(leerOpciones("")).toEqual([]);
  });

  it("no corta en el máximo: eso lo avisa la validación", () => {
    const muchas = Array.from({ length: 35 }, (_, i) => `Color ${i}`);
    expect(leerOpciones(muchas.join("\n"))).toHaveLength(35);
  });
});

describe("el nombre con la opción elegida", () => {
  it("la agrega entre paréntesis, y sin elegir queda igual", () => {
    expect(conOpcion("Moño liso", "Lila")).toBe("Moño liso (Lila)");
    expect(conOpcion("Moño liso", null)).toBe("Moño liso");
  });
});

describe("la validación del formulario", () => {
  it("lee un renglón por opción, y sin el campo no opina", () => {
    expect(opcionesDelProducto.parse("Rosa\nLila")).toEqual(["Rosa", "Lila"]);
    expect(opcionesDelProducto.parse("")).toEqual([]);
    expect(opcionesDelProducto.parse(undefined)).toBeUndefined();
  });

  it("avisa si pasan del máximo", () => {
    const muchas = Array.from(
      { length: MAXIMO_OPCIONES + 1 },
      (_, i) => `C${i}`,
    );
    expect(opcionesDelProducto.safeParse(muchas.join("\n")).success).toBe(
      false,
    );
  });
});
