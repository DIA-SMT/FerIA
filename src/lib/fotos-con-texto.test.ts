import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("next/server", () => ({ after: () => {} }));

const crear = vi.fn();
const ia = { hay: true };
const revision = { modo: "manual" };
vi.mock("@/lib/ai", () => ({
  hayIAConfigurada: () => ia.hay,
  obtenerClienteIA: () => ({ chat: { completions: { create: crear } } }),
}));
vi.mock("@/lib/revision-con-migue", () => ({
  MODELO_DE_REVISION: "modelo-de-prueba",
  fotosParaMirar: vi.fn(),
  modoDeRevision: () => revision.modo,
}));
vi.mock("@/lib/revision", () => ({ bajarProductoPorFoto: vi.fn() }));
vi.mock("@/lib/refrescar-revision", () => ({ refrescarLoRevisado: vi.fn() }));

const sharp = (await import("sharp")).default;
const {
  fechaDelPlazo,
  leerVeredictoFotos,
  mirarFotoSubida,
  motivoDeBaja,
  promptFotosConTexto,
} = await import("@/lib/fotos-con-texto");

/** Una foto distinta en cada llamada, para no pegarle al recuerdo. */
async function foto(color: number): Promise<Buffer> {
  return sharp({
    create: {
      width: 20,
      height: 20,
      channels: 3,
      background: { r: color, g: 10, b: 10 },
    },
  })
    .png()
    .toBuffer();
}

function contesta(json: string): void {
  crear.mockResolvedValueOnce({ choices: [{ message: { content: json } }] });
}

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
    expect(motivo).toContain("sin textos encima");
  });

  it("la fecha del plazo va en la hora de Tucumán", () => {
    // 22 de diciembre a la 1 de la mañana UTC es el 21 a la noche en Tucumán.
    expect(fechaDelPlazo(new Date("2026-12-22T01:00:00Z"))).toBe(
      "lunes 21 de diciembre",
    );
  });

  describe("al subir una foto", () => {
    beforeEach(() => {
      crear.mockReset();
      ia.hay = true;
      revision.modo = "manual";
    });

    it("dice qué vio si tiene textos encima", async () => {
      contesta('{"limpia": false, "motivo": "Es un flyer con precios."}');
      expect(await mirarFotoSubida(await foto(1), "Combo")).toEqual({
        limpia: false,
        motivo: "Es un flyer con precios.",
      });
    });

    it("recuerda la misma foto y no vuelve a preguntar", async () => {
      const misma = await foto(2);
      contesta('{"limpia": false, "motivo": "Tiene el @usuario."}');
      await mirarFotoSubida(misma, "Set");
      expect((await mirarFotoSubida(misma, "Set"))?.limpia).toBe(false);
      expect(crear).toHaveBeenCalledTimes(1);
    });

    it("si el modelo falla no frena nada", async () => {
      crear.mockRejectedValueOnce(new Error("403"));
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      expect(await mirarFotoSubida(await foto(3), "Set")).toBeNull();
      error.mockRestore();
    });

    it("sin IA o con la revisión apagada no pregunta", async () => {
      ia.hay = false;
      expect(await mirarFotoSubida(await foto(4), "Set")).toBeNull();
      ia.hay = true;
      revision.modo = "apagada";
      expect(await mirarFotoSubida(await foto(5), "Set")).toBeNull();
      expect(crear).not.toHaveBeenCalled();
    });
  });
});
