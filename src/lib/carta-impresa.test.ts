import { describe, expect, it } from "vitest";

import {
  A4_APAISADA,
  A5,
  agregarGrupo,
  armadoInicial,
  armadoSaneado,
  CARAS_DE_LA_HOJA,
  colorApagado,
  contraste,
  corteParejo,
  cupoDeDisenos,
  descripcionCorta,
  ESTILOS_DE_CARTA,
  esHex,
  FUERA,
  LARGO_DEL_NOMBRE_DE_GRUPO,
  luminancia,
  moverEnElGrupo,
  moverGrupo,
  paletaDesdeLosColores,
  paletaLegible,
  PERIODO_DE_DISENO_MS,
  platosNuevos,
  ponerPlato,
  precioDeCarta,
  quitarGrupo,
  renombrarGrupo,
  seccionesDeCarta,
  seccionesDelArmado,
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

describe("el armado de la carta impresa", () => {
  const conId = (id: string, seccion: string | null) => ({
    id,
    ...plato(id.toUpperCase(), seccion),
  });
  const platos = [
    conId("locro", "Platos"),
    conId("gaseosa", "Bebidas"),
    conId("tamal", "Platos"),
  ];
  const ids = platos.map((p) => p.id);
  const porId = new Map(platos.map((p) => [p.id, p]));

  it("la primera vez sale como el stand, con todo adentro", () => {
    expect(armadoInicial(platos)).toEqual({
      grupos: [
        { id: "g1", nombre: "Platos", platos: ["locro", "tamal"] },
        { id: "g2", nombre: "Bebidas", platos: ["gaseosa"] },
      ],
      fuera: [],
    });
  });

  it("al sanear, saca lo que no existe y deja cada plato en un solo lugar", () => {
    const saneado = armadoSaneado(
      {
        grupos: [
          { id: "g1", nombre: "  Para   compartir ", platos: ["locro", "x"] },
          { id: "mal id!", nombre: 7, platos: ["locro", "tamal", 3] },
          "cualquier cosa",
        ],
        fuera: ["tamal", "gaseosa", "gaseosa"],
      },
      ids,
    );
    expect(saneado).toEqual({
      grupos: [
        { id: "g1", nombre: "Para compartir", platos: ["locro"] },
        { id: "g2", nombre: "", platos: ["tamal"] },
      ],
      fuera: ["gaseosa"],
    });
  });

  it("al sanear, lo que no tiene forma de armado vuelve vacío", () => {
    expect(armadoSaneado(null, ids)).toEqual({ grupos: [], fuera: [] });
    expect(armadoSaneado({ grupos: "no", fuera: 3 }, ids)).toEqual({
      grupos: [],
      fuera: [],
    });
  });

  it("no repite ids de grupo", () => {
    const saneado = armadoSaneado(
      {
        grupos: [
          { id: "g1", nombre: "A", platos: [] },
          { id: "g1", nombre: "B", platos: [] },
        ],
      },
      ids,
    );
    expect(new Set(saneado.grupos.map((g) => g.id)).size).toBe(2);
  });

  it("los platos que no están en ningún lado son nuevos", () => {
    const armado = {
      grupos: [{ id: "g1", nombre: "Platos", platos: ["locro"] }],
      fuera: ["tamal"],
    };
    expect(platosNuevos(armado, ids)).toEqual(["gaseosa"]);
  });

  it("las secciones salen en el orden del armado, sin grupos vacíos", () => {
    const secciones = seccionesDelArmado(
      {
        grupos: [
          { id: "g2", nombre: "Bebidas", platos: ["gaseosa"] },
          { id: "g3", nombre: "Nada", platos: [] },
          { id: "g1", nombre: " ", platos: ["tamal", "locro"] },
        ],
        fuera: [],
      },
      porId,
    );
    expect(secciones.map((s) => [s.clave, s.nombre])).toEqual([
      ["g2", "Bebidas"],
      ["g1", null],
    ]);
    expect(secciones[1]!.platos.map((p) => p.nombre)).toEqual([
      "TAMAL",
      "LOCRO",
    ]);
  });

  it("mueve platos entre grupos y a «No va» sin tocar el armado de antes", () => {
    const antes = armadoInicial(platos);
    const a = ponerPlato(antes, "locro", "g2");
    expect(a.grupos.map((g) => g.platos)).toEqual([
      ["tamal"],
      ["gaseosa", "locro"],
    ]);
    const b = ponerPlato(a, "gaseosa", FUERA);
    expect(b.grupos[1]!.platos).toEqual(["locro"]);
    expect(b.fuera).toEqual(["gaseosa"]);
    const c = ponerPlato(b, "gaseosa", "g1");
    expect(c.fuera).toEqual([]);
    expect(c.grupos[0]!.platos).toEqual(["tamal", "gaseosa"]);
    expect(antes.grupos[0]!.platos).toEqual(["locro", "tamal"]);
  });

  it("ordena platos y grupos", () => {
    const antes = armadoInicial(platos);
    expect(moverEnElGrupo(antes, "g1", 1, 0).grupos[0]!.platos).toEqual([
      "tamal",
      "locro",
    ]);
    expect(moverGrupo(antes, 1, 0).grupos.map((g) => g.id)).toEqual([
      "g2",
      "g1",
    ]);
  });

  it("agrega grupos con un id libre y, al quitarlos, sus platos no se pierden", () => {
    const { armado, id } = agregarGrupo(
      moverGrupo(armadoInicial(platos), 1, 0),
    );
    expect(id).toBe("g3");
    expect(armado.grupos.at(-1)).toEqual({ id: "g3", nombre: "", platos: [] });
    const sinPlatos = quitarGrupo(armado, "g1");
    expect(sinPlatos.grupos.map((g) => g.id)).toEqual(["g2", "g3"]);
    expect(sinPlatos.fuera).toEqual(["locro", "tamal"]);
  });

  it("al renombrar, corta los nombres largos", () => {
    const largo = "x".repeat(LARGO_DEL_NOMBRE_DE_GRUPO + 10);
    expect(
      renombrarGrupo(armadoInicial(platos), "g2", largo).grupos[1]!.nombre,
    ).toHaveLength(LARGO_DEL_NOMBRE_DE_GRUPO);
  });
});

describe("el cupo de «Diseñar con IA»", () => {
  const ahora = new Date("2026-12-02T15:00:00Z");
  const haceDias = (dias: number) =>
    new Date(ahora.getTime() - dias * 24 * 3600 * 1000);

  it("son tres cada 30 días, no cada 3 como la publicidad", () => {
    expect(cupoDeDisenos([haceDias(5), haceDias(10)], ahora).restantes).toBe(1);
    expect(cupoDeDisenos([haceDias(31)], ahora).restantes).toBe(3);
  });

  it("lleno, el próximo se libera 30 días después del más viejo", () => {
    const cupo = cupoDeDisenos(
      [haceDias(2), haceDias(20), haceDias(25)],
      ahora,
    );
    expect(cupo.restantes).toBe(0);
    expect(cupo.proxima).toEqual(
      new Date(haceDias(25).getTime() + PERIODO_DE_DISENO_MS),
    );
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
