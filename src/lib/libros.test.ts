import { afterEach, describe, expect, it, vi } from "vitest";

import {
  agruparPorDia,
  ajustarStock,
  avisoDeEntrada,
  avisoDeVenta,
  conSigno,
  costoUnitario,
  descontarVenta,
  devolverVenta,
  esFechaFutura,
  importeDeVenta,
  importeParaCampo,
  inicioDelMes,
  leerImporte,
  leerPeriodo,
  masVendido,
  nombreDelDia,
  notaDeFaltante,
  plata,
  rangoDelPeriodo,
  resumirVentas,
  sumarEntrada,
  totalDeVentas,
  unidades,
  ventasPorDiaDeLaSemana,
} from "@/lib/libros";
import {
  entradaSchema,
  proveedorSchema,
  ventaSchema,
} from "@/lib/validations/libros";

/** Medianoche UTC de un día, como vienen las columnas `DATE`. */
const dia = (texto: string) => new Date(`${texto}T00:00:00.000Z`);

describe("leerPeriodo", () => {
  it("acepta los tres períodos", () => {
    expect(leerPeriodo("hoy")).toBe("hoy");
    expect(leerPeriodo("semana")).toBe("semana");
    expect(leerPeriodo("mes")).toBe("mes");
  });

  it("sin uno válido, hoy", () => {
    expect(leerPeriodo(undefined)).toBe("hoy");
    expect(leerPeriodo("anio")).toBe("hoy");
    expect(leerPeriodo("toString")).toBe("hoy");
    expect(leerPeriodo(["mes"])).toBe("hoy");
  });
});

describe("rangoDelPeriodo", () => {
  // El 30/11/2026 es lunes.
  it("hoy es sólo hoy", () => {
    expect(rangoDelPeriodo("hoy", dia("2026-11-30"))).toEqual({
      desde: dia("2026-11-30"),
      hasta: dia("2026-11-30"),
    });
  });

  it("la semana arranca el lunes", () => {
    expect(rangoDelPeriodo("semana", dia("2026-11-30")).desde).toEqual(
      dia("2026-11-30"),
    );
    // Jueves 3/12 → lunes 30/11.
    expect(rangoDelPeriodo("semana", dia("2026-12-03")).desde).toEqual(
      dia("2026-11-30"),
    );
    // El domingo todavía es de la semana que empezó el lunes anterior.
    expect(rangoDelPeriodo("semana", dia("2026-12-06")).desde).toEqual(
      dia("2026-11-30"),
    );
  });

  it("el mes arranca el primero y termina hoy", () => {
    expect(rangoDelPeriodo("mes", dia("2026-11-30"))).toEqual({
      desde: dia("2026-11-01"),
      hasta: dia("2026-11-30"),
    });
  });
});

describe("inicioDelMes y esFechaFutura", () => {
  it("el primero del mes, aun cruzando el año", () => {
    expect(inicioDelMes(dia("2027-01-15"))).toEqual(dia("2027-01-01"));
  });

  it("mañana es futuro, hoy y ayer no", () => {
    const hoy = dia("2026-11-30");
    expect(esFechaFutura(dia("2026-12-01"), hoy)).toBe(true);
    expect(esFechaFutura(hoy, hoy)).toBe(false);
    expect(esFechaFutura(dia("2026-11-29"), hoy)).toBe(false);
  });
});

describe("importes de ventas", () => {
  it("multiplica en centavos", () => {
    expect(importeDeVenta({ cantidad: 3, precioUnitario: 4166.7 })).toBe(
      12500.1,
    );
    expect(importeDeVenta({ cantidad: 1, precioUnitario: "1500.50" })).toBe(
      1500.5,
    );
  });

  it("suma sin arrastrar el error del punto flotante", () => {
    expect(
      totalDeVentas([
        { cantidad: 1, precioUnitario: 0.1 },
        { cantidad: 1, precioUnitario: 0.2 },
      ]),
    ).toBe(0.3);
    expect(totalDeVentas([])).toBe(0);
  });
});

describe("resumirVentas", () => {
  it("total, cantidad, unidades y ticket promedio", () => {
    expect(
      resumirVentas([
        { cantidad: 2, precioUnitario: 1500 },
        { cantidad: 1, precioUnitario: 4000 },
        { cantidad: 4, precioUnitario: 250 },
      ]),
    ).toEqual({ total: 8000, ventas: 3, unidades: 7, ticketPromedio: 2666.67 });
  });

  it("sin ventas todo es cero, sin dividir por cero", () => {
    expect(resumirVentas([])).toEqual({
      total: 0,
      ventas: 0,
      unidades: 0,
      ticketPromedio: 0,
    });
  });
});

describe("leerImporte", () => {
  it("lee los formatos que escribe la gente", () => {
    expect(leerImporte("1500")).toBe(1500);
    expect(leerImporte("1.500")).toBe(1500);
    expect(leerImporte("1.500.000")).toBe(1_500_000);
    expect(leerImporte("1500,50")).toBe(1500.5);
    expect(leerImporte("1.500,50")).toBe(1500.5);
    expect(leerImporte("$ 12.000")).toBe(12000);
    expect(leerImporte(" 0 ")).toBe(0);
  });

  it("sin coma, un punto que no separa miles es el decimal", () => {
    expect(leerImporte("1500.5")).toBe(1500.5);
    expect(leerImporte("12.5")).toBe(12.5);
    expect(leerImporte("1.50")).toBe(1.5);
  });

  it("lo que no es un importe da null", () => {
    expect(leerImporte("")).toBeNull();
    expect(leerImporte("hola")).toBeNull();
    expect(leerImporte("-200")).toBeNull();
    expect(leerImporte("1,2,3")).toBeNull();
    expect(leerImporte("1e5")).toBeNull();
  });

  it("vuelve a leer lo que precarga el formulario", () => {
    for (const valor of [0, 1500, 1500.5, 12.05, 999_999]) {
      expect(leerImporte(importeParaCampo(valor))).toBe(valor);
    }
  });
});

describe("masVendido", () => {
  it("gana el de más unidades, juntando por producto aunque cambie el nombre", () => {
    expect(
      masVendido([
        {
          productoId: "a",
          descripcion: "Alfajor",
          cantidad: 2,
          precioUnitario: 800,
        },
        {
          productoId: "b",
          descripcion: "Torta",
          cantidad: 3,
          precioUnitario: 5000,
        },
        {
          productoId: "a",
          descripcion: "Alfajor viejo",
          cantidad: 2,
          precioUnitario: 800,
        },
      ]),
    ).toEqual({ nombre: "Alfajor", unidades: 4, total: 3200 });
  });

  it("junta el texto libre sin importar mayúsculas, tildes ni espacios", () => {
    expect(
      masVendido([
        {
          productoId: null,
          descripcion: "Pan casero",
          cantidad: 1,
          precioUnitario: 1000,
        },
        {
          productoId: null,
          descripcion: "pan  casero ",
          cantidad: 1,
          precioUnitario: 1000,
        },
        {
          productoId: null,
          descripcion: "Pán Casero",
          cantidad: 1,
          precioUnitario: 1000,
        },
        {
          productoId: "x",
          descripcion: "Mermelada",
          cantidad: 2,
          precioUnitario: 3000,
        },
      ]),
    ).toEqual({ nombre: "Pan casero", unidades: 3, total: 3000 });
  });

  it("si empatan en unidades, el que dejó más plata", () => {
    expect(
      masVendido([
        {
          productoId: "a",
          descripcion: "Barato",
          cantidad: 2,
          precioUnitario: 100,
        },
        {
          productoId: "b",
          descripcion: "Caro",
          cantidad: 2,
          precioUnitario: 900,
        },
      ])?.nombre,
    ).toBe("Caro");
  });

  it("sin ventas no hay más vendido", () => {
    expect(masVendido([])).toBeNull();
  });
});

describe("ventasPorDiaDeLaSemana", () => {
  it("siempre los siete días, de lunes a domingo", () => {
    const resultado = ventasPorDiaDeLaSemana([
      // Sábado 28/11/2026 y domingo 29/11/2026.
      { fecha: dia("2026-11-28"), cantidad: 2, precioUnitario: 1000 },
      { fecha: dia("2026-11-28"), cantidad: 1, precioUnitario: 500 },
      { fecha: dia("2026-11-29"), cantidad: 1, precioUnitario: 300 },
      // Lunes 30/11/2026.
      { fecha: dia("2026-11-30"), cantidad: 1, precioUnitario: 0.1 },
    ]);

    expect(resultado.map((fila) => fila.etiqueta)).toEqual([
      "Lun",
      "Mar",
      "Mié",
      "Jue",
      "Vie",
      "Sáb",
      "Dom",
    ]);
    expect(resultado[0]).toEqual({ etiqueta: "Lun", total: 0.1, ventas: 1 });
    expect(resultado[1]).toEqual({ etiqueta: "Mar", total: 0, ventas: 0 });
    expect(resultado[5]).toEqual({ etiqueta: "Sáb", total: 2500, ventas: 2 });
    expect(resultado[6]).toEqual({ etiqueta: "Dom", total: 300, ventas: 1 });
  });
});

describe("agruparPorDia", () => {
  it("agrupa respetando el orden y suma cada día", () => {
    const grupos = agruparPorDia([
      { fecha: dia("2026-11-30"), cantidad: 1, precioUnitario: 100 },
      { fecha: dia("2026-11-30"), cantidad: 2, precioUnitario: 50 },
      { fecha: dia("2026-11-28"), cantidad: 1, precioUnitario: 700 },
    ]);
    expect(
      grupos.map((grupo) => [grupo.fecha, grupo.ventas.length, grupo.total]),
    ).toEqual([
      [dia("2026-11-30"), 2, 200],
      [dia("2026-11-28"), 1, 700],
    ]);
  });
});

describe("descontarVenta", () => {
  it("sin control de stock no toca nada", () => {
    expect(descontarVenta(null, 5)).toEqual({
      stock: null,
      descontado: 0,
      faltante: 0,
    });
  });

  it("descuenta lo vendido", () => {
    expect(descontarVenta(10, 3)).toEqual({
      stock: 7,
      descontado: 3,
      faltante: 0,
    });
  });

  it("puede llegar justo a cero", () => {
    expect(descontarVenta(3, 3)).toEqual({
      stock: 0,
      descontado: 3,
      faltante: 0,
    });
  });

  it("si vende más de lo que figura, queda en cero y no más abajo", () => {
    expect(descontarVenta(2, 5)).toEqual({
      stock: 0,
      descontado: 2,
      faltante: 3,
    });
    expect(descontarVenta(0, 1)).toEqual({
      stock: 0,
      descontado: 0,
      faltante: 1,
    });
  });
});

describe("devolverVenta", () => {
  it("devuelve exactamente lo que se descontó", () => {
    const cuenta = descontarVenta(2, 5);
    expect(devolverVenta(cuenta.stock, cuenta.descontado)).toBe(2);
    expect(devolverVenta(7, 3)).toBe(10);
  });

  it("si apagó el control de stock, sigue sin control", () => {
    expect(devolverVenta(null, 3)).toBeNull();
  });
});

describe("entradas y ajustes", () => {
  it("una entrada suma", () => {
    expect(sumarEntrada(4, 6)).toBe(10);
    expect(sumarEntrada(0, 1)).toBe(1);
  });

  it("un ajuste deja lo contado y guarda la diferencia", () => {
    expect(ajustarStock(10, 7)).toEqual({ stock: 7, diferencia: -3 });
    expect(ajustarStock(2, 5)).toEqual({ stock: 5, diferencia: 3 });
    expect(ajustarStock(4, 4)).toEqual({ stock: 4, diferencia: 0 });
  });

  it("el costo por unidad sale del total, al centavo", () => {
    expect(costoUnitario(12000, 10)).toBe(1200);
    expect(costoUnitario("1000", 3)).toBe(333.33);
    expect(costoUnitario(null, 3)).toBeNull();
    expect(costoUnitario(500, 0)).toBeNull();
  });
});

describe("textos", () => {
  it("el título de cada día de la lista", () => {
    const hoy = dia("2026-11-30");
    expect(nombreDelDia(hoy, hoy)).toBe("Hoy");
    expect(nombreDelDia(dia("2026-11-29"), hoy)).toBe("Ayer");
    expect(nombreDelDia(dia("2026-11-28"), hoy)).toBe("Sábado 28 de noviembre");
  });

  it("unidades en singular y plural", () => {
    expect(unidades(1)).toBe("1 unidad");
    expect(unidades(0)).toBe("0 unidades");
    expect(unidades(12)).toBe("12 unidades");
  });

  it("el signo de cada movimiento", () => {
    expect(conSigno(3)).toBe("+3");
    expect(conSigno(-2)).toBe("−2");
    expect(conSigno(0)).toBe("0");
  });

  it("la plata, con centavos sólo si los tiene y sin redondear al peso", () => {
    // Sin espacios de por medio: Intl usa uno duro entre el signo y el número.
    const sinEspacios = (texto: string) => texto.replace(/\s/g, "");
    expect(sinEspacios(plata(1500))).toBe("$1.500");
    expect(sinEspacios(plata(1500.5))).toBe("$1.500,50");
  });

  it("la nota de lo vendido de más, en singular y en plural", () => {
    expect(notaDeFaltante(1)).toBe(
      "Se vendió 1 unidad más de las que figuraban.",
    );
    expect(notaDeFaltante(3)).toBe(
      "Se vendieron 3 unidades más de las que figuraban.",
    );
  });

  it("el aviso de una entrada, en singular y en plural", () => {
    expect(avisoDeEntrada("Mate", 1, 4)).toBe(
      "Listo: entró 1 unidad de «Mate». Ahora tenés 4.",
    );
    expect(avisoDeEntrada("Mate", 6, 10)).toBe(
      "Listo: entraron 6 unidades de «Mate». Ahora tenés 10.",
    );
  });
});

describe("avisoDeVenta", () => {
  it("sin control de stock, sólo confirma", () => {
    expect(avisoDeVenta("Mate", descontarVenta(null, 2))).toBe(
      "Venta registrada.",
    );
  });

  it("cuenta cuánto queda", () => {
    expect(avisoDeVenta("Mate", descontarVenta(5, 2))).toBe(
      "Venta registrada. Te quedan 3 de «Mate».",
    );
    expect(avisoDeVenta("Mate", descontarVenta(3, 2))).toBe(
      "Venta registrada. Te queda 1 de «Mate».",
    );
  });

  it("avisa cuando se terminó, porque la vidriera cambia", () => {
    expect(avisoDeVenta("Mate", descontarVenta(2, 2))).toContain("«Sin stock»");
  });

  it("avisa cuando vendió más de lo que figuraba", () => {
    const aviso = avisoDeVenta("Mate", descontarVenta(2, 5));
    expect(aviso).toContain("figuraban 2 y vendiste 5");
    expect(aviso).toContain("el stock quedó en 0");

    expect(avisoDeVenta("Mate", descontarVenta(0, 1))).toContain(
      "«Mate» figuraba sin stock y vendiste 1",
    );
    expect(avisoDeVenta("Mate", descontarVenta(1, 3))).toContain(
      "De «Mate» figuraba 1 y vendiste 3",
    );
  });
});

// ---------------------------------------------------------------------------
// Formularios
// ---------------------------------------------------------------------------

/** Lo mínimo de una venta válida, como llega del formulario. */
const VENTA = {
  fecha: "2026-11-30",
  productoId: "",
  descripcion: "Docena de empanadas",
  cantidad: "2",
  precioUnitario: "1.500",
  medioPago: "EFECTIVO",
};

describe("ventaSchema", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lee el precio como lo escribe la gente y deja vacíos en null", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T15:00:00Z"));
    expect(ventaSchema.parse(VENTA)).toMatchObject({
      fecha: dia("2026-11-30"),
      productoId: null,
      cantidad: 2,
      precioUnitario: 1500,
      nota: null,
    });
  });

  it("«hoy» es el de Tucumán, no el del servidor", () => {
    vi.useFakeTimers();
    // La 1 de la mañana del 1/12 en UTC son las 22 del 30/11 en Tucumán:
    // cargar el 1/12 todavía es cargar en el futuro.
    vi.setSystemTime(new Date("2026-12-01T01:00:00Z"));
    const resultado = ventaSchema.safeParse({ ...VENTA, fecha: "2026-12-01" });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.flatten().fieldErrors.fecha).toEqual([
      "La fecha no puede ser posterior a hoy.",
    ]);
    expect(ventaSchema.safeParse(VENTA).success).toBe(true);
  });

  it("pide un producto o lo que vendió, junto con los otros errores", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T15:00:00Z"));
    const resultado = ventaSchema.safeParse({
      ...VENTA,
      descripcion: "",
      precioUnitario: "",
    });
    expect(resultado.success).toBe(false);
    const errores = resultado.error?.flatten().fieldErrors;
    expect(errores?.descripcion).toEqual([
      "Elegí un producto o escribí qué vendiste.",
    ]);
    expect(errores?.precioUnitario).toEqual(["Poné el precio."]);
  });

  it("no acepta cantidades en cero ni precios negativos", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T15:00:00Z"));
    expect(ventaSchema.safeParse({ ...VENTA, cantidad: "0" }).success).toBe(
      false,
    );
    expect(
      ventaSchema.safeParse({ ...VENTA, precioUnitario: "-100" }).success,
    ).toBe(false);
  });
});

describe("entradaSchema", () => {
  it("el costo vacío es «no lo cargó», no cero", () => {
    expect(
      entradaSchema.parse({
        productoId: "p1",
        tipo: "COMPRA",
        cantidad: "10",
        proveedorId: "",
        costo: "",
      }),
    ).toMatchObject({ cantidad: 10, proveedorId: null, costo: null });
    expect(
      entradaSchema.parse({
        productoId: "p1",
        tipo: "PRODUCCION",
        cantidad: "10",
        costo: "12.000",
      }).costo,
    ).toBe(12000);
  });
});

describe("proveedorSchema", () => {
  it("guarda el celular listo para wa.me y el fijo raro tal cual", () => {
    expect(
      proveedorSchema.parse({
        nombre: "El Molino",
        telefono: "0381 15 512-3456",
      }).telefono,
    ).toBe("5493815123456");
    expect(
      proveedorSchema.parse({ nombre: "El Molino", telefono: "4212-345" })
        .telefono,
    ).toBe("4212-345");
    expect(proveedorSchema.parse({ nombre: "El Molino" })).toMatchObject({
      proveedorId: null,
      telefono: null,
      email: null,
    });
  });

  it("rechaza un correo que no es un correo", () => {
    expect(
      proveedorSchema.safeParse({ nombre: "El Molino", email: "molino@" })
        .success,
    ).toBe(false);
  });
});
