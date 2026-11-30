import { describe, expect, it } from "vitest";

import {
  agruparPorSeccion,
  esCarta,
  filtroDeSecciones,
  FILTRO_DISPONIBLES,
  FILTRO_ESTADO,
  FILTRO_TIPO,
  gruposParaMostrar,
  mover,
  ordenarParaMostrar,
  ordenSaneado,
  pasaElFiltro,
  valoresDelDueno,
  valoresPublicos,
} from "@/lib/catalogo";

describe("mover", () => {
  it("sube un elemento un lugar", () => {
    expect(mover(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
  });

  it("lo lleva al principio", () => {
    expect(mover(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
  });

  it("no se pasa de los bordes", () => {
    expect(mover(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(mover(["a", "b", "c"], 2, 9)).toEqual(["a", "b", "c"]);
  });

  it("no toca la lista original", () => {
    const lista = ["a", "b"];
    mover(lista, 1, 0);
    expect(lista).toEqual(["a", "b"]);
  });
});

describe("ordenSaneado", () => {
  it("respeta el orden pedido", () => {
    expect(ordenSaneado(["c", "a", "b"], ["a", "b", "c"])).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  it("descarta lo que no es del catálogo y lo repetido", () => {
    // Un id de otro feriante no puede colarse en el orden de este.
    expect(ordenSaneado(["b", "ajeno", "b", "a"], ["a", "b"])).toEqual([
      "b",
      "a",
    ]);
  });

  it("deja al final lo que faltaba, en el orden en que estaba", () => {
    // Se agregó uno en otra pestaña mientras ordenaba.
    expect(ordenSaneado(["c", "a"], ["a", "b", "c", "d"])).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });
});

describe("filtros", () => {
  const poncho = valoresPublicos({ tipo: "PRODUCTO", hayUnidades: true });
  const taller = valoresPublicos({ tipo: "SERVICIO", hayUnidades: true });
  const agotado = valoresPublicos({ tipo: "PRODUCTO", hayUnidades: false });

  it("sin nada elegido pasa todo", () => {
    expect(pasaElFiltro(agotado, {})).toBe(true);
  });

  it("tiene que cumplir todos los grupos elegidos", () => {
    const seleccion = { tipo: "PRODUCTO", disponibilidad: "disponible" };
    expect(pasaElFiltro(poncho, seleccion)).toBe(true);
    expect(pasaElFiltro(agotado, seleccion)).toBe(false);
    expect(pasaElFiltro(taller, seleccion)).toBe(false);
  });

  it("no ofrece un filtro que no cambiaría nada", () => {
    // Un stand con sólo productos, todos disponibles: no hay qué filtrar.
    const grupos = gruposParaMostrar(
      [FILTRO_TIPO, FILTRO_DISPONIBLES],
      [poncho, poncho],
    );
    expect(grupos).toEqual([]);
  });

  it("ofrece sólo las opciones que tienen algo, con cuántos", () => {
    const grupos = gruposParaMostrar(
      [FILTRO_TIPO, FILTRO_DISPONIBLES],
      [poncho, taller, agotado],
    );
    expect(grupos.map((grupo) => grupo.clave)).toEqual([
      "tipo",
      "disponibilidad",
    ]);
    expect(grupos[0]?.opciones).toEqual([
      { valor: "PRODUCTO", etiqueta: "Productos", cuantos: 2 },
      { valor: "SERVICIO", etiqueta: "Servicios", cuantos: 1 },
    ]);
  });
});

describe("valoresDelDueno", () => {
  it("un publicado con un cambio en revisión está en los dos estados", () => {
    const valores = valoresDelDueno({
      tipo: "PRODUCTO",
      borrador: false,
      publicado: true,
      disponible: false,
      revision: "PENDIENTE",
    });
    expect(valores.estado).toEqual(["publicado", "revision", "sin-stock"]);
    expect(pasaElFiltro(valores, { estado: "revision" })).toBe(true);
  });

  it("uno nuevo que no se aprobó no figura como publicado", () => {
    const valores = valoresDelDueno({
      tipo: "SERVICIO",
      borrador: false,
      publicado: false,
      disponible: true,
      revision: "RECHAZADO",
    });
    expect(valores.estado).toEqual(["rechazado"]);
  });

  it("un borrador es sólo borrador", () => {
    const valores = valoresDelDueno({
      tipo: "PRODUCTO",
      borrador: true,
      publicado: false,
      disponible: true,
      revision: null,
    });
    expect(valores.estado).toEqual(["borrador"]);
    expect(gruposParaMostrar([FILTRO_ESTADO], [valores, valores])).toEqual([]);
  });
});

describe("la carta", () => {
  it("es de los gastronómicos", () => {
    expect(esCarta("GASTRONOMIA")).toBe(true);
    expect(esCarta("ARTESANIAS")).toBe(false);
  });

  it("agrupa por sección en el orden del primer plato de cada una", () => {
    const grupos = agruparPorSeccion([
      { id: "1", seccion: "Empanadas" },
      { id: "2", seccion: "Bebidas" },
      { id: "3", seccion: "empanadas " },
      { id: "4", seccion: null },
    ]);
    expect(
      grupos.map((grupo) => [grupo.seccion, grupo.items.map((i) => i.id)]),
    ).toEqual([
      ["Empanadas", ["1", "3"]],
      ["Bebidas", ["2"]],
      ["Otros", ["4"]],
    ]);
  });

  it("sin secciones es una sola lista, sin título", () => {
    expect(agruparPorSeccion([{ seccion: null }, { seccion: " " }])).toEqual([
      { seccion: null, items: [{ seccion: null }, { seccion: " " }] },
    ]);
    expect(agruparPorSeccion([])).toEqual([]);
  });

  it("el filtro por sección usa las secciones de esta carta", () => {
    const filtro = filtroDeSecciones([
      { seccion: "Pizzas" },
      { seccion: "Bebidas" },
      { seccion: "pizzas" },
    ]);
    expect(filtro.opciones).toEqual([
      { valor: "pizzas", etiqueta: "Pizzas" },
      { valor: "bebidas", etiqueta: "Bebidas" },
    ]);
  });
});

describe("ordenarParaMostrar", () => {
  const items = [
    { id: "a", seccion: "Pizzas", hay: false },
    { id: "b", seccion: "Bebidas", hay: true },
    { id: "c", seccion: "Pizzas", hay: true },
    { id: "d", seccion: "Bebidas", hay: false },
  ];
  const hay = (item: { hay: boolean }) => item.hay;

  it("en el catálogo manda lo que no hay al final de todo", () => {
    expect(
      ordenarParaMostrar(items, { carta: false, hay }).map((i) => i.id),
    ).toEqual(["b", "c", "a", "d"]);
  });

  it("en la carta, al final de su sección, sin mover las secciones", () => {
    // «Pizzas» sigue primero aunque su primer plato esté agotado.
    expect(
      ordenarParaMostrar(items, { carta: true, hay }).map((i) => i.id),
    ).toEqual(["c", "a", "b", "d"]);
  });
});
