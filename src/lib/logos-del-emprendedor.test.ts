import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  Las propuestas de «Crear mi logo con Migue» en la base y el almacenamiento:
  que el tope se cuente y se anote en la misma transacción —y con candado—
  antes de llamar al modelo, que una tanda sin propuestas no cuente, que sólo
  se pueda elegir una propuesta propia y vigente, y que la poda borre las de
  todos los que abandonaron la página.

  La base es una de mentira, en memoria, cuyas transacciones corren de a una,
  como las serializa el `FOR UPDATE` en Postgres.
*/

interface Tanda {
  id: string;
  vendedorId: string;
  creadoEn: Date;
  propuestas: string[];
}

const base = vi.hoisted(() => ({
  tandas: [] as Tanda[],
  candados: [] as string[],
  siguiente: 1,
}));

const prisma = vi.hoisted(() => {
  const coincide = (
    tanda: Tanda,
    where: {
      id?: string | { in: string[] };
      vendedorId?: string;
      creadoEn?: { gt?: Date; lte?: Date };
      propuestas?: { isEmpty: boolean };
    } = {},
  ) => {
    if (typeof where.id === "string" && tanda.id !== where.id) return false;
    if (typeof where.id === "object" && !where.id.in.includes(tanda.id)) {
      return false;
    }
    if (where.vendedorId && tanda.vendedorId !== where.vendedorId) return false;
    if (where.creadoEn?.gt && !(tanda.creadoEn > where.creadoEn.gt)) return false;
    if (where.creadoEn?.lte && !(tanda.creadoEn <= where.creadoEn.lte)) {
      return false;
    }
    if (where.propuestas && (tanda.propuestas.length === 0) !== where.propuestas.isEmpty) {
      return false;
    }
    return true;
  };

  const tandaDeLogos = {
    findMany: vi.fn(async ({ where, take }: { where: object; take?: number }) => {
      const filas = base.tandas
        .filter((tanda) => coincide(tanda, where))
        .map((tanda) => ({ ...tanda, propuestas: [...tanda.propuestas] }));
      return take ? filas.slice(0, take) : filas;
    }),
    create: vi.fn(async ({ data }: { data: Partial<Tanda> }) => {
      const tanda: Tanda = {
        id: `t${base.siguiente++}`,
        vendedorId: data.vendedorId!,
        creadoEn: data.creadoEn ?? new Date(),
        propuestas: data.propuestas ?? [],
      };
      base.tandas.push(tanda);
      return { id: tanda.id };
    }),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { propuestas: { push: string } };
      }) => {
        const tanda = base.tandas.find((otra) => otra.id === where.id);
        if (!tanda) throw new Error("No existe la tanda.");
        tanda.propuestas.push(data.propuestas.push);
        return tanda;
      },
    ),
    updateMany: vi.fn(
      async ({ where, data }: { where: object; data: { propuestas: string[] } }) => {
        const filas = base.tandas.filter((tanda) => coincide(tanda, where));
        for (const tanda of filas) tanda.propuestas = [...data.propuestas];
        return { count: filas.length };
      },
    ),
    deleteMany: vi.fn(async ({ where }: { where: object }) => {
      const antes = base.tandas.length;
      base.tandas = base.tandas.filter((tanda) => !coincide(tanda, where));
      return { count: antes - base.tandas.length };
    }),
  };

  // Las transacciones, de a una: es lo que garantiza el candado de la fila.
  let cola: Promise<unknown> = Promise.resolve();
  const $transaction = vi.fn(
    (cuerpo: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        tandaDeLogos,
        $queryRaw: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
          base.candados.push(`${partes.join("?")}|${valores.join(",")}`);
          return [];
        }),
      };
      const turno = cola.then(async () => {
        // Un respiro adentro, para que un pedido simultáneo intente meterse.
        await new Promise((resolver) => setTimeout(resolver, 5));
        return cuerpo(tx);
      });
      cola = turno.catch(() => undefined);
      return turno;
    },
  );

  return { tandaDeLogos, $transaction };
});

const almacenamiento = vi.hoisted(() => ({
  eliminar: vi.fn(async (ruta: string) => {
    void ruta;
  }),
}));

vi.mock("@/lib/db", () => ({ prisma }));
vi.mock("@/lib/storage", () => ({ almacenamiento }));

import {
  TANDAS_DE_LOGOS_POR_PERIODO,
  PERIODO_DE_LOGOS_MS,
} from "@/lib/logo-con-migue";
import {
  anotarPropuesta,
  borrarPropuestas,
  carpetaDePropuestas,
  cerrarTanda,
  consultarCupoDeLogos,
  esPropuestaDelEmprendedor,
  podarPropuestasVencidas,
  propuestasDelEmprendedor,
  reservarTandaDeLogos,
} from "@/lib/logos-del-emprendedor";

const UN_DIA = 24 * 60 * 60 * 1000;
const AHORA = new Date("2026-11-30T15:00:00.000Z");
const haceDias = (dias: number) => new Date(AHORA.getTime() - dias * UN_DIA);
const ruta = (vendedor: string, nombre: string) =>
  `productos/vendedores/${vendedor}/logo-propuestas/${nombre}.webp`;

function tanda(
  vendedorId: string,
  creadoEn: Date,
  propuestas: string[],
): Tanda {
  const nueva = { id: `t${base.siguiente++}`, vendedorId, creadoEn, propuestas };
  base.tandas.push(nueva);
  return nueva;
}

beforeEach(() => {
  vi.clearAllMocks();
  base.tandas = [];
  base.candados = [];
  base.siguiente = 1;
});

describe("la carpeta de las propuestas", () => {
  it("está dentro de la del emprendedor", () => {
    expect(carpetaDePropuestas("v1")).toBe("vendedores/v1/logo-propuestas");
  });
});

describe("la reserva de una tanda", () => {
  it("con lugar, bloquea al emprendedor y anota la tanda antes de pedir nada", async () => {
    const reserva = await reservarTandaDeLogos("v1", AHORA);

    expect(reserva).toEqual({ ok: true, tandaId: "t1" });
    expect(base.candados).toHaveLength(1);
    expect(base.candados[0]).toMatch(/FOR UPDATE/);
    expect(base.candados[0]).toMatch(/\|v1$/);
    expect(base.tandas).toEqual([
      { id: "t1", vendedorId: "v1", creadoEn: AHORA, propuestas: [] },
    ]);
  });

  it("sin lugar, no anota nada y dice desde cuándo puede", async () => {
    tanda("v1", haceDias(1), []);
    tanda("v1", haceDias(2), [ruta("v1", "a")]);
    tanda("v1", haceDias(6), []);

    const reserva = await reservarTandaDeLogos("v1", AHORA);

    expect(reserva.ok).toBe(false);
    if (reserva.ok) return;
    expect(reserva.cupo.restantes).toBe(0);
    expect(reserva.cupo.proxima).toEqual(
      new Date(haceDias(6).getTime() + PERIODO_DE_LOGOS_MS),
    );
    expect(base.tandas).toHaveLength(3);
  });

  it("las tandas de otro emprendedor no cuentan", async () => {
    tanda("v2", haceDias(1), []);
    tanda("v2", haceDias(1), []);
    tanda("v2", haceDias(1), []);
    expect((await reservarTandaDeLogos("v1", AHORA)).ok).toBe(true);
  });

  it("dos pedidos a la vez con un solo lugar: pasa uno", async () => {
    tanda("v1", haceDias(1), [ruta("v1", "a")]);
    tanda("v1", haceDias(2), [ruta("v1", "b")]);

    const [una, otra] = await Promise.all([
      reservarTandaDeLogos("v1", AHORA),
      reservarTandaDeLogos("v1", AHORA),
    ]);

    expect([una.ok, otra.ok].sort()).toEqual([false, true]);
    expect(base.tandas.filter((t) => t.vendedorId === "v1")).toHaveLength(
      TANDAS_DE_LOGOS_POR_PERIODO,
    );
  });

  it("cinco pedidos a la vez sin tandas: pasan las del tope", async () => {
    const reservas = await Promise.all(
      Array.from({ length: 5 }, () => reservarTandaDeLogos("v1", AHORA)),
    );
    expect(reservas.filter((reserva) => reserva.ok)).toHaveLength(
      TANDAS_DE_LOGOS_POR_PERIODO,
    );
    expect((await consultarCupoDeLogos("v1", AHORA)).restantes).toBe(0);
  });
});

describe("el cierre de la tanda", () => {
  it("las propuestas se anotan a medida que se guardan", async () => {
    const reserva = await reservarTandaDeLogos("v1", AHORA);
    if (!reserva.ok) throw new Error("Tendría que haber lugar.");
    await anotarPropuesta(reserva.tandaId, ruta("v1", "b"));
    await anotarPropuesta(reserva.tandaId, ruta("v1", "a"));
    expect(base.tandas[0]?.propuestas).toEqual([ruta("v1", "b"), ruta("v1", "a")]);

    // Al cerrar quedan en el orden de las variantes.
    await cerrarTanda(reserva.tandaId, [ruta("v1", "a"), ruta("v1", "b")]);
    expect(base.tandas[0]?.propuestas).toEqual([ruta("v1", "a"), ruta("v1", "b")]);
    expect((await consultarCupoDeLogos("v1", AHORA)).restantes).toBe(
      TANDAS_DE_LOGOS_POR_PERIODO - 1,
    );
  });

  it("si no salió ninguna, la tanda se borra y no cuenta", async () => {
    const reserva = await reservarTandaDeLogos("v1", AHORA);
    if (!reserva.ok) throw new Error("Tendría que haber lugar.");
    await cerrarTanda(reserva.tandaId, []);
    expect(base.tandas).toEqual([]);
    expect((await consultarCupoDeLogos("v1", AHORA)).restantes).toBe(
      TANDAS_DE_LOGOS_POR_PERIODO,
    );
  });
});

describe("elegir una propuesta", () => {
  it("sólo una propia y vigente", async () => {
    tanda("v1", haceDias(1), [ruta("v1", "mia")]);
    tanda("v1", haceDias(8), [ruta("v1", "vencida")]);
    tanda("v2", haceDias(1), [ruta("v2", "ajena")]);

    expect(await esPropuestaDelEmprendedor("v1", ruta("v1", "mia"), AHORA)).toBe(true);
    expect(await esPropuestaDelEmprendedor("v1", ruta("v2", "ajena"), AHORA)).toBe(
      false,
    );
    expect(await esPropuestaDelEmprendedor("v1", ruta("v1", "vencida"), AHORA)).toBe(
      false,
    );
    // Una ruta de su carpeta que no es una propuesta anotada, tampoco.
    expect(
      await esPropuestaDelEmprendedor("v1", "productos/vendedores/v1/foto.webp", AHORA),
    ).toBe(false);
    expect(await esPropuestaDelEmprendedor("v1", "", AHORA)).toBe(false);
  });

  it("al elegir se borran todas las suyas, y las tandas siguen contando", async () => {
    tanda("v1", haceDias(1), [ruta("v1", "a"), ruta("v1", "b")]);
    tanda("v1", haceDias(3), [ruta("v1", "c")]);
    tanda("v2", haceDias(1), [ruta("v2", "d")]);

    await borrarPropuestas("v1");

    expect(almacenamiento.eliminar.mock.calls.map(([borrada]) => borrada).sort()).toEqual(
      [ruta("v1", "a"), ruta("v1", "b"), ruta("v1", "c")],
    );
    expect(base.tandas.map((t) => t.propuestas)).toEqual([[], [], [ruta("v2", "d")]]);
    expect((await consultarCupoDeLogos("v1", AHORA)).restantes).toBe(1);
  });
});

describe("la poda", () => {
  it("al entrar, muestra las vigentes y poda las suyas vencidas", async () => {
    tanda("v1", haceDias(8), [ruta("v1", "vieja")]);
    tanda("v1", haceDias(2), [ruta("v1", "media")]);
    tanda("v1", haceDias(0.5), [ruta("v1", "nueva")]);

    expect(await propuestasDelEmprendedor("v1", AHORA)).toEqual([
      ruta("v1", "nueva"),
      ruta("v1", "media"),
    ]);
    expect(almacenamiento.eliminar).toHaveBeenCalledTimes(1);
    expect(almacenamiento.eliminar).toHaveBeenCalledWith(ruta("v1", "vieja"));
    expect(base.tandas[0]?.propuestas).toEqual([]);
  });

  it("borra las de todos los que abandonaron la página hace una semana", async () => {
    tanda("v1", haceDias(9), [ruta("v1", "a")]);
    tanda("v2", haceDias(7), [ruta("v2", "b"), ruta("v2", "c")]);
    tanda("v3", haceDias(6.9), [ruta("v3", "d")]);
    tanda("v4", haceDias(20), []);

    expect(await podarPropuestasVencidas(AHORA)).toBe(2);
    expect(almacenamiento.eliminar.mock.calls.map(([borrada]) => borrada).sort()).toEqual(
      [ruta("v1", "a"), ruta("v2", "b"), ruta("v2", "c")],
    );
    expect(base.tandas.map((t) => t.propuestas)).toEqual([
      [],
      [],
      [ruta("v3", "d")],
      [],
    ]);
    // Las tandas quedan: siguen siendo parte de la historia del tope.
    expect(base.tandas).toHaveLength(4);
  });

  it("sin nada que podar, no borra nada", async () => {
    tanda("v1", haceDias(1), [ruta("v1", "a")]);
    expect(await podarPropuestasVencidas(AHORA)).toBe(0);
    expect(almacenamiento.eliminar).not.toHaveBeenCalled();
    expect(prisma.tandaDeLogos.updateMany).not.toHaveBeenCalled();
  });
});
