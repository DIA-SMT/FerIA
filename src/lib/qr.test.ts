import { afterEach, describe, expect, it, vi } from "vitest";

import { enlaceDelQr, origenDelQr, textoDeEscaneos } from "@/lib/qr";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("el QR del feriante", () => {
  it("va a /qr/<id> y no al slug, que cambia con el nombre", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://feria.smt.gob.ar/");
    expect(enlaceDelQr("cm123abc")).toBe(
      "https://feria.smt.gob.ar/qr/cm123abc",
    );
    expect(enlaceDelQr("cm123abc", "carta")).toBe(
      "https://feria.smt.gob.ar/qr/cm123abc?de=carta",
    );
  });

  it("cualquier origen que no sea la carta cuenta como el cartel", () => {
    expect(origenDelQr("carta")).toBe("carta");
    expect(origenDelQr("otro")).toBe("qr");
    expect(origenDelQr(null)).toBe("qr");
  });
});

describe("cuánta gente entró con el QR", () => {
  it("sin nadie todavía, le dice para qué sirve", () => {
    expect(textoDeEscaneos({ total: 0, carta: 0 }, true)).toMatch(
      /Todavía nadie/,
    );
  });

  it("cuenta en singular y en plural", () => {
    expect(textoDeEscaneos({ total: 1, carta: 0 }, false)).toBe(
      "En los últimos 30 días entró 1 persona a tu stand con tu QR.",
    );
    expect(textoDeEscaneos({ total: 12, carta: 0 }, false)).toBe(
      "En los últimos 30 días entraron 12 personas a tu stand con tu QR.",
    );
  });

  it("a los gastronómicos les dice cuántos vinieron de la carta", () => {
    expect(textoDeEscaneos({ total: 12, carta: 5 }, true)).toBe(
      "En los últimos 30 días entraron 12 personas a tu stand con tu QR (5 desde tu carta impresa).",
    );
    expect(textoDeEscaneos({ total: 3, carta: 3 }, true)).toMatch(
      /\(todas desde tu carta impresa\)/,
    );
    expect(textoDeEscaneos({ total: 12, carta: 0 }, true)).not.toMatch(/carta/);
  });
});
