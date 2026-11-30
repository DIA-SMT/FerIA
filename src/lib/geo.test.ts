import { describe, expect, it, vi } from "vitest";

// `geo.ts` importa el cliente de la base para sus consultas PostGIS; estas
// funciones no lo usan.
vi.mock("@/lib/db", () => ({ prisma: {} }));

import { mapaDeEdicion } from "@/lib/geo";

const feria = {
  direccion: "Parque Avellaneda",
  latitud: -26.8,
  longitud: -65.2,
};

describe("mapaDeEdicion", () => {
  it("usa las coordenadas de la feria si la edición es en su lugar de siempre", () => {
    expect(mapaDeEdicion({ lugar: null }, feria)).toBe(
      "https://www.google.com/maps/search/?api=1&query=-26.8,-65.2",
    );
    expect(mapaDeEdicion(undefined, feria)).toContain("query=-26.8,-65.2");
  });

  it("si la edición es en otro lado, busca ese lugar y no las coordenadas", () => {
    const link = mapaDeEdicion({ lugar: "Plaza Independencia" }, feria);
    expect(link).toContain(encodeURIComponent("Plaza Independencia"));
    expect(link).not.toContain("-26.8");
  });

  it("sin coordenadas busca la dirección, y sin nada no hay link", () => {
    const sinPunto = { ...feria, latitud: null, longitud: null };
    expect(mapaDeEdicion(null, sinPunto)).toContain(
      encodeURIComponent("Parque Avellaneda"),
    );
    expect(mapaDeEdicion(null, { ...sinPunto, direccion: "  " })).toBeNull();
  });
});
