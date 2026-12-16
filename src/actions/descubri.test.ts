import { beforeEach, describe, expect, it, vi } from "vitest";

const productosDeDescubri = vi.fn();

vi.mock("@/lib/descubri-datos", () => ({
  POR_TANDA: 10,
  esSemillaValida: (semilla: string) => /^\d{4}-\d{2}-\d{2}$/.test(semilla),
  productosDeDescubri: (semilla: string) => productosDeDescubri(semilla),
}));

const { masDeDescubri } = await import("@/actions/descubri");

const lista = Array.from({ length: 25 }, (_, i) => ({ id: `p${i}` }));

describe("masDeDescubri", () => {
  beforeEach(() => {
    productosDeDescubri.mockReset();
    productosDeDescubri.mockResolvedValue(lista);
  });

  it("devuelve la tanda que sigue a lo que ya tiene", async () => {
    const tanda = await masDeDescubri("2026-12-16", 10);
    expect(tanda.map((p) => p.id)).toEqual(
      Array.from({ length: 10 }, (_, i) => `p${i + 10}`),
    );
    expect(productosDeDescubri).toHaveBeenCalledWith("2026-12-16");
  });

  it("la última tanda viene corta, y después vacía", async () => {
    expect(await masDeDescubri("2026-12-16", 20)).toHaveLength(5);
    expect(await masDeDescubri("2026-12-16", 25)).toEqual([]);
  });

  it("con datos sin sentido no consulta y devuelve vacío", async () => {
    for (const [semilla, desde] of [
      ["hoy", 10],
      ["2026-12-16", -1],
      ["2026-12-16", 1.5],
      ["2026-12-16", 1e9],
    ] as const) {
      expect(await masDeDescubri(semilla, desde)).toEqual([]);
    }
    expect(productosDeDescubri).not.toHaveBeenCalled();
  });
});
