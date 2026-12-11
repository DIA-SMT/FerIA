import { describe, expect, it } from "vitest";

import {
  abreEnFecha,
  agendaDeLaPortada,
  diaDeFecha,
  etiquetaDeTarjeta,
  formatearDias,
  formatearRangoHorario,
  horarioDeTarjeta,
  horarioPosible,
  lugarDeEdicion,
  rangoDeLaSemana,
  tarjetasDeAgenda,
  resumenHorario,
  semanaDe,
} from "@/lib/horarios";

const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const edicion = (extra: Partial<Parameters<typeof abreEnFecha>[0]> = {}) => ({
  fechaInicio: dia("2026-10-19"),
  fechaFin: dia("2026-10-25"),
  diasSemana: [],
  horaApertura: null,
  horaCierre: null,
  horario: null,
  ...extra,
});

describe("diaDeFecha", () => {
  it("lee el dia en UTC, no en la zona del servidor", () => {
    // Las columnas son DATE y se guardan a medianoche UTC. Con getDay() en vez
    // de getUTCDay(), al oeste de Greenwich la semana entera se corre un dia.
    expect(diaDeFecha(dia("2026-10-26"))).toBe("LUNES");
    expect(diaDeFecha(dia("2026-10-25"))).toBe("DOMINGO");
    expect(diaDeFecha(dia("2026-10-31"))).toBe("SABADO");
  });
});

describe("semanaDe", () => {
  it("arranca el lunes, aunque le pases un domingo", () => {
    const semana = semanaDe(dia("2026-10-25"));
    expect(semana).toHaveLength(7);
    expect(diaDeFecha(semana[0] as Date)).toBe("LUNES");
    expect(semana[0]?.toISOString().slice(0, 10)).toBe("2026-10-19");
    expect(semana[6]?.toISOString().slice(0, 10)).toBe("2026-10-25");
  });

  it("un lunes se devuelve a si mismo como primer dia", () => {
    const semana = semanaDe(dia("2026-10-26"));
    expect(semana[0]?.toISOString().slice(0, 10)).toBe("2026-10-26");
  });
});

describe("abreEnFecha", () => {
  it("sin dias cargados abre todos los del rango", () => {
    // Es el comportamiento anterior a que existieran estos campos: lo que
    // permite que la Direccion los complete de a poco sin que una edicion
    // vieja desaparezca de la portada.
    expect(abreEnFecha(edicion(), dia("2026-10-21"))).toBe(true);
  });

  it("con dias cargados respeta solo esos", () => {
    const e = edicion({ diasSemana: ["SABADO", "DOMINGO"] });
    expect(abreEnFecha(e, dia("2026-10-24"))).toBe(true);
    expect(abreEnFecha(e, dia("2026-10-21"))).toBe(false);
  });

  it("fuera del rango de fechas no abre, aunque el dia coincida", () => {
    const e = edicion({ diasSemana: ["SABADO"] });
    expect(abreEnFecha(e, dia("2026-10-31"))).toBe(false);
  });

  it("los bordes del rango estan incluidos", () => {
    expect(abreEnFecha(edicion(), dia("2026-10-19"))).toBe(true);
    expect(abreEnFecha(edicion(), dia("2026-10-25"))).toBe(true);
    expect(abreEnFecha(edicion(), dia("2026-10-18"))).toBe(false);
  });
});

describe("formatearDias", () => {
  it("usa coma y una y final", () => {
    expect(formatearDias(["LUNES", "MIERCOLES", "SABADO"])).toBe(
      "Lun, Mié y Sáb",
    );
  });

  it("ordena por la semana y no por como vino de la base", () => {
    expect(formatearDias(["DOMINGO", "SABADO"])).toBe("Sáb y Dom");
  });

  it("un solo dia va solo", () => {
    expect(formatearDias(["VIERNES"])).toBe("Vie");
  });

  it("los siete se dicen con palabras", () => {
    expect(
      formatearDias([
        "LUNES",
        "MARTES",
        "MIERCOLES",
        "JUEVES",
        "VIERNES",
        "SABADO",
        "DOMINGO",
      ]),
    ).toBe("Todos los días");
  });

  it("sin dias no inventa nada", () => {
    expect(formatearDias([])).toBeNull();
  });
});

describe("formatearRangoHorario", () => {
  it("saca el cero de la izquierda, que es ruido al leer", () => {
    expect(formatearRangoHorario("08:00", "14:00")).toBe("8:00 a 14:00");
  });

  it("si falta una de las dos no muestra media verdad", () => {
    expect(formatearRangoHorario("08:00", null)).toBeNull();
    expect(formatearRangoHorario(null, "14:00")).toBeNull();
  });
});

describe("resumenHorario", () => {
  it("con dias y horas arma la linea completa", () => {
    expect(
      resumenHorario(
        edicion({
          diasSemana: ["SABADO", "DOMINGO"],
          horaApertura: "08:00",
          horaCierre: "14:00",
        }),
      ),
    ).toBe("Sáb y Dom · 8:00 a 14:00");
  });

  it("sin los campos nuevos cae al texto libre de siempre", () => {
    expect(
      resumenHorario(edicion({ horario: "Sábados y domingos de 17 a 23 h" })),
    ).toBe("Sábados y domingos de 17 a 23 h");
  });

  it("los campos nuevos le ganan al texto viejo", () => {
    // Si estan los dos, el que puede quedar desactualizado es el texto.
    expect(
      resumenHorario(
        edicion({
          diasSemana: ["SABADO"],
          horaApertura: "08:00",
          horaCierre: "14:00",
          horario: "algo viejo que quedo ahi",
        }),
      ),
    ).toBe("Sáb · 8:00 a 14:00");
  });

  it("sin nada no inventa un horario", () => {
    expect(resumenHorario(edicion())).toBeNull();
  });
});

describe("ferias que cierran a medianoche", () => {
  it("la medianoche se escribe 00:00, como en los anuncios", () => {
    expect(formatearRangoHorario("18:00", "00:00")).toBe("18:00 a 00:00");
    expect(formatearRangoHorario("16:30", "00:00")).toBe("16:30 a 00:00");
  });

  it("acepta cerrar a las 00 o de madrugada", () => {
    expect(horarioPosible("18:00", "00:00")).toBe(true);
    expect(horarioPosible("20:00", "02:00")).toBe(true);
    expect(horarioPosible("17:00", "23:00")).toBe(true);
  });

  it("sigue rechazando lo que es un error de tipeo", () => {
    expect(horarioPosible("18:00", "18:00")).toBe(false);
    expect(horarioPosible("18:00", "17:00")).toBe(false);
    expect(horarioPosible("18:00", "07:00")).toBe(false);
  });
});

describe("lugarDeEdicion", () => {
  const feria = { direccion: "Parque Avellaneda" };

  it("sin lugar propio, es el de la feria", () => {
    expect(lugarDeEdicion({ lugar: null }, feria)).toBe("Parque Avellaneda");
    expect(lugarDeEdicion({ lugar: "  " }, feria)).toBe("Parque Avellaneda");
    expect(lugarDeEdicion({}, feria)).toBe("Parque Avellaneda");
  });

  it("con lugar propio, es ése", () => {
    expect(
      lugarDeEdicion(
        { lugar: " Plaza Independencia, 24 de Septiembre al 300 " },
        feria,
      ),
    ).toBe("Plaza Independencia, 24 de Septiembre al 300");
  });
});

describe("los días de un fin de semana largo", () => {
  it("se cuentan desde el primer día de la edición", () => {
    const finde = edicion({
      fechaInicio: dia("2026-11-21"),
      fechaFin: dia("2026-11-23"),
      diasSemana: ["LUNES", "SABADO"],
      horaApertura: "18:00",
      horaCierre: "00:00",
    });
    expect(resumenHorario(finde)).toBe("Sáb y Lun · 18:00 a 00:00");
    expect(
      resumenHorario({ ...finde, diasSemana: ["SABADO", "DOMINGO", "LUNES"] }),
    ).toBe("Sáb, Dom y Lun · 18:00 a 00:00");
  });

  it("en una edición larga, la semana de siempre", () => {
    expect(
      resumenHorario(
        edicion({
          fechaInicio: dia("2026-11-21"),
          fechaFin: dia("2026-12-20"),
          diasSemana: ["LUNES", "SABADO"],
        }),
      ),
    ).toBe("Lun y Sáb");
  });
});

describe("agendaDeLaPortada", () => {
  // Jueves 26/11/2026: la semana va del lunes 23 al domingo 29.
  const jueves = dia("2026-11-26");
  const finde = (nombre: string, desde: string, hasta: string) => ({
    ...edicion({
      fechaInicio: dia(desde),
      fechaFin: dia(hasta),
      diasSemana: ["SABADO", "DOMINGO", "LUNES"] as const,
    }),
    nombre,
  });
  const fechas = (tarjetas: { desde: Date; hasta: Date }[]) =>
    tarjetas.map(
      (t) =>
        `${t.desde.toISOString().slice(0, 10)} a ${t.hasta.toISOString().slice(0, 10)}`,
    );

  it("no muestra los días de esta semana que ya pasaron", () => {
    const { deEstaSemana, tarjetas } = agendaDeLaPortada(
      jueves,
      [finde("pasada", "2026-11-21", "2026-11-23")],
      4,
    );
    expect(tarjetas).toEqual([]);
    expect(deEstaSemana).toBe(false);
  });

  it("un fin de semana largo es una sola tarjeta, con todos sus días", () => {
    // Arranca esta semana y termina el lunes de la que viene: es un solo
    // evento, no tres tarjetas ni una cortada en el domingo.
    const { deEstaSemana, tarjetas } = agendaDeLaPortada(
      jueves,
      [finde("este finde", "2026-11-28", "2026-11-30")],
      4,
    );
    expect(deEstaSemana).toBe(true);
    expect(fechas(tarjetas)).toEqual(["2026-11-28 a 2026-11-30"]);
  });

  it("si esta semana ya no queda nada, trae las próximas", () => {
    const { deEstaSemana, tarjetas } = agendaDeLaPortada(
      jueves,
      [
        {
          ...edicion({
            fechaInicio: dia("2026-12-05"),
            fechaFin: dia("2026-12-07"),
            diasSemana: ["SABADO", "DOMINGO"],
          }),
          nombre: "gourmet",
        },
      ],
      2,
    );
    expect(deEstaSemana).toBe(false);
    // El lunes 7 está en el rango pero no abre: el evento termina el 6.
    expect(fechas(tarjetas)).toEqual(["2026-12-05 a 2026-12-06"]);
  });

  it("la franja de la semana lleva todas las de esta semana, no sólo las tarjetas", () => {
    const cinco = ["a", "b", "c", "d", "e"].map((nombre) =>
      finde(nombre, "2026-11-28", "2026-11-29"),
    );
    const { tarjetas, semana } = agendaDeLaPortada(jueves, cinco, 4);
    expect(tarjetas).toHaveLength(4);
    expect(semana).toHaveLength(5);
  });

  it("sin ferias esta semana, la franja queda vacía", () => {
    const { deEstaSemana, semana } = agendaDeLaPortada(
      jueves,
      [finde("la otra", "2026-12-05", "2026-12-06")],
      4,
    );
    expect(deEstaSemana).toBe(false);
    expect(semana).toEqual([]);
  });

  it("una edición larga muestra sólo el próximo día que abre", () => {
    // Abre todos los fines de semana hasta fin de año: un rango hasta el
    // domingo daría a entender que ahí termina.
    const { tarjetas } = agendaDeLaPortada(
      jueves,
      [
        {
          ...edicion({
            fechaInicio: dia("2026-11-01"),
            fechaFin: dia("2026-12-31"),
            diasSemana: ["SABADO", "DOMINGO"],
          }),
          nombre: "todo el año",
        },
      ],
      4,
    );
    expect(fechas(tarjetas)).toEqual(["2026-11-28 a 2026-11-28"]);
  });

  it("varias ediciones, una tarjeta cada una y por orden de fecha", () => {
    const { tarjetas } = agendaDeLaPortada(
      jueves,
      [
        finde("sábado", "2026-11-28", "2026-11-29"),
        {
          ...edicion({
            fechaInicio: dia("2026-11-27"),
            fechaFin: dia("2026-11-27"),
          }),
          nombre: "viernes",
        },
      ],
      4,
    );
    expect(tarjetas.map((t) => t.edicion.nombre)).toEqual([
      "viernes",
      "sábado",
    ]);
  });

  it("hoy cuenta", () => {
    const { tarjetas } = agendaDeLaPortada(
      jueves,
      [
        {
          ...edicion({ fechaInicio: jueves, fechaFin: jueves }),
          nombre: "hoy",
        },
      ],
      4,
    );
    expect(tarjetas.map((t) => t.edicion.nombre)).toEqual(["hoy"]);
  });
});

describe("etiquetaDeTarjeta", () => {
  it("un día lleva el nombre; un rango, sólo los números", () => {
    expect(etiquetaDeTarjeta(dia("2026-12-05"), dia("2026-12-05"))).toEqual({
      dia: "SÁB",
      numero: "5",
      mes: "DIC",
    });
    expect(etiquetaDeTarjeta(dia("2026-12-05"), dia("2026-12-06"))).toEqual({
      dia: null,
      numero: "5–6",
      mes: "DIC",
    });
    expect(etiquetaDeTarjeta(dia("2026-11-28"), dia("2026-12-01"))).toEqual({
      dia: null,
      numero: "28–1",
      mes: "NOV–DIC",
    });
  });
});

describe("rangoDeLaSemana", () => {
  it("de lunes a domingo, con el mes una sola vez si es el mismo", () => {
    // Lunes 30/11/2026: la semana cruza a diciembre.
    expect(rangoDeLaSemana(dia("2026-11-30"))).toBe(
      "Del 30 de noviembre al 6 de diciembre",
    );
    // Un jueves cualquiera de diciembre, sin cruzar de mes.
    expect(rangoDeLaSemana(dia("2026-12-10"))).toBe("Del 7 al 13 de diciembre");
  });
});

describe("horarioDeTarjeta", () => {
  const conHoras = { horaApertura: "18:00", horaCierre: "00:00" };

  it("sin días cargados dice los de esta vez, o todos si es larga", () => {
    const miercoles = edicion({
      ...conHoras,
      fechaInicio: dia("2026-12-02"),
      fechaFin: dia("2026-12-02"),
    });
    expect(
      horarioDeTarjeta({
        edicion: miercoles,
        desde: dia("2026-12-02"),
        hasta: dia("2026-12-02"),
      }),
    ).toBe("Mié · 18:00 a 00:00");

    const larga = edicion({
      ...conHoras,
      fechaInicio: dia("2026-11-01"),
      fechaFin: dia("2026-12-31"),
    });
    expect(
      horarioDeTarjeta({
        edicion: larga,
        desde: dia("2026-12-02"),
        hasta: dia("2026-12-02"),
      }),
    ).toBe("Todos los días · 18:00 a 00:00");
  });

  it("con días cargados, o sin horas, es el resumen de siempre", () => {
    const finde = edicion({
      ...conHoras,
      fechaInicio: dia("2026-12-05"),
      fechaFin: dia("2026-12-07"),
      diasSemana: ["SABADO", "DOMINGO"],
    });
    expect(
      horarioDeTarjeta({
        edicion: finde,
        desde: dia("2026-12-05"),
        hasta: dia("2026-12-06"),
      }),
    ).toBe("Sáb y Dom · 18:00 a 00:00");

    const textoLibre = edicion({ horario: "De tarde, si no llueve" });
    expect(
      horarioDeTarjeta({
        edicion: textoLibre,
        desde: dia("2026-10-19"),
        hasta: dia("2026-10-25"),
      }),
    ).toBe("De tarde, si no llueve");
  });
});

describe("tarjetasDeAgenda", () => {
  it("toma las ediciones que abren dentro del plazo, ordenadas", () => {
    const lunes = dia("2026-11-30");
    const lejana = {
      ...edicion({
        fechaInicio: dia("2027-02-27"),
        fechaFin: dia("2027-02-28"),
      }),
      nombre: "carnaval",
    };
    const cerca = {
      ...edicion({
        fechaInicio: dia("2026-12-05"),
        fechaFin: dia("2026-12-06"),
      }),
      nombre: "finde",
    };
    // A 60 días la de carnaval no entra; con un plazo más largo, sí, y va
    // después de la del finde aunque haya venido primero.
    expect(
      tarjetasDeAgenda(lunes, [lejana, cerca], 60).map((t) => t.edicion.nombre),
    ).toEqual(["finde"]);
    expect(
      tarjetasDeAgenda(lunes, [lejana, cerca], 120).map(
        (t) => t.edicion.nombre,
      ),
    ).toEqual(["finde", "carnaval"]);
  });
});
