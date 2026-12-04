import { describe, expect, it } from "vitest";

import { edicionSchema, feriaSchema } from "@/lib/validations/feria";

const base = {
  feriaId: "cmwm4t10p000s6trcn0au3dp0",
  fechaInicio: "2026-11-21",
  fechaFin: "2026-11-23",
  diasSemana: ["SABADO", "DOMINGO", "LUNES"],
  estado: "PUBLICADA",
  cantidadStands: "0",
  montoCanon: "0",
  vencimientoCanon: "",
};

describe("edicionSchema", () => {
  it("acepta una feria que cierra a medianoche", () => {
    const r = edicionSchema.safeParse({
      ...base,
      horaApertura: "18:00",
      horaCierre: "00:00",
    });
    expect(r.success).toBe(true);
  });

  it("rechaza un cierre que es un error de tipeo", () => {
    for (const cierre of ["18:00", "17:00", "09:00"]) {
      const r = edicionSchema.safeParse({
        ...base,
        horaApertura: "18:00",
        horaCierre: cierre,
      });
      expect(r.success, cierre).toBe(false);
    }
  });

  it("guarda el lugar de la edición y lo deja nulo si viene vacío", () => {
    const con = edicionSchema.safeParse({
      ...base,
      lugar: "Plaza Independencia, 24 de Septiembre al 400",
    });
    expect(con.success && con.data.lugar).toBe(
      "Plaza Independencia, 24 de Septiembre al 400",
    );
    const sin = edicionSchema.safeParse({ ...base, lugar: "   " });
    expect(sin.success && sin.data.lugar).toBe(null);
  });
});

describe("feriaSchema", () => {
  // Lo que manda el formulario del panel: los campos vacíos llegan como «».
  const feria = {
    nombre: "Mercado en tu barrio",
    descripcion: "",
    categoria: "GASTRONOMIA",
    direccion: "",
    latitud: "",
    longitud: "",
  };

  it("guarda una feria sin descripción ni dirección (así están casi todas)", () => {
    const r = feriaSchema.safeParse(feria);
    expect(r.success).toBe(true);
    expect(r.success && r.data.descripcion).toBe("");
    expect(r.success && r.data.direccion).toBe("");
  });

  it("recorta los espacios y sigue poniendo un tope", () => {
    const r = feriaSchema.safeParse({
      ...feria,
      descripcion: "  Comida de la zona  ",
      direccion: " Parque 9 de Julio ",
    });
    expect(r.success && r.data.descripcion).toBe("Comida de la zona");
    expect(r.success && r.data.direccion).toBe("Parque 9 de Julio");
    expect(
      feriaSchema.safeParse({ ...feria, direccion: "x".repeat(241) }).success,
    ).toBe(false);
  });
});
