import { describe, expect, it } from "vitest";

import {
  AVISO_ALCOHOL,
  conAvisoDeAlcohol,
  hablaDeAlcohol,
} from "@/lib/aviso-alcohol";

describe("aviso de alcohol", () => {
  it("lo agrega cuando la charla es de tragos", () => {
    const respuesta = conAvisoDeAlcohol(
      "quiero tomar unos ricos tragos",
      "Podés visitar a BARRA DE COCTELES BDC.",
    );
    expect(respuesta.endsWith(AVISO_ALCOHOL)).toBe(true);
  });

  it("lo detecta con tildes y mayúsculas", () => {
    expect(hablaDeAlcohol("¿Quién vende CERVEZA artesanal?")).toBe(true);
    expect(hablaDeAlcohol("Busco un buen Fernét")).toBe(true);
    expect(hablaDeAlcohol("La coctelería de la feria")).toBe(true);
  });

  it("no lo agrega si no hay alcohol", () => {
    const respuesta = "Corina Aroma y Diseño vende sahumerios.";
    expect(conAvisoDeAlcohol("Quiero sahumerios", respuesta)).toBe(respuesta);
    expect(hablaDeAlcohol("Busco un rompecabezas de madera")).toBe(false);
    expect(hablaDeAlcohol("Vinilos decorativos")).toBe(false);
  });

  it("no lo repite si la respuesta ya avisa", () => {
    const respuesta = "Hay vinos en la feria. Sólo para mayores de 18.";
    expect(conAvisoDeAlcohol("vinos", respuesta)).toBe(respuesta);
  });
});
