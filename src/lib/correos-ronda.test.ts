import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  vendedor: { findMany: vi.fn() },
  producto: { count: vi.fn() },
  correoEnviado: { create: vi.fn() },
}));
const enviarCorreo = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({ prisma }));
vi.mock("@/lib/correo", () => ({ enviarCorreo, hayCorreo: () => true }));

import {
  DIAS_ANTES_DEL_AVISO,
  rondaDeCorreos,
} from "@/lib/correos-a-feriantes";

const feriante = (id: string) => ({
  id,
  emprendimiento: `Emprendimiento ${id}`,
  usuario: { email: `${id}@gmail.com`, nombre: "ANA" },
});

describe("rondaDeCorreos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.producto.count.mockResolvedValue(0);
  });

  it("busca sólo a los que entraron hace más de los días de espera", async () => {
    prisma.vendedor.findMany.mockResolvedValue([]);
    const ahora = new Date("2026-12-28T15:00:00Z");
    await rondaDeCorreos(ahora);

    const limite = new Date(
      ahora.getTime() - DIAS_ANTES_DEL_AVISO * 24 * 60 * 60 * 1000,
    );
    const where = prisma.vendedor.findMany.mock.calls[0]![0].where;
    expect(where.OR).toEqual([
      { revisadoEn: null },
      { revisadoEn: { lte: limite } },
    ]);
    expect(where.usuario.AND).toContainEqual({ creadoEn: { lte: limite } });
    expect(where.correosEnviados).toEqual({
      none: { tipo: "CARGAR_PRODUCTOS" },
    });
  });

  it("les manda y los anota; saltea al que ya publicó", async () => {
    prisma.vendedor.findMany.mockResolvedValue([feriante("a"), feriante("b")]);
    prisma.producto.count.mockImplementation(({ where }) =>
      Promise.resolve(where.vendedorId === "b" ? 1 : 0),
    );

    const enviados = await rondaDeCorreos(new Date());

    expect(enviados).toBe(1);
    expect(enviarCorreo).toHaveBeenCalledTimes(1);
    expect(enviarCorreo.mock.calls[0]![0].para).toBe("a@gmail.com");
    expect(prisma.correoEnviado.create).toHaveBeenCalledWith({
      data: { vendedorId: "a", tipo: "CARGAR_PRODUCTOS", para: "a@gmail.com" },
    });
  });

  it("si Gmail falla no lo anota, así se reintenta", async () => {
    prisma.vendedor.findMany.mockResolvedValue([feriante("a")]);
    enviarCorreo.mockRejectedValueOnce(new Error("535"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await rondaDeCorreos(new Date())).toBe(0);
    expect(prisma.correoEnviado.create).not.toHaveBeenCalled();
  });
});
