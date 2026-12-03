import { describe, expect, it } from "vitest";

import { RUBROS } from "@/lib/labels";
import { variantesDelProducto } from "@/lib/validations/producto";
import {
  conEleccion,
  eleccionEnTexto,
  ejemploDeVariantes,
  LARGO_DE_NOMBRE,
  LARGO_DE_VALOR,
  leerVariantes,
  MAXIMO_VALORES,
  MAXIMO_VARIANTES,
  sugerenciasDeVariantes,
  sumarValores,
  variantesDelCambio,
  variantesEnTexto,
} from "@/lib/variantes-del-producto";

/*
  Las variantes de un producto: talle, color, sabor… que el vecino elige al
  consultar.
*/

describe("sumar valores a una variante", () => {
  it("suma uno o varios separados por coma o en renglones", () => {
    expect(sumarValores([], "Rosa")).toEqual(["Rosa"]);
    expect(sumarValores(["Rosa"], "Fucsia, Lila\nCeleste")).toEqual([
      "Rosa",
      "Fucsia",
      "Lila",
      "Celeste",
    ]);
  });

  it("limpia los espacios y no suma vacíos ni repetidos", () => {
    expect(sumarValores(["Rosa"], "  rosa ,  , Verde   agua ")).toEqual([
      "Rosa",
      "Verde agua",
    ]);
  });

  it("corta cada uno al largo máximo y la lista en el máximo", () => {
    const largo = "x".repeat(LARGO_DE_VALOR + 10);
    expect(sumarValores([], largo)[0]).toHaveLength(LARGO_DE_VALOR);

    const muchos = Array.from({ length: 40 }, (_, i) => `Color ${i}`).join(",");
    expect(sumarValores([], muchos)).toHaveLength(MAXIMO_VALORES);
  });
});

describe("leer las variantes", () => {
  it("limpias, sin valores repetidos ni variantes vacías", () => {
    expect(
      leerVariantes([
        { nombre: "  Talle ", valores: ["S", " m ", "M", ""] },
        { nombre: "Color", valores: [] },
        { nombre: "Sabor", valores: ["   "] },
      ]),
    ).toEqual([{ nombre: "Talle", valores: ["S", "m"] }]);
  });

  it("junta dos con el mismo nombre", () => {
    expect(
      leerVariantes([
        { nombre: "Color", valores: ["Rojo"] },
        { nombre: "color", valores: ["Azul", "rojo"] },
      ]),
    ).toEqual([{ nombre: "Color", valores: ["Rojo", "Azul"] }]);
  });

  it("ignora lo que no tiene la forma esperada", () => {
    expect(leerVariantes(null)).toEqual([]);
    expect(leerVariantes("Talle")).toEqual([]);
    expect(
      leerVariantes([
        "Talle",
        { nombre: "Talle" },
        { nombre: 3, valores: ["S", 4, null] },
      ]),
    ).toEqual([{ nombre: "", valores: ["S"] }]);
  });

  it("corta el nombre al largo máximo", () => {
    const [variante] = leerVariantes([
      { nombre: "n".repeat(LARGO_DE_NOMBRE + 5), valores: ["A"] },
    ]);
    expect(variante?.nombre).toHaveLength(LARGO_DE_NOMBRE);
  });

  it("no corta en los máximos: eso lo avisa la validación", () => {
    const muchos = Array.from({ length: 35 }, (_, i) => `C${i}`);
    expect(
      leerVariantes([{ nombre: "Color", valores: muchos }])[0]?.valores,
    ).toHaveLength(35);
  });
});

describe("las variantes de un cambio en revisión", () => {
  it("las nuevas, tal cual", () => {
    expect(
      variantesDelCambio({ variantes: [{ nombre: "Talle", valores: ["S"] }] }),
    ).toEqual([{ nombre: "Talle", valores: ["S"] }]);
  });

  it("la lista suelta de antes pasa a una variante sin nombre", () => {
    expect(variantesDelCambio({ opciones: ["Rosa", "Lila"] })).toEqual([
      { nombre: "", valores: ["Rosa", "Lila"] },
    ]);
  });

  it("sin ninguna de las dos, no opina", () => {
    expect(variantesDelCambio({})).toBeUndefined();
  });
});

describe("en texto", () => {
  it("las variantes, para la revisión y Migue", () => {
    expect(
      variantesEnTexto([
        { nombre: "Talle", valores: ["S", "M"] },
        { nombre: "", valores: ["Rosa"] },
      ]),
    ).toBe("Talle: S, M · Rosa");
    expect(variantesEnTexto([])).toBe("");
  });

  it("lo elegido, en el orden de las variantes", () => {
    expect(
      eleccionEnTexto([
        { nombre: "Talle", valor: "M" },
        { nombre: "Color", valor: "Negro" },
      ]),
    ).toBe("Talle M, Color Negro");
    // La lista suelta de antes: sólo el valor, como siempre.
    expect(eleccionEnTexto([{ nombre: "", valor: "Lila" }])).toBe("Lila");
    expect(eleccionEnTexto([])).toBeNull();
  });

  it("el producto con lo elegido, entre paréntesis", () => {
    expect(conEleccion("Remera", "Talle M, Color Negro")).toBe(
      "Remera (Talle M, Color Negro)",
    );
    expect(conEleccion("Remera", null)).toBe("Remera");
  });
});

describe("las sugerencias", () => {
  it("cada rubro tiene las suyas, con nombres que entran", () => {
    for (const rubro of Object.keys(RUBROS) as Array<keyof typeof RUBROS>) {
      const sugerencias = sugerenciasDeVariantes(rubro, "PRODUCTO");
      expect(sugerencias.length).toBeGreaterThan(0);
      for (const { nombre, valores } of sugerencias) {
        expect(nombre.length).toBeLessThanOrEqual(LARGO_DE_NOMBRE);
        for (const valor of valores) {
          expect(valor.length).toBeLessThanOrEqual(LARGO_DE_VALOR);
        }
      }
    }
  });

  it("un servicio se elige por cómo y cuánto, sea del rubro que sea", () => {
    expect(
      sugerenciasDeVariantes("INDUMENTARIA", "SERVICIO").map((s) => s.nombre),
    ).toEqual(["Modalidad", "Duración"]);
  });

  it("la ayuda nombra las primeras tres", () => {
    expect(
      ejemploDeVariantes(sugerenciasDeVariantes("INDUMENTARIA", "PRODUCTO")),
    ).toBe("Talle, talle de niño, color…");
  });
});

describe("la validación del formulario", () => {
  it("lee el JSON, y sin el campo no opina", () => {
    expect(
      variantesDelProducto.parse(
        JSON.stringify([{ nombre: "Talle", valores: ["S", "M"] }]),
      ),
    ).toEqual([{ nombre: "Talle", valores: ["S", "M"] }]);
    expect(variantesDelProducto.parse("[]")).toEqual([]);
    expect(variantesDelProducto.parse("")).toEqual([]);
    expect(variantesDelProducto.parse(undefined)).toBeUndefined();
  });

  it("avisa si no se puede leer", () => {
    expect(variantesDelProducto.safeParse("{roto").success).toBe(false);
  });

  it("avisa si pasan de los máximos", () => {
    const demasiadas = Array.from({ length: MAXIMO_VARIANTES + 1 }, (_, i) => ({
      nombre: `V${i}`,
      valores: ["A"],
    }));
    expect(
      variantesDelProducto.safeParse(JSON.stringify(demasiadas)).success,
    ).toBe(false);

    const muchos = Array.from(
      { length: MAXIMO_VALORES + 1 },
      (_, i) => `C${i}`,
    );
    expect(
      variantesDelProducto.safeParse(
        JSON.stringify([{ nombre: "Color", valores: muchos }]),
      ).success,
    ).toBe(false);
  });
});
