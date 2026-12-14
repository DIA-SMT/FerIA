import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("next/server", () => ({ after: () => {} }));

const { fechaDelPlazo, leerVeredictoFotos, motivoDeBaja, promptFotosConTexto } =
  await import("@/lib/fotos-con-texto");

describe("fotos con texto encima", () => {
  it("sólo un false claro es «tiene texto»", () => {
    expect(
      leerVeredictoFotos(
        '{"limpia": false, "motivo": "La primera foto tiene el @usuario encima."}',
      ),
    ).toEqual({
      limpia: false,
      motivo: "La primera foto tiene el @usuario encima.",
    });
    expect(leerVeredictoFotos('{"limpia": true, "motivo": "ok"}').limpia).toBe(
      true,
    );
    // Ante la duda no se avisa: un aviso de más le cuesta la baja a alguien.
    expect(leerVeredictoFotos("no sé").limpia).toBe(true);
    expect(leerVeredictoFotos('{"limpia": "false"}').limpia).toBe(true);
    expect(leerVeredictoFotos(null).limpia).toBe(true);
  });

  it("si el modelo no dice el motivo, pone uno", () => {
    expect(leerVeredictoFotos('{"limpia": false}').motivo).toBe(
      "Una foto tiene textos encima",
    );
  });

  it("el prompt no cuenta las etiquetas ni las marcas de agua chicas", () => {
    const prompt = promptFotosConTexto("Set «matero»");
    expect(prompt).toContain("impreso o grabado en el producto");
    expect(prompt).toContain("Photoroom");
    expect(prompt).toContain("historia de Instagram");
    // El nombre lo escribió el feriante: sin comillas que lo cierren antes.
    expect(prompt).toContain("«Set matero»");
  });

  it("el motivo de la baja dice qué vio y qué hacer", () => {
    const motivo = motivoDeBaja(
      "La primera foto es una historia de Instagram.",
    );
    expect(motivo).toContain(
      "Dado de baja por la foto: La primera foto es una historia de Instagram.",
    );
    expect(motivo).toContain("Mejorar imagen con IA");
  });

  it("la fecha del plazo va en la hora de Tucumán", () => {
    // 22 de diciembre a la 1 de la mañana UTC es el 21 a la noche en Tucumán.
    expect(fechaDelPlazo(new Date("2026-12-22T01:00:00Z"))).toBe(
      "lunes 21 de diciembre",
    );
  });
});
