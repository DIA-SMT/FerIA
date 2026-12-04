import { describe, expect, it } from "vitest";

import {
  agregar,
  cambiarCantidad,
  conRevision,
  leerListas,
  lineasParaConsultar,
  marcarConsultada,
  MAXIMO_DE_LINEAS,
  MAXIMO_POR_LINEA,
  productosDeLasListas,
  quitar,
  sinVencidas,
  totalDeLaLista,
  unidadesTotales,
  VIGENCIA_MS,
  type LineaNueva,
  type Listas,
} from "@/lib/lista";
import { mensajeConsultaLista } from "@/lib/whatsapp";

const AHORA = 1_000_000_000;
const STAND = {
  slug: "dulces",
  emprendimiento: "Dulces",
  whatsapp: "5493811111111",
};
const OTRO = {
  slug: "mates",
  emprendimiento: "Mates",
  whatsapp: "5493812222222",
};

function linea(
  productoId: string,
  extra: Partial<LineaNueva> = {},
): LineaNueva {
  return {
    productoId,
    nombre: `Producto ${productoId}`,
    eleccion: null,
    imagen: null,
    precio: null,
    ...extra,
  };
}

function con(...pasos: Array<[typeof STAND, LineaNueva]>): Listas {
  let listas: Listas = {};
  for (const [stand, nueva] of pasos)
    listas = agregar(listas, stand, nueva, AHORA)!;
  return listas;
}

describe("agregar", () => {
  it("arma una lista por feriante", () => {
    const listas = con([STAND, linea("a")], [OTRO, linea("b")]);
    expect(Object.keys(listas)).toEqual(["dulces", "mates"]);
    expect(listas.dulces?.lineas).toHaveLength(1);
    expect(listas.dulces?.whatsapp).toBe(STAND.whatsapp);
  });

  it("el mismo producto con la misma elección suma unidades", () => {
    const listas = con([STAND, linea("a")], [STAND, linea("a")]);
    expect(listas.dulces?.lineas).toHaveLength(1);
    expect(listas.dulces?.lineas[0]?.cantidad).toBe(2);
  });

  it("con otra elección es otra línea", () => {
    const listas = con(
      [STAND, linea("a", { eleccion: "Talle M" })],
      [STAND, linea("a", { eleccion: "Talle L" })],
      [STAND, linea("a")],
    );
    expect(listas.dulces?.lineas.map((l) => l.eleccion)).toEqual([
      "Talle M",
      "Talle L",
      null,
    ]);
  });

  it("no pasa del tope de unidades por línea", () => {
    let listas: Listas = {};
    for (let i = 0; i < MAXIMO_POR_LINEA + 5; i++) {
      listas = agregar(listas, STAND, linea("a"), AHORA)!;
    }
    expect(listas.dulces?.lineas[0]?.cantidad).toBe(MAXIMO_POR_LINEA);
  });

  it("no agrega un producto distinto más allá del tope de líneas", () => {
    let listas: Listas = {};
    for (let i = 0; i < MAXIMO_DE_LINEAS; i++) {
      listas = agregar(listas, STAND, linea(`p${i}`), AHORA)!;
    }
    expect(agregar(listas, STAND, linea("otro"), AHORA)).toBeNull();
    // Sumar a una que ya está, sí.
    expect(agregar(listas, STAND, linea("p0"), AHORA)).not.toBeNull();
  });

  it("agregar después de consultar deja la lista sin consultar", () => {
    let listas = con([STAND, linea("a")]);
    listas = marcarConsultada(listas, "dulces", AHORA + 10);
    expect(listas.dulces?.consultadaEn).toBe(AHORA + 10);
    listas = agregar(listas, STAND, linea("b"), AHORA + 20)!;
    expect(listas.dulces?.consultadaEn).toBeNull();
  });
});

describe("cantidades", () => {
  it("cambia las unidades y con cero saca la línea", () => {
    let listas = con([STAND, linea("a")], [STAND, linea("b")]);
    listas = cambiarCantidad(listas, "dulces", linea("a"), 3, AHORA);
    expect(listas.dulces?.lineas[0]?.cantidad).toBe(3);
    listas = cambiarCantidad(listas, "dulces", linea("a"), 0, AHORA);
    expect(listas.dulces?.lineas.map((l) => l.productoId)).toEqual(["b"]);
  });

  it("sacar la última línea borra la lista de ese feriante", () => {
    let listas = con([STAND, linea("a")], [OTRO, linea("b")]);
    listas = quitar(listas, "dulces", linea("a"), AHORA);
    expect(Object.keys(listas)).toEqual(["mates"]);
  });

  it("cuenta las unidades de todas las listas", () => {
    let listas = con(
      [STAND, linea("a")],
      [STAND, linea("a")],
      [OTRO, linea("b")],
    );
    listas = cambiarCantidad(listas, "mates", linea("b"), 4, AHORA);
    expect(unidadesTotales(listas)).toBe(6);
  });
});

describe("vencimiento", () => {
  it("una lista se va a las dos horas del último cambio", () => {
    const listas = con([STAND, linea("a")]);
    expect(sinVencidas(listas, AHORA + VIGENCIA_MS - 1)).toBe(listas);
    expect(sinVencidas(listas, AHORA + VIGENCIA_MS)).toEqual({});
  });

  it("cada feriante tiene su propio reloj", () => {
    let listas = con([STAND, linea("a")]);
    listas = agregar(listas, OTRO, linea("b"), AHORA + VIGENCIA_MS / 2)!;
    expect(Object.keys(sinVencidas(listas, AHORA + VIGENCIA_MS))).toEqual([
      "mates",
    ]);
  });

  it("tocarla le da otras dos horas", () => {
    let listas = con([STAND, linea("a")]);
    listas = cambiarCantidad(
      listas,
      "dulces",
      linea("a"),
      2,
      AHORA + VIGENCIA_MS - 10,
    );
    expect(sinVencidas(listas, AHORA + VIGENCIA_MS + 10)).toBe(listas);
  });
});

describe("leer lo guardado", () => {
  it("devuelve lo mismo que se guardó", () => {
    const listas = con([STAND, linea("a", { precio: 100, eleccion: "Rojo" })]);
    const leido = leerListas(JSON.parse(JSON.stringify(listas)), AHORA);
    expect(leido).toEqual(listas);
  });

  it("descarta lo que no cierra y lo vencido", () => {
    expect(leerListas("basura", AHORA)).toEqual({});
    expect(leerListas([], AHORA)).toEqual({});
    const guardado = {
      sinWhatsapp: { emprendimiento: "X", actualizada: AHORA, lineas: [] },
      vencida: {
        emprendimiento: "Y",
        whatsapp: "1",
        actualizada: AHORA - VIGENCIA_MS,
        lineas: [{ productoId: "a", nombre: "A", cantidad: 1 }],
      },
      buena: {
        emprendimiento: "Z",
        whatsapp: "1",
        actualizada: AHORA,
        lineas: [
          { productoId: "a", nombre: "A", cantidad: 1 },
          { productoId: "b", nombre: "B", cantidad: 0 },
          { productoId: "c", nombre: "C", cantidad: 1.5 },
          { productoId: "a", nombre: "A repetida", cantidad: 3 },
          { productoId: "d", nombre: "D", cantidad: 500, precio: "caro" },
        ],
      },
    };
    const leido = leerListas(guardado, AHORA);
    expect(Object.keys(leido)).toEqual(["buena"]);
    expect(
      leido.buena?.lineas.map((l) => [l.productoId, l.cantidad, l.precio]),
    ).toEqual([
      ["a", 1, null],
      ["d", MAXIMO_POR_LINEA, null],
    ]);
  });
});

describe("total y consulta", () => {
  it("hay total sólo si todo tiene precio y está disponible", () => {
    let listas = con(
      [STAND, linea("a", { precio: 1000 })],
      [STAND, linea("a", { precio: 1000 })],
      [STAND, linea("b", { precio: 500 })],
    );
    expect(totalDeLaLista(listas.dulces!)).toBe(2500);
    listas = agregar(listas, STAND, linea("c"), AHORA)!;
    expect(totalDeLaLista(listas.dulces!)).toBeNull();
  });

  it("el mensaje lleva cada producto con sus unidades y su elección", () => {
    const listas = con(
      [STAND, linea("a", { nombre: "Alfajores" })],
      [STAND, linea("a", { nombre: "Alfajores" })],
      [
        STAND,
        linea("b", { nombre: "Remera", eleccion: "Talle M, Color Negro" }),
      ],
    );
    expect(
      mensajeConsultaLista("Dulces", lineasParaConsultar(listas.dulces!)),
    ).toBe(
      "¡Hola Dulces! Los vi en las Ferias Municipales de San Miguel de Tucumán y quería consultar por:\n" +
        "• 2 × Alfajores\n" +
        "• 1 × Remera (Talle M, Color Negro)",
    );
  });
});

describe("revisar contra el servidor", () => {
  it("pone al día los datos, saca lo que ya no está y no alarga la vida", () => {
    const listas = con(
      [STAND, linea("a")],
      [STAND, linea("b")],
      [OTRO, linea("c")],
    );
    expect(productosDeLasListas(listas)).toEqual(["a", "b", "c"]);
    const { listas: revisadas, quitados } = conRevision(
      listas,
      ["a", "b", "c"],
      [
        {
          id: "a",
          nombre: "Alfajores nuevos",
          imagen: "x.webp",
          precio: 900,
          disponible: false,
          stand: { ...STAND, whatsapp: "5493819999999" },
        },
      ],
    );
    expect(quitados).toEqual(["Producto b", "Producto c"]);
    expect(Object.keys(revisadas)).toEqual(["dulces"]);
    expect(revisadas.dulces?.whatsapp).toBe("5493819999999");
    expect(revisadas.dulces?.actualizada).toBe(AHORA);
    expect(revisadas.dulces?.lineas[0]).toMatchObject({
      nombre: "Alfajores nuevos",
      precio: 900,
      disponible: false,
    });
    expect(lineasParaConsultar(revisadas.dulces!)).toEqual([]);
  });

  it("lo que no se mandó a revisar queda como estaba", () => {
    const listas = con([STAND, linea("a")], [OTRO, linea("nuevo")]);
    const { listas: revisadas, quitados } = conRevision(listas, ["a"], []);
    expect(quitados).toEqual(["Producto a"]);
    expect(Object.keys(revisadas)).toEqual(["mates"]);
    expect(revisadas.mates).toEqual(listas.mates);
  });
});
