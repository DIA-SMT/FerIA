import { describe, expect, it } from "vitest";

import {
  A4_APAISADA,
  A5,
  CARAS_DE_LA_HOJA,
  colorApagado,
  contraste,
  corteParejo,
  descripcionCorta,
  ESTILOS_DE_CARTA,
  esHex,
  luminancia,
  paletaDesdeLosColores,
  paletaLegible,
  precioDeCarta,
  seccionesDeCarta,
  sinLasExcluidas,
  type PlatoDeCarta,
} from "@/lib/carta-impresa";

const BASE = ESTILOS_DE_CARTA.CALIDO.paleta;

function plato(
  nombre: string,
  seccion: string | null,
  extra: Partial<PlatoDeCarta> = {},
): PlatoDeCarta {
  return { nombre, seccion, descripcion: null, precio: null, ...extra };
}

describe("los colores de la carta", () => {
  it("reconoce sólo hexadecimales de seis cifras", () => {
    expect(esHex("#A1b2C3")).toBe(true);
    expect(esHex("#fff")).toBe(false);
    expect(esHex("rojo")).toBe(false);
    expect(esHex(null)).toBe(false);
  });

  it("mide la luminancia como las pautas de accesibilidad", () => {
    expect(luminancia("#FFFFFF")).toBeCloseTo(1);
    expect(luminancia("#000000")).toBeCloseTo(0);
    expect(contraste("#FFFFFF", "#000000")).toBeCloseTo(21);
  });

  it("los cinco estilos traen una paleta que ya se lee", () => {
    for (const estilo of Object.values(ESTILOS_DE_CARTA)) {
      expect(paletaLegible(estilo.paleta, estilo.paleta)).toEqual(
        estilo.paleta,
      );
    }
  });

  it("corrige una paleta que no se leería impresa", () => {
    const paleta = paletaLegible(
      {
        fondo: "#202020",
        texto: "#777777",
        titulos: "#EEEEEE",
        acento: "#FAFAFA",
      },
      BASE,
    );
    expect(luminancia(paleta.fondo)).toBeGreaterThanOrEqual(0.8);
    expect(contraste(paleta.texto, paleta.fondo)).toBeGreaterThanOrEqual(7);
    expect(contraste(paleta.titulos, paleta.fondo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(paleta.acento, paleta.fondo)).toBeGreaterThanOrEqual(1.8);
  });

  it("lo que no es un color se reemplaza por el de la base", () => {
    expect(
      paletaLegible({ fondo: "papel", titulos: 12, acento: "#zzzzzz" }, BASE),
    ).toEqual(BASE);
    expect(paletaLegible(null, BASE)).toEqual(BASE);
  });

  it("el color de las descripciones es más suave pero se lee", () => {
    for (const estilo of Object.values(ESTILOS_DE_CARTA)) {
      const apagado = colorApagado(estilo.paleta);
      expect(apagado).not.toBe(estilo.paleta.texto);
      expect(contraste(apagado, estilo.paleta.fondo)).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it("del logo toma el color con más color para los títulos", () => {
    // Un logo negro con un rojo: el negro es más, pero el rojo es la marca.
    const paleta = paletaDesdeLosColores(["#111111", "#C62828"], BASE);
    expect(paleta.titulos).toBe("#C62828");
    expect(paleta.fondo).toBe(BASE.fondo);
  });

  it("con un logo de un solo color, el acento es una versión más clara", () => {
    const paleta = paletaDesdeLosColores(["#1B5E20"], BASE);
    expect(paleta.titulos).toBe("#1B5E20");
    expect(paleta.acento).not.toBe(paleta.titulos);
  });

  it("sin colores medidos, queda la base", () => {
    expect(paletaDesdeLosColores([], BASE)).toEqual(BASE);
  });
});

describe("las secciones de la carta impresa", () => {
  const platos = [
    plato("Locro", "Platos"),
    plato("Gaseosa", "Bebidas"),
    plato("Tamal", "platos "),
    plato("Flan", null),
  ];

  it("se agrupan como la carta del stand, en el orden de su primer plato", () => {
    const secciones = seccionesDeCarta(platos);
    expect(secciones.map((seccion) => seccion.nombre)).toEqual([
      "Platos",
      "Bebidas",
      "Otros",
    ]);
    expect(secciones[0]!.platos.map((p) => p.nombre)).toEqual([
      "Locro",
      "Tamal",
    ]);
  });

  it("sin secciones, un solo grupo sin título", () => {
    const secciones = seccionesDeCarta([
      plato("Locro", null),
      plato("Agua", ""),
    ]);
    expect(secciones).toHaveLength(1);
    expect(secciones[0]!.nombre).toBeNull();
  });

  it("saca las que eligió sacar, por clave", () => {
    const secciones = seccionesDeCarta(platos);
    expect(
      sinLasExcluidas(secciones, ["bebidas"]).map((seccion) => seccion.nombre),
    ).toEqual(["Platos", "Otros"]);
  });

  it("corta parejo entre las dos caras de adentro, sin partir secciones", () => {
    const secciones = seccionesDeCarta([
      ...Array.from({ length: 6 }, (_, i) => plato(`E${i}`, "Empanadas")),
      ...Array.from({ length: 2 }, (_, i) => plato(`B${i}`, "Bebidas")),
      ...Array.from({ length: 3 }, (_, i) => plato(`P${i}`, "Postres")),
    ]);
    expect(corteParejo(secciones)).toBe(1);
    expect(corteParejo(secciones.slice(0, 1))).toBeNull();
  });
});

describe("los textos de cada plato", () => {
  it("de la descripción queda la primera oración", () => {
    expect(
      descripcionCorta("Con carne cortada a cuchillo. Se hornean al barro."),
    ).toBe("Con carne cortada a cuchillo.");
    expect(descripcionCorta("   ")).toBeNull();
    expect(descripcionCorta(null)).toBeNull();
  });

  it("una oración larga se corta entre palabras", () => {
    const larga =
      "Maíz blanco, porotos, zapallo, panceta, chorizo colorado, pechito de cerdo, mondongo y una salsita picante que se sirve aparte para cada uno";
    const corta = descripcionCorta(larga)!;
    expect(corta.endsWith("…")).toBe(true);
    expect(corta.length).toBeLessThanOrEqual(111);
    expect(larga.startsWith(corta.slice(0, -1))).toBe(true);
  });

  it("el precio sin centavos si no los tiene, y nada si no hay", () => {
    expect(precioDeCarta(6750)).toMatch(/^\$\s?6\.750$/);
    expect(precioDeCarta(1500.5)).toMatch(/^\$\s?1\.500,50$/);
    expect(precioDeCarta(null)).toBeNull();
    expect(precioDeCarta(0)).toBeNull();
  });
});

describe("la hoja", () => {
  it("dos A5 entran en una A4 apaisada", () => {
    expect(A5.ancho * 2).toBeLessThanOrEqual(A4_APAISADA.ancho);
    expect(A5.alto).toBeCloseTo(A4_APAISADA.alto);
  });

  it("afuera van contratapa y tapa; adentro, las dos caras de la carta", () => {
    expect(CARAS_DE_LA_HOJA).toEqual([
      { izquierda: 3, derecha: 0 },
      { izquierda: 1, derecha: 2 },
    ]);
  });
});
