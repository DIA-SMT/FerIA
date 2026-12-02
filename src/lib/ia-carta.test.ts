import { describe, expect, it } from "vitest";

import { contraste, ESTILOS_DE_CARTA } from "@/lib/carta-impresa";
import {
  leerDiseno,
  promptDeLaIlustracion,
  promptDelDiseno,
} from "@/lib/ia-carta";

const RESPALDO = {
  estilo: "CALIDO" as const,
  paleta: ESTILOS_DE_CARTA.CALIDO.paleta,
};

describe("lo que contesta el modelo sobre el diseño", () => {
  it("toma el estilo y los colores", () => {
    const diseno = leerDiseno(
      '{"estilo": "rustico", "paleta": {"fondo": "#F4ECDF", "texto": "#2A2017", "titulos": "#7A3E12", "acento": "#B07A3A"}}',
      RESPALDO,
    );
    expect(diseno.estilo).toBe("RUSTICO");
    expect(diseno.paleta.titulos).toBe("#7A3E12");
  });

  it("encuentra el JSON aunque venga con texto o entre comillas de código", () => {
    const diseno = leerDiseno(
      'Claro:\n```json\n{"estilo": "ELEGANTE", "paleta": {"titulos": "#222222"}}\n```',
      RESPALDO,
    );
    expect(diseno.estilo).toBe("ELEGANTE");
    expect(diseno.paleta.titulos).toBe("#222222");
    // Lo que no mandó sale del estilo que eligió, no del respaldo.
    expect(diseno.paleta.fondo).toBe(ESTILOS_DE_CARTA.ELEGANTE.paleta.fondo);
  });

  it("un estilo que no existe vuelve al del emprendedor", () => {
    expect(leerDiseno('{"estilo": "PUNK"}', RESPALDO).estilo).toBe("CALIDO");
  });

  it("los colores siempre quedan legibles", () => {
    const diseno = leerDiseno(
      '{"estilo": "FESTIVO", "paleta": {"fondo": "#000000", "texto": "#111111", "titulos": "#FFFF00", "acento": "#FFFFFF"}}',
      RESPALDO,
    );
    expect(
      contraste(diseno.paleta.texto, diseno.paleta.fondo),
    ).toBeGreaterThanOrEqual(7);
    expect(
      contraste(diseno.paleta.titulos, diseno.paleta.fondo),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("si no se entiende nada, el respaldo", () => {
    expect(leerDiseno("No puedo ver la imagen.", RESPALDO)).toEqual(RESPALDO);
    expect(leerDiseno("{roto", RESPALDO)).toEqual(RESPALDO);
    expect(leerDiseno('{"paleta": 3}', RESPALDO)).toEqual(RESPALDO);
  });
});

describe("los pedidos a la IA", () => {
  it("el del diseño pasa los colores medidos y pide sólo JSON", () => {
    const prompt = promptDelDiseno({
      emprendimiento: "La Esquina",
      colores: ["#1B5E20", "#F9A825"],
    });
    expect(prompt).toContain("#1B5E20, #F9A825");
    expect(prompt).toContain("RUSTICO");
    expect(prompt).toMatch(/SALIDA: sólo este JSON/);
  });

  it("el de la ilustración prohíbe el texto antes que nada", () => {
    const prompt = promptDeLaIlustracion({
      estilo: "RUSTICO",
      paleta: ESTILOS_DE_CARTA.RUSTICO.paleta,
      platos: ["Locro", "Empanadas de carne"],
    });
    expect(prompt.startsWith("PROHIBICIONES ABSOLUTAS")).toBe(true);
    expect(prompt).toContain("Locro; Empanadas de carne");
    expect(prompt).toContain(ESTILOS_DE_CARTA.RUSTICO.ilustracion);
  });

  it("no le pasa una carta entera", () => {
    const platos = Array.from({ length: 40 }, (_, i) => `Plato ${i}`);
    const prompt = promptDeLaIlustracion({
      estilo: "CALIDO",
      paleta: ESTILOS_DE_CARTA.CALIDO.paleta,
      platos,
    });
    expect(prompt).toContain("Plato 11");
    expect(prompt).not.toContain("Plato 12");
  });
});
