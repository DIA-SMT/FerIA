import { describe, expect, it, vi } from "vitest";

/*
  El nombre que propone Migue mirando la foto de un borrador: cómo se limpia
  lo que contesta el modelo, el pedido y el tope por día.
*/

vi.mock("@/lib/ai", () => ({ obtenerClienteIA: vi.fn() }));
vi.mock("@/lib/ia-asistente", () => ({
  MODELO_ASISTENTE_POR_DEFECTO: "modelo-de-prueba",
}));

import {
  MIRADAS_POR_DIA,
  nombrePropuesto,
  promptDelNombre,
  reservarUnaMirada,
} from "@/lib/ia-nombre-de-foto";

describe("el nombre que contesta el modelo", () => {
  it("queda tal cual si ya es un nombre", () => {
    expect(nombrePropuesto("Café con leche")).toBe("Café con leche");
    expect(nombrePropuesto("Docena de empanadas")).toBe("Docena de empanadas");
  });

  it("sin comillas, emojis, prefijos ni punto final", () => {
    expect(nombrePropuesto("«Torta de chocolate».")).toBe("Torta de chocolate");
    expect(nombrePropuesto('"Mate de calabaza" 🧉')).toBe("Mate de calabaza");
    expect(nombrePropuesto("Nombre: alfajores de maicena")).toBe(
      "Alfajores de maicena",
    );
    expect(nombrePropuesto("**Vasija de barro**")).toBe("Vasija de barro");
  });

  it("toma la primera línea con algo", () => {
    expect(nombrePropuesto("\n  Empanada\nEs una empanada frita.")).toBe(
      "Empanada",
    );
  });

  it("vacío si no supo o si contestó otra cosa que un nombre", () => {
    for (const respuesta of [
      "NO SE",
      "No sé",
      "no se.",
      "",
      null,
      undefined,
      "🍰",
      "En la foto se ve una mesa con varios productos de panadería y un mate al costado",
      "x".repeat(61),
    ]) {
      expect(nombrePropuesto(respuesta), String(respuesta)).toBe("");
    }
  });
});

describe("el pedido al modelo", () => {
  it("lleva el rubro y la salida para cuando no sabe", () => {
    const pedido = promptDelNombre("Gastronomía");
    expect(pedido).toContain("«Gastronomía»");
    expect(pedido).toContain("NO SE");
  });
});

describe("el tope de fotos por día", () => {
  it("deja mirar hasta el tope y vuelve a dejar a las 24 horas", () => {
    const desde = Date.parse("2026-12-02T12:00:00Z");
    for (let vez = 0; vez < MIRADAS_POR_DIA; vez += 1) {
      expect(reservarUnaMirada("v-tope", desde + vez)).toBe(true);
    }
    expect(reservarUnaMirada("v-tope", desde + 60_000)).toBe(false);
    // Otro feriante tiene las suyas.
    expect(reservarUnaMirada("v-otro", desde + 60_000)).toBe(true);
    // A las 24 horas de la primera, se libera una.
    expect(reservarUnaMirada("v-tope", desde + 24 * 60 * 60 * 1000)).toBe(true);
    expect(reservarUnaMirada("v-tope", desde + 24 * 60 * 60 * 1000)).toBe(
      false,
    );
  });
});
