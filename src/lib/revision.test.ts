import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  Una base en memoria con lo justo que usa `revision.ts`. Las operaciones son
  perezosas, como las de Prisma: no corren hasta que alguien las espera o las
  mete en una transacción. Importa, porque `aprobarCambio` arma la marca de
  «aprobado» antes de saber si va a poder aplicarlo.
*/
type Fila = Record<string, unknown>;

const { base, tabla, eliminar, pedirRevisionDeMigue } = vi.hoisted(() => {
  const base = {
    cambios: [] as Fila[],
    vendedores: [] as Fila[],
    productos: [] as Fila[],
    propuestas: [] as Fila[],
  };

  let secuencia = 0;

  // Prisma devuelve copias: modificar la base después no cambia lo leído.
  const copia = <T>(valor: T): T =>
    valor === null ? valor : (JSON.parse(JSON.stringify(valor)) as T);

  function perezosa<T>(correr: () => T) {
    return {
      then(
        resolver: (valor: T) => unknown,
        rechazar?: (error: unknown) => unknown,
      ) {
        try {
          return Promise.resolve(resolver(correr()));
        } catch (error) {
          return rechazar
            ? Promise.resolve(rechazar(error))
            : Promise.reject(error);
        }
      },
    };
  }

  // Las fechas pueden venir como Date o, después de una copia, como texto.
  const instante = (valor: unknown) => new Date(valor as string).getTime();

  function coincide(fila: Fila, where: Fila): boolean {
    return Object.entries(where).every(([campo, valor]) => {
      if (valor instanceof Date) {
        return fila[campo] != null && instante(fila[campo]) === valor.getTime();
      }
      if (valor && typeof valor === "object" && "gt" in (valor as Fila)) {
        return (
          fila[campo] != null &&
          instante(fila[campo]) > instante((valor as { gt: unknown }).gt)
        );
      }
      if (valor && typeof valor === "object" && "in" in (valor as Fila)) {
        return (valor as { in: unknown[] }).in.includes(fila[campo]);
      }
      if (valor && typeof valor === "object" && "not" in (valor as Fila)) {
        return fila[campo] !== (valor as { not: unknown }).not;
      }
      // Una columna que la fila no trae es NULL, como en la base.
      return (fila[campo] ?? null) === valor;
    });
  }

  function tabla(nombre: keyof typeof base) {
    return {
      findFirst: ({ where }: { where: Fila }) =>
        perezosa(() =>
          copia(base[nombre].filter((f) => coincide(f, where)).at(-1) ?? null),
        ),
      findUnique: ({ where, include }: { where: Fila; include?: Fila }) =>
        perezosa(() => {
          const fila = base[nombre].find((f) => coincide(f, where));
          if (!fila) return null;
          const extra: Fila = {};
          if (include?.vendedor) {
            extra.vendedor = base.vendedores.find(
              (v) => v.id === fila.vendedorId,
            );
          }
          if (include?.producto) {
            extra.producto =
              base.productos.find((p) => p.id === fila.productoId) ?? null;
          }
          if (include?.propuesta) {
            extra.propuesta =
              base.propuestas.find((p) => p.id === fila.propuestaId) ?? null;
          }
          return copia({ ...fila, ...extra });
        }),
      create: ({ data }: { data: Fila }) =>
        perezosa(() => {
          const fila = { id: `c${++secuencia}`, estado: "PENDIENTE", ...data };
          base[nombre].push(fila);
          return fila;
        }),
      update: ({ where, data }: { where: Fila; data: Fila }) =>
        perezosa(() => {
          const fila = base[nombre].find((f) => coincide(f, where));
          // Como Prisma: P2025 si no hay fila con esas condiciones.
          if (!fila) {
            throw Object.assign(new Error(`no existe en ${nombre}`), {
              code: "P2025",
            });
          }
          Object.assign(fila, data);
          return fila;
        }),
      delete: ({ where }: { where: Fila }) =>
        perezosa(() => {
          base[nombre] = base[nombre].filter((f) => !coincide(f, where));
        }),
      count: ({ where }: { where: Fila }) =>
        perezosa(() => base[nombre].filter((f) => coincide(f, where)).length),
    };
  }

  const eliminar = vi.fn(async (_ruta: string) => undefined);

  const pedirRevisionDeMigue = vi.fn((_cambioId: string) => undefined);

  return { base, tabla, eliminar, pedirRevisionDeMigue };
});

vi.mock("@/lib/db", () => ({
  prisma: {
    cambioDelStand: tabla("cambios"),
    vendedor: tabla("vendedores"),
    producto: tabla("productos"),
    propuestaSelloPropio: tabla("propuestas"),
    // Todo o nada, como la base: si una falla, se deshacen las otras.
    $transaction: async (operaciones: PromiseLike<unknown>[]) => {
      const antes = structuredClone(base);
      try {
        return await Promise.all(operaciones);
      } catch (error) {
        Object.assign(base, antes);
        throw error;
      }
    },
  },
}));

vi.mock("@/lib/storage", () => ({ almacenamiento: { eliminar } }));
vi.mock("@/lib/revision-con-migue", () => ({ pedirRevisionDeMigue }));

import {
  aprobarCambio,
  bajarCambio,
  DIAS_CON_REVISION_POR_PERSONA,
  descartarCambio,
  productoDelDueno,
  proponerCambio,
  propuestaDelDueno,
  rechazarCambio,
  sigueALaVista,
  standDelDueno,
  tipoDelCambio,
} from "@/lib/revision";

const VENDEDOR = {
  id: "v1",
  slug: "dulces-de-la-abuela",
  emprendimiento: "Dulces de la Abuela",
  rubro: "GASTRONOMIA",
  descripcion: "La de antes.",
  imagenPortada: "vendedores/portada-vieja.webp",
  logo: null,
  whatsapp: "3815123456",
  telefono: null,
  email: null,
  instagram: null,
  facebook: null,
  sitioWeb: null,
  direccion: null,
};

function borradas(): string[] {
  return eliminar.mock.calls.map(([ruta]) => ruta);
}

beforeEach(() => {
  base.cambios = [];
  base.vendedores = [{ ...VENDEDOR }];
  base.productos = [];
  base.propuestas = [];
  eliminar.mockClear();
  pedirRevisionDeMigue.mockClear();
});

describe("proponer un cambio", () => {
  it("no toca lo publicado", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "DESCRIPCION",
      datos: { descripcion: "La nueva." },
    });
    expect(base.vendedores[0]!.descripcion).toBe("La de antes.");
    expect(base.cambios).toHaveLength(1);
    expect(base.cambios[0]!.estado).toBe("PENDIENTE");
  });

  it("reemplaza al pendiente de la misma parte y borra la foto que ya no usa", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PORTADA",
      datos: { imagenPortada: "vendedores/propuesta-1.webp" },
    });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PORTADA",
      datos: { imagenPortada: "vendedores/propuesta-2.webp" },
    });

    expect(base.cambios).toHaveLength(1);
    expect(base.cambios[0]!.datos).toEqual({
      imagenPortada: "vendedores/propuesta-2.webp",
    });
    expect(borradas()).toEqual(["vendedores/propuesta-1.webp"]);
  });

  it("vuelve a dejar pendiente uno rechazado, sin el motivo", async () => {
    base.cambios.push({
      id: "r1",
      vendedorId: "v1",
      seccion: "DESCRIPCION",
      productoId: null,
      datos: { descripcion: "Mal." },
      estado: "RECHAZADO",
      motivoRechazo: "Tiene un teléfono.",
    });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "DESCRIPCION",
      datos: { descripcion: "Bien." },
    });
    expect(base.cambios).toHaveLength(1);
    expect(base.cambios[0]).toMatchObject({
      estado: "PENDIENTE",
      motivoRechazo: null,
      datos: { descripcion: "Bien." },
    });
  });

  it("le pide a Migue que lo mire, y otra versión borra lo que dijo de la anterior", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "DESCRIPCION",
      datos: { descripcion: "Una." },
    });
    const id = base.cambios[0]!.id as string;
    expect(pedirRevisionDeMigue).toHaveBeenLastCalledWith(id);

    Object.assign(base.cambios[0]!, {
      veredictoMigue: "MIRAR",
      motivoMigue: "Tiene un teléfono.",
      revisadoPorMigueEn: new Date(),
    });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "DESCRIPCION",
      datos: { descripcion: "Otra." },
    });
    expect(base.cambios[0]).toMatchObject({
      veredictoMigue: null,
      motivoMigue: null,
      revisadoPorMigueEn: null,
      aprobadoPorMigue: false,
    });
    expect(pedirRevisionDeMigue).toHaveBeenCalledTimes(2);
    expect(pedirRevisionDeMigue).toHaveBeenLastCalledWith(id);
  });
});

describe("aprobar", () => {
  it("publica la portada y borra la vieja", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PORTADA",
      datos: { imagenPortada: "vendedores/nueva.webp" },
    });
    const resultado = await aprobarCambio(
      base.cambios[0]!.id as string,
      "admin",
    );

    expect(resultado.ok).toBe(true);
    expect(base.vendedores[0]!.imagenPortada).toBe("vendedores/nueva.webp");
    expect(base.cambios[0]).toMatchObject({
      estado: "APROBADO",
      revisadoPorId: "admin",
    });
    expect(borradas()).toEqual(["vendedores/portada-vieja.webp"]);
  });

  it("con otro nombre, cambia también la dirección del stand", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "IDENTIDAD",
      datos: { emprendimiento: "Dulces de Tafí", rubro: "GASTRONOMIA" },
    });
    const resultado = await aprobarCambio(
      base.cambios[0]!.id as string,
      "admin",
    );

    expect(base.vendedores[0]!.slug).toBe("dulces-de-tafi");
    expect(resultado).toEqual({
      ok: true,
      slugs: ["dulces-de-la-abuela", "dulces-de-tafi"],
    });
  });

  it("publica un producto nuevo", async () => {
    base.productos.push({
      id: "p1",
      vendedorId: "v1",
      publicado: false,
      imagenes: ["productos/a.webp"],
    });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PRODUCTO",
      productoId: "p1",
      datos: { nuevo: true },
    });
    await aprobarCambio(base.cambios[0]!.id as string, "admin");

    expect(base.productos[0]!.publicado).toBe(true);
    expect(borradas()).toEqual([]);
  });

  it("aplica la edición de un producto y borra recién ahí las fotos que sacó", async () => {
    base.productos.push({
      id: "p1",
      vendedorId: "v1",
      publicado: true,
      nombre: "Dulce",
      imagenes: ["productos/a.webp", "productos/b.webp"],
    });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PRODUCTO",
      productoId: "p1",
      datos: {
        nombre: "Dulce de cayote",
        descripcion: null,
        imagenes: ["productos/a.webp", "productos/c.webp"],
        precio: null,
        stock: null,
        destacado: false,
      },
    });
    expect(borradas()).toEqual([]);

    await aprobarCambio(base.cambios[0]!.id as string, "admin");
    expect(base.productos[0]).toMatchObject({
      nombre: "Dulce de cayote",
      imagenes: ["productos/a.webp", "productos/c.webp"],
    });
    expect(borradas()).toEqual(["productos/b.webp"]);
  });

  it("no aprueba dos veces", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "DESCRIPCION",
      datos: { descripcion: "Nueva." },
    });
    const id = base.cambios[0]!.id as string;
    await aprobarCambio(id, "admin");
    expect((await aprobarCambio(id, "admin")).ok).toBe(false);
  });

  it("si el producto ya no existe, no lo marca como aprobado", async () => {
    base.cambios.push({
      id: "x1",
      vendedorId: "v1",
      seccion: "PRODUCTO",
      productoId: "borrado",
      datos: { nuevo: true },
      estado: "PENDIENTE",
    });
    expect((await aprobarCambio("x1", "admin")).ok).toBe(false);
    expect(base.cambios[0]!.estado).toBe("PENDIENTE");
  });
});

describe("rechazar y descartar", () => {
  it("rechazar deja lo publicado, guarda el motivo y borra la foto propuesta", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PORTADA",
      datos: { imagenPortada: "vendedores/borrosa.webp" },
    });
    await rechazarCambio(
      base.cambios[0]!.id as string,
      "admin",
      "Está borrosa.",
    );

    expect(base.vendedores[0]!.imagenPortada).toBe(
      "vendedores/portada-vieja.webp",
    );
    expect(base.cambios[0]).toMatchObject({
      estado: "RECHAZADO",
      motivoRechazo: "Está borrosa.",
    });
    expect(borradas()).toEqual(["vendedores/borrosa.webp"]);
  });

  it("rechazar un producto nuevo no le borra las fotos: sigue ahí para corregirlo", async () => {
    base.productos.push({
      id: "p1",
      vendedorId: "v1",
      publicado: false,
      imagenes: ["productos/a.webp"],
    });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PRODUCTO",
      productoId: "p1",
      datos: { nuevo: true },
    });
    await rechazarCambio(
      base.cambios[0]!.id as string,
      "admin",
      "Falta la descripción.",
    );
    expect(borradas()).toEqual([]);
  });

  it("el feriante descarta su cambio y no le borra lo publicado", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PORTADA",
      datos: { imagenPortada: "vendedores/portada-vieja.webp" },
    });
    expect(await descartarCambio(base.cambios[0]!.id as string, "v1")).toBe(
      true,
    );
    expect(base.cambios).toHaveLength(0);
    // Era la misma que la publicada: no se borra.
    expect(borradas()).toEqual([]);
  });

  it("no deja descartar el cambio de otro feriante", async () => {
    await proponerCambio({
      vendedorId: "v1",
      seccion: "DESCRIPCION",
      datos: { descripcion: "Nueva." },
    });
    expect(await descartarCambio(base.cambios[0]!.id as string, "otro")).toBe(
      false,
    );
    expect(base.cambios).toHaveLength(1);
  });
});

describe("lo que ve el dueño", () => {
  const cambio = (fila: Partial<Fila>) =>
    ({
      id: "c",
      productoId: null,
      motivoRechazo: null,
      estado: "PENDIENTE",
      ...fila,
    }) as Parameters<typeof standDelDueno>[1][number];

  it("ve lo pendiente aplicado, y lo rechazado no", () => {
    const { vendedor, estados } = standDelDueno(
      VENDEDOR as Parameters<typeof standDelDueno>[0],
      [
        cambio({
          id: "a",
          seccion: "DESCRIPCION",
          datos: { descripcion: "Nueva." },
        }),
        cambio({
          id: "b",
          seccion: "LOGO",
          datos: { logo: "vendedores/logo.webp" },
          estado: "RECHAZADO",
          motivoRechazo: "No se ve.",
        }),
      ],
    );

    expect(vendedor.descripcion).toBe("Nueva.");
    expect(vendedor.logo).toBeNull();
    expect(estados.DESCRIPCION).toEqual({
      id: "a",
      estado: "PENDIENTE",
      motivo: null,
    });
    expect(estados.LOGO).toEqual({
      id: "b",
      estado: "RECHAZADO",
      motivo: "No se ve.",
    });
  });

  it("ve su versión del producto y sabe si es el alta", () => {
    const producto = {
      id: "p1",
      publicado: true,
      nombre: "Dulce",
      descripcion: null,
      imagenes: [],
      destacado: false,
      stock: null,
      precio: null,
    };
    const editado = productoDelDueno(producto, [
      cambio({
        seccion: "PRODUCTO",
        productoId: "p1",
        datos: {
          nombre: "Dulce de cayote",
          descripcion: null,
          imagenes: [],
          precio: null,
          stock: null,
          destacado: true,
        },
      }),
    ]);
    expect(editado.producto.nombre).toBe("Dulce de cayote");
    expect(editado.nuevo).toBe(false);

    const alta = productoDelDueno({ ...producto, publicado: false }, [
      cambio({ seccion: "PRODUCTO", productoId: "p1", datos: { nuevo: true } }),
    ]);
    expect(alta.nuevo).toBe(true);
    expect(alta.producto.nombre).toBe("Dulce");

    expect(productoDelDueno(producto, []).revision).toBeNull();
  });
});

describe("el tipo de cada cambio, para filtrar la bandeja", () => {
  it("separa el alta de un producto de los cambios a uno publicado", () => {
    expect(tipoDelCambio("PRODUCTO", { nuevo: true })).toBe("producto-nuevo");
    expect(
      tipoDelCambio("PRODUCTO", {
        nombre: "x",
        descripcion: null,
        imagenes: [],
        precio: null,
        stock: null,
        destacado: false,
      }),
    ).toBe("producto");
    expect(tipoDelCambio("LOGO", { logo: "a.webp" })).toBe("logo");
  });
});

describe("la cantidad de un producto", () => {
  it("aprobar un cambio no pisa la cantidad, que se aplica en el momento", async () => {
    base.productos.push({
      id: "p1",
      vendedorId: "v1",
      publicado: true,
      nombre: "Dulce",
      imagenes: [],
      stock: 7,
    });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "PRODUCTO",
      productoId: "p1",
      datos: {
        nombre: "Dulce de cayote",
        descripcion: null,
        imagenes: [],
        precio: null,
        stock: 2,
        destacado: false,
      },
    });
    await aprobarCambio(base.cambios[0]!.id as string, "admin");
    expect(base.productos[0]).toMatchObject({
      nombre: "Dulce de cayote",
      stock: 7,
    });
  });
});

describe("las propuestas de Modo Feria", () => {
  const PUBLICADA = {
    id: "s1",
    vendedorId: "v1",
    publicada: true,
    modalidad: "CAJA",
    titulo: "Caja dulce",
    descripcion: "Pan dulce y alfajores.",
    imagen: "sello-propio/vieja.webp",
    precio: 15000,
    precioUnidad: "por caja",
    minimo: null,
    capacidad: null,
    anticipacion: null,
  };
  const EDITADA = {
    modalidad: "CAJA" as const,
    titulo: "Caja dulce navideña",
    descripcion: "Pan dulce, alfajores y garrapiñada.",
    imagen: "sello-propio/nueva.webp",
    precio: 18000,
    precioUnidad: "por caja",
    minimo: "10 cajas",
    capacidad: null,
    anticipacion: "7 días",
  };

  it("el alta se publica al aprobarla, sin borrar su foto", async () => {
    base.propuestas.push({ ...PUBLICADA, publicada: false });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "SELLO_PROPIO",
      propuestaId: "s1",
      datos: { nueva: true },
    });
    const resultado = await aprobarCambio(
      base.cambios[0]!.id as string,
      "admin",
    );

    expect(resultado.ok).toBe(true);
    expect(base.propuestas[0]!.publicada).toBe(true);
    expect(borradas()).toEqual([]);
  });

  it("los cambios a una publicada esperan, y al aprobarlos se borra la foto que reemplazaron", async () => {
    base.propuestas.push({ ...PUBLICADA });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "SELLO_PROPIO",
      propuestaId: "s1",
      datos: EDITADA,
    });
    expect(base.propuestas[0]!.titulo).toBe("Caja dulce");

    await aprobarCambio(base.cambios[0]!.id as string, "admin");
    expect(base.propuestas[0]).toMatchObject({ ...EDITADA, publicada: true });
    expect(borradas()).toEqual(["sello-propio/vieja.webp"]);
  });

  it("rechazar los cambios borra la foto propuesta y deja la publicada", async () => {
    base.propuestas.push({ ...PUBLICADA });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "SELLO_PROPIO",
      propuestaId: "s1",
      datos: EDITADA,
    });
    await rechazarCambio(
      base.cambios[0]!.id as string,
      "admin",
      "La foto no es del producto.",
    );

    expect(base.propuestas[0]!.imagen).toBe("sello-propio/vieja.webp");
    expect(borradas()).toEqual(["sello-propio/nueva.webp"]);
  });

  it("el alta no se descarta: se elimina", async () => {
    base.propuestas.push({ ...PUBLICADA, publicada: false });
    await proponerCambio({
      vendedorId: "v1",
      seccion: "SELLO_PROPIO",
      propuestaId: "s1",
      datos: { nueva: true },
    });
    expect(await descartarCambio(base.cambios[0]!.id as string, "v1")).toBe(
      false,
    );
  });

  it("cada propuesta tiene su propio cambio pendiente", async () => {
    base.propuestas.push({ ...PUBLICADA }, { ...PUBLICADA, id: "s2" });
    for (const propuestaId of ["s1", "s2"]) {
      await proponerCambio({
        vendedorId: "v1",
        seccion: "SELLO_PROPIO",
        propuestaId,
        datos: EDITADA,
      });
    }
    expect(base.cambios).toHaveLength(2);
  });

  it("el dueño ve su versión, y el stand no la mezcla con la ficha", () => {
    const abierto = {
      id: "c",
      seccion: "SELLO_PROPIO" as const,
      productoId: null,
      propuestaId: "s1",
      datos: EDITADA,
      estado: "PENDIENTE" as const,
      motivoRechazo: null,
    };
    const vista = propuestaDelDueno(
      { ...PUBLICADA, modalidad: "CAJA" as const },
      [abierto],
    );
    expect(vista.propuesta.titulo).toBe("Caja dulce navideña");
    expect(vista.nueva).toBe(false);
    expect(vista.revision?.estado).toBe("PENDIENTE");

    const { vendedor, estados } = standDelDueno(
      VENDEDOR as Parameters<typeof standDelDueno>[0],
      [abierto],
    );
    expect(vendedor.descripcion).toBe("La de antes.");
    expect(estados).toEqual({});
  });

  it("en la bandeja, el alta y los cambios son dos tipos", () => {
    expect(tipoDelCambio("SELLO_PROPIO", { nueva: true })).toBe(
      "propuesta-nueva",
    );
    expect(tipoDelCambio("SELLO_PROPIO", EDITADA)).toBe("propuesta");
  });
});

describe("lo que aprueba Migue", () => {
  const VERSION = new Date("2026-12-02T18:00:00.000Z");

  function productoNuevo() {
    base.productos.push({
      id: "p1",
      vendedorId: "v1",
      nombre: "Alfajores",
      imagenes: ["productos/a.webp"],
      publicado: false,
    });
    base.cambios.push({
      id: "c-p1",
      vendedorId: "v1",
      seccion: "PRODUCTO",
      productoId: "p1",
      propuestaId: null,
      datos: { nuevo: true },
      estado: "PENDIENTE",
      actualizadoEn: VERSION,
    });
  }

  it("lo publica sin una persona, y queda marcado como suyo", async () => {
    productoNuevo();
    const resultado = await aprobarCambio("c-p1", null, {
      porMigue: true,
      version: VERSION,
    });
    expect(resultado.ok).toBe(true);
    expect(base.productos[0]!.publicado).toBe(true);
    expect(base.cambios[0]).toMatchObject({
      estado: "APROBADO",
      aprobadoPorMigue: true,
      revisadoPorId: null,
    });
  });

  it("si el feriante lo cambió mientras Migue lo miraba, no publica nada", async () => {
    base.cambios.push({
      id: "c-portada",
      vendedorId: "v1",
      seccion: "PORTADA",
      productoId: null,
      propuestaId: null,
      datos: { imagenPortada: "vendedores/nueva.webp" },
      estado: "PENDIENTE",
      actualizadoEn: new Date("2026-12-02T18:00:05.000Z"),
    });
    const resultado = await aprobarCambio("c-portada", null, {
      porMigue: true,
      version: VERSION,
    });
    expect(resultado.ok).toBe(false);
    expect(base.vendedores[0]!.imagenPortada).toBe(
      "vendedores/portada-vieja.webp",
    );
    expect(base.cambios[0]!.estado).toBe("PENDIENTE");
    expect(borradas()).toEqual([]);
  });

  it("una persona lo aprueba como siempre, sin la marca de Migue", async () => {
    productoNuevo();
    await aprobarCambio("c-p1", "admin");
    expect(base.cambios[0]).toMatchObject({
      estado: "APROBADO",
      aprobadoPorMigue: false,
      revisadoPorId: "admin",
    });
  });
});

describe("bajar lo que publicó Migue", () => {
  const PUBLICADO = new Date("2026-12-02T18:00:00.000Z");
  const AHORA = new Date("2026-12-03T12:00:00.000Z");

  function productoDeMigue() {
    base.productos.push({
      id: "p1",
      vendedorId: "v1",
      nombre: "Selfie",
      imagenes: ["productos/a.webp"],
      publicado: true,
    });
    base.cambios.push({
      id: "c1",
      vendedorId: "v1",
      seccion: "PRODUCTO",
      productoId: "p1",
      propuestaId: null,
      datos: {
        nombre: "Selfie",
        descripcion: null,
        imagenes: ["productos/a.webp"],
        stock: null,
        destacado: false,
      },
      estado: "APROBADO",
      aprobadoPorMigue: true,
      revisadoEn: PUBLICADO,
    });
  }

  it("el producto deja de verse y el feriante lo ve rechazado, para corregirlo", async () => {
    productoDeMigue();
    const resultado = await bajarCambio(
      "c1",
      "admin",
      "La foto no muestra un producto.",
      AHORA,
    );
    expect(resultado).toEqual({ ok: true, slugs: ["dulces-de-la-abuela"] });
    expect(base.productos[0]!.publicado).toBe(false);
    // Queda como un alta rechazada: lo corrige en su fila y lo vuelve a mandar.
    expect(base.cambios[0]).toMatchObject({
      estado: "RECHAZADO",
      motivoRechazo: "La foto no muestra un producto.",
      revisadoPorId: "admin",
      datos: { nuevo: true },
    });
    // Sus fotos quedan: son las del producto.
    expect(borradas()).toEqual([]);
  });

  it("y por un tiempo lo suyo lo aprueba una persona", async () => {
    productoDeMigue();
    await bajarCambio("c1", "admin", "La foto no muestra un producto.", AHORA);
    expect(base.vendedores[0]!.revisionPorPersonaHasta).toEqual(
      new Date(
        AHORA.getTime() + DIAS_CON_REVISION_POR_PERSONA * 24 * 60 * 60 * 1000,
      ),
    );
  });

  it("la portada se saca y se borra la foto", async () => {
    base.vendedores[0]!.imagenPortada = "vendedores/meme.webp";
    base.cambios.push({
      id: "c2",
      vendedorId: "v1",
      seccion: "PORTADA",
      productoId: null,
      propuestaId: null,
      datos: { imagenPortada: "vendedores/meme.webp" },
      estado: "APROBADO",
      aprobadoPorMigue: true,
      revisadoEn: PUBLICADO,
    });
    const resultado = await bajarCambio("c2", "admin", "Es un meme.", AHORA);
    expect(resultado.ok).toBe(true);
    expect(base.vendedores[0]!.imagenPortada).toBeNull();
    expect(borradas()).toEqual(["vendedores/meme.webp"]);
  });

  it("no baja lo que aprobó una persona", async () => {
    base.cambios.push({
      id: "h1",
      vendedorId: "v1",
      seccion: "DESCRIPCION",
      productoId: null,
      propuestaId: null,
      datos: { descripcion: "La de antes." },
      estado: "APROBADO",
      aprobadoPorMigue: false,
      revisadoEn: PUBLICADO,
    });
    expect((await bajarCambio("h1", "admin", "No va.", AHORA)).ok).toBe(false);
    expect(base.vendedores[0]!.descripcion).toBe("La de antes.");
  });

  it("ni lo que ya no se ve porque el feriante lo cambió después", async () => {
    // La portada de Migue era otra: hoy se ve la vieja.
    base.cambios.push({
      id: "c3",
      vendedorId: "v1",
      seccion: "PORTADA",
      productoId: null,
      propuestaId: null,
      datos: { imagenPortada: "vendedores/otra.webp" },
      estado: "APROBADO",
      aprobadoPorMigue: true,
      revisadoEn: PUBLICADO,
    });
    expect((await bajarCambio("c3", "admin", "No va.", AHORA)).ok).toBe(false);
    expect(base.vendedores[0]!.imagenPortada).toBe(
      "vendedores/portada-vieja.webp",
    );

    // Del producto se aprobó otra versión después de la de Migue.
    productoDeMigue();
    base.cambios.push({
      id: "c4",
      vendedorId: "v1",
      seccion: "PRODUCTO",
      productoId: "p1",
      propuestaId: null,
      datos: {
        nombre: "Alfajores",
        imagenes: [],
        stock: null,
        destacado: false,
      },
      estado: "APROBADO",
      aprobadoPorMigue: false,
      revisadoEn: new Date("2026-12-02T20:00:00.000Z"),
    });
    expect((await bajarCambio("c1", "admin", "No va.", AHORA)).ok).toBe(false);
    expect(base.productos[0]!.publicado).toBe(true);
    expect(base.vendedores[0]!.revisionPorPersonaHasta).toBeUndefined();
  });
});

describe("si lo que aprobó un cambio sigue a la vista", () => {
  const publicado = {
    imagenPortada: "vendedores/p.webp",
    logo: null,
    descripcion: "Hola.",
  };

  it("la portada, el logo y la descripción, si son los mismos", () => {
    const cambio = (seccion: "PORTADA" | "DESCRIPCION", datos: unknown) => ({
      seccion,
      datos,
      vendedor: publicado,
      producto: null,
      propuesta: null,
    });
    expect(
      sigueALaVista(
        cambio("PORTADA", { imagenPortada: "vendedores/p.webp" }),
        false,
      ),
    ).toBe(true);
    expect(
      sigueALaVista(
        cambio("PORTADA", { imagenPortada: "vendedores/q.webp" }),
        false,
      ),
    ).toBe(false);
    expect(
      sigueALaVista(cambio("DESCRIPCION", { descripcion: "Hola." }), false),
    ).toBe(true);
  });

  it("un producto, si está publicado y no se aprobó otra versión", () => {
    const cambio = (publicadoAhora: boolean) => ({
      seccion: "PRODUCTO" as const,
      datos: { nuevo: true },
      vendedor: publicado,
      producto: { publicado: publicadoAhora },
      propuesta: null,
    });
    expect(sigueALaVista(cambio(true), false)).toBe(true);
    expect(sigueALaVista(cambio(true), true)).toBe(false);
    expect(sigueALaVista(cambio(false), false)).toBe(false);
  });
});
