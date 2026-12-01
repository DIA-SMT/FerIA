import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  El tope de «Mejorar imagen con IA»: 5 por día, y el día es el de Tucumán.
  A las 22:00 de allá ya es el día siguiente en UTC, y no por eso se renueva.
  Y la reserva: se cuenta y se anota con candado antes de llamar al modelo,
  así dos pedidos a la vez no pasan el tope.

  La base es una de mentira, en memoria, cuyas transacciones corren de a una,
  como las serializa el `FOR UPDATE` en Postgres.
*/

interface Mejora {
  id: string;
  vendedorId: string;
  creadoEn: Date;
}

interface Donde {
  id?: string;
  vendedorId?: string;
  creadoEn?: { gte: Date };
}

const base = vi.hoisted(() => ({
  mejoras: [] as Mejora[],
  candados: [] as string[],
  siguiente: 1,
}));

const prisma = vi.hoisted(() => {
  const coincide = (mejora: Mejora, where: Donde) =>
    (where.id === undefined || mejora.id === where.id) &&
    (where.vendedorId === undefined ||
      mejora.vendedorId === where.vendedorId) &&
    (where.creadoEn === undefined || mejora.creadoEn >= where.creadoEn.gte);

  const fotoMejorada = {
    count: vi.fn(
      async ({ where }: { where: Donde }) =>
        base.mejoras.filter((mejora) => coincide(mejora, where)).length,
    ),
    create: vi.fn(
      async ({ data }: { data: { vendedorId: string; creadoEn?: Date } }) => {
        const mejora = {
          id: `m${base.siguiente++}`,
          vendedorId: data.vendedorId,
          creadoEn: data.creadoEn ?? new Date(),
        };
        base.mejoras.push(mejora);
        return { id: mejora.id };
      },
    ),
    deleteMany: vi.fn(async ({ where }: { where: Donde }) => {
      const antes = base.mejoras.length;
      base.mejoras = base.mejoras.filter((mejora) => !coincide(mejora, where));
      return { count: antes - base.mejoras.length };
    }),
  };

  // Las transacciones, de a una: es lo que garantiza el candado de la fila.
  let cola: Promise<unknown> = Promise.resolve();
  const $transaction = vi.fn((cuerpo: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      fotoMejorada,
      $queryRaw: vi.fn(
        async (partes: TemplateStringsArray, ...valores: unknown[]) => {
          base.candados.push(`${partes.join("?")}|${valores.join(",")}`);
          return [];
        },
      ),
    };
    const turno = cola.then(async () => {
      // Un respiro adentro, para que un pedido simultáneo intente meterse.
      await new Promise((resolver) => setTimeout(resolver, 5));
      return cuerpo(tx);
    });
    cola = turno.catch(() => undefined);
    return turno;
  });

  return { fotoMejorada, $transaction };
});

vi.mock("@/lib/db", () => ({ prisma }));

import {
  fotosIARestantes,
  liberarFotoMejorada,
  reservarFotoMejorada,
} from "@/lib/cupo-fotos-ia";
import { inicioDelDiaEnZona } from "@/lib/format";
import { FOTOS_IA_POR_DIA } from "@/lib/fotos-producto";

const AHORA = new Date("2026-11-25T15:00:00Z");

function hechas(vendedorId: string, cantidad: number, creadoEn = AHORA) {
  for (let i = 0; i < cantidad; i++) {
    base.mejoras.push({ id: `m${base.siguiente++}`, vendedorId, creadoEn });
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  base.mejoras = [];
  base.candados = [];
  base.siguiente = 1;
});

describe("el día de Tucumán", () => {
  it("empieza a las 00:00 de allá, que son las 03:00 UTC", () => {
    expect(inicioDelDiaEnZona(new Date("2026-11-25T15:00:00Z"))).toEqual(
      new Date("2026-11-25T03:00:00Z"),
    );
  });

  it("a las 22:00 de Tucumán sigue siendo el mismo día", () => {
    // 22:00 del 25 en Tucumán = 01:00 del 26 en UTC.
    expect(inicioDelDiaEnZona(new Date("2026-11-26T01:00:00Z"))).toEqual(
      new Date("2026-11-25T03:00:00Z"),
    );
  });

  it("a la medianoche de Tucumán ya es el día siguiente", () => {
    expect(inicioDelDiaEnZona(new Date("2026-11-26T03:00:00Z"))).toEqual(
      new Date("2026-11-26T03:00:00Z"),
    );
  });
});

describe("cuántas fotos le quedan por mejorar", () => {
  it("cuenta sólo las de hoy y del feriante", async () => {
    hechas("v1", 2);
    hechas("v1", 3, new Date("2026-11-25T02:59:00Z")); // ayer en Tucumán
    hechas("v2", 4);
    expect(await fotosIARestantes("v1", AHORA)).toBe(3);
    expect(prisma.fotoMejorada.count).toHaveBeenCalledWith({
      where: {
        vendedorId: "v1",
        creadoEn: { gte: new Date("2026-11-25T03:00:00Z") },
      },
    });
  });

  it("nunca da menos de cero", async () => {
    hechas("v1", 7);
    expect(await fotosIARestantes("v1", AHORA)).toBe(0);
  });
});

describe("la reserva de una mejora", () => {
  it("con lugar, bloquea al emprendedor y la anota antes de pedir nada", async () => {
    hechas("v1", 1);

    const reserva = await reservarFotoMejorada("v1", AHORA);

    expect(reserva).toEqual({
      ok: true,
      id: "m2",
      restantes: FOTOS_IA_POR_DIA - 2,
    });
    expect(base.candados).toHaveLength(1);
    expect(base.candados[0]).toMatch(/FOR UPDATE/);
    expect(base.candados[0]).toMatch(/\|v1$/);
    expect(base.mejoras.at(-1)).toEqual({
      id: "m2",
      vendedorId: "v1",
      creadoEn: AHORA,
    });
  });

  it("sin lugar, no anota nada", async () => {
    hechas("v1", FOTOS_IA_POR_DIA);

    expect(await reservarFotoMejorada("v1", AHORA)).toEqual({ ok: false });
    expect(base.mejoras).toHaveLength(FOTOS_IA_POR_DIA);
  });

  it("con un solo lugar y tres pedidos a la vez, pasa uno", async () => {
    hechas("v1", FOTOS_IA_POR_DIA - 1);

    const reservas = await Promise.all([
      reservarFotoMejorada("v1", AHORA),
      reservarFotoMejorada("v1", AHORA),
      reservarFotoMejorada("v1", AHORA),
    ]);

    expect(reservas.filter((reserva) => reserva.ok)).toHaveLength(1);
    expect(await fotosIARestantes("v1", AHORA)).toBe(0);
  });

  it("la que falla se libera y el lugar vuelve", async () => {
    hechas("v1", FOTOS_IA_POR_DIA - 1);
    const reserva = await reservarFotoMejorada("v1", AHORA);
    expect(reserva.ok).toBe(true);
    if (!reserva.ok) return;
    expect(reserva.restantes).toBe(0);

    await liberarFotoMejorada(reserva.id);

    expect(await fotosIARestantes("v1", AHORA)).toBe(1);
  });
});
