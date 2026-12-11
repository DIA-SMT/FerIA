import type { Rubro } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

/*
  `buscarFeriantesPublicos` con una base de mentira: dos stands, cada uno de
  su rubro. El caso sale de una prueba de Migue del 11/12/2026: a «espejos
  decorados para el living» le sumó el rubro Decoración, y los espejos los
  vende un stand de Artesanías.
*/

const { stands } = vi.hoisted(() => ({
  stands: [
    {
      id: "libet",
      emprendimiento: "Libet Arte & Esencia",
      slug: "libet-arte-esencia",
      rubro: "ARTESANIAS" as Rubro,
      descripcion: "Mosaiquismo y vitrofusión.",
      productos: [
        { nombre: "Espejo floral de autor", descripcion: null },
        { nombre: "Espejo redondo decorado", descripcion: null },
      ],
    },
    {
      id: "deco",
      emprendimiento: "Casa Linda Deco",
      slug: "casa-linda-deco",
      rubro: "DECORACION" as Rubro,
      descripcion: "Almohadones y caminos de mesa.",
      productos: [{ nombre: "Almohadón bordado", descripcion: null }],
    },
  ],
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    vendedor: {
      findMany: vi.fn(
        async (argumentos: {
          where: {
            AND?: Array<Record<string, unknown>>;
            id?: { in: string[] };
          };
        }) => {
          // La segunda consulta: el detalle de los elegidos.
          if (argumentos.where.id) {
            return stands
              .filter((stand) => argumentos.where.id!.in.includes(stand.id))
              .map((stand) => ({
                ...stand,
                productos: stand.productos.map(({ nombre }) => ({ nombre })),
                postulaciones: [],
                stands: [],
              }));
          }
          // La primera: los candidatos, con el filtro de rubro si lo hay.
          const rubro = argumentos.where.AND?.find((c) => "rubro" in c)?.rubro;
          return stands.filter((stand) => !rubro || stand.rubro === rubro);
        },
      ),
    },
  },
}));

import { buscarFeriantesPublicos } from "@/lib/consultas-publicas";

const paginas = (
  resultado: Awaited<ReturnType<typeof buscarFeriantesPublicos>>,
) =>
  "feriantes" in resultado
    ? resultado.feriantes.map((feriante) => feriante.pagina)
    : [];

describe("buscarFeriantesPublicos con rubro", () => {
  it("si en el rubro nadie lo vende, lo busca en todos y lo avisa", async () => {
    const resultado = await buscarFeriantesPublicos({
      texto: "espejos",
      rubro: "DECORACION",
    });
    expect(paginas(resultado)).toEqual(["/stands/libet-arte-esencia"]);
    expect("aviso" in resultado && resultado.aviso).toMatch(/Decoración/);
  });

  it("si en el rubro hay quien lo vende, se queda en el rubro", async () => {
    const resultado = await buscarFeriantesPublicos({
      texto: "almohadones",
      rubro: "DECORACION",
    });
    expect(paginas(resultado)).toEqual(["/stands/casa-linda-deco"]);
    expect("aviso" in resultado).toBe(false);
  });

  it("sin texto, el rubro solo no se ensancha", async () => {
    const resultado = await buscarFeriantesPublicos({ rubro: "DECORACION" });
    expect(paginas(resultado)).toEqual(["/stands/casa-linda-deco"]);
  });

  it("si no lo vende nadie, sigue sin encontrar", async () => {
    const resultado = await buscarFeriantesPublicos({
      texto: "bicicletas",
      rubro: "DECORACION",
    });
    expect(paginas(resultado)).toEqual([]);
  });
});
