import { describe, expect, it } from "vitest";

import {
  promptDePublicidad,
  RECORDATORIO_DE_PUBLICIDAD,
} from "@/lib/ia-publicidad";

/*
  El pedido de la escena publicitaria, rehecho el 3/12/2026 después de una
  publicidad con los sándwiches cambiados y una jarra flotando.
*/

const VARIOS = {
  productos: ["batido de banana", "Apretao de JyQ", "Apretao de ternera"],
  rubro: "Gastronomía",
};
const UNO = { productos: ["Poncho de vicuña"], rubro: "Artesanías" };

describe("el pedido de la escena publicitaria", () => {
  it("nombra cada foto en orden, para no mezclar dos parecidos", () => {
    const prompt = promptDePublicidad(VARIOS);
    expect(prompt).toContain(
      "uno por foto, en este orden: Foto 1: batido de banana; Foto 2: Apretao de JyQ; Foto 3: Apretao de ternera.",
    );
    expect(prompt).toContain(
      "cada uno tiene que seguir siendo igual a su propia foto",
    );
  });

  it("con uno solo, sin numerar", () => {
    const prompt = promptDePublicidad(UNO);
    expect(prompt).toContain(
      "PRODUCTO (rubro Artesanías), el de la foto: Poncho de vicuña.",
    );
    expect(prompt).not.toContain("Foto 1");
    expect(prompt).not.toContain("su propia foto");
  });

  it("las prohibiciones van primero y la fidelidad es la regla 1", () => {
    const prompt = promptDePublicidad(VARIOS);
    expect(prompt.startsWith("PROHIBICIONES ABSOLUTAS")).toBe(true);
    expect(prompt).toMatch(/\n1\. Los productos son los protagonistas/);
    expect(prompt).toContain("como si lo recortaras de la foto");
  });

  it("pide una foto real, sin nada flotando ni a medio servir", () => {
    const prompt = promptDePublicidad(VARIOS);
    expect(prompt).toContain("Tiene que parecer una foto real");
    expect(prompt).toMatch(
      /\n2\. Todo tiene que poder existir en una foto real/,
    );
    expect(prompt).toContain("una jarra sirviendo sin la mano que la sostiene");
  });

  it("lo marketinero mejora la escena y nunca el producto", () => {
    expect(promptDePublicidad(VARIOS)).toContain(
      "Lo que se mejora es la escena, la luz y el encuadre, nunca el producto.",
    );
  });

  it("las reglas van numeradas de corrido, con uno o con varios", () => {
    for (const contexto of [UNO, VARIOS]) {
      const numeros = [
        ...promptDePublicidad(contexto).matchAll(/^(\d+)\. /gm),
      ].map((m) => Number(m[1]));
      expect(numeros).toEqual(numeros.map((_, indice) => indice + 1));
    }
  });

  it("después de las fotos recuerda lo que más falló", () => {
    expect(RECORDATORIO_DE_PUBLICIDAD).toContain("idéntico a su foto");
    expect(RECORDATORIO_DE_PUBLICIDAD).toContain("nada flotando");
    expect(RECORDATORIO_DE_PUBLICIDAD).toContain("ni una letra");
  });
});
