import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  Los borradores de productos: qué fotos quedan al guardar, cuáles se borran
  del disco, y que los vencidos se borren con sus fotos sin tocar lo que ya
  se mandó a revisión.
*/

const prisma = vi.hoisted(() => ({
  producto: {
    findMany: vi.fn(),
    deleteMany: vi.fn(),
  },
}));
const almacenamiento = vi.hoisted(() => ({ eliminar: vi.fn(async () => {}) }));

vi.mock("@/lib/db", () => ({ prisma }));
vi.mock("@/lib/storage", () => ({ almacenamiento }));

import {
  borradorCompleto,
  cuandoSeBorra,
  fotosDelProducto,
  fotosQueSobran,
  MAXIMO_FOTOS,
  nombreDelArchivo,
  seBorraEl,
} from "@/lib/borradores";
import { podarBorradoresVencidos } from "@/lib/poda-de-borradores";

const mia = (nombre: string) => `productos/vendedores/v1/${nombre}.webp`;
const ajena = (nombre: string) => `productos/vendedores/v2/${nombre}.webp`;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("las fotos del producto al guardar", () => {
  it("quedan las que tenía y dejó, más las nuevas", () => {
    expect(
      fotosDelProducto({
        enElProducto: [mia("a"), mia("b")],
        conservadas: [mia("a")],
        nuevas: [mia("c")],
        vendedorId: "v1",
      }),
    ).toEqual([mia("a"), mia("c")]);
  });

  it("no acepta fotos de otro feriante ni conservar una que no tenía", () => {
    expect(
      fotosDelProducto({
        enElProducto: [mia("a")],
        conservadas: [mia("a"), mia("x")],
        nuevas: [ajena("b"), mia("c")],
        vendedorId: "v1",
      }),
    ).toEqual([mia("a"), mia("c")]);
  });

  it("sin repetir y hasta el máximo", () => {
    const nuevas = Array.from({ length: MAXIMO_FOTOS + 2 }, (_, i) =>
      mia(String.fromCharCode(98 + i)),
    );
    const guardadas = fotosDelProducto({
      enElProducto: [mia("a")],
      conservadas: [mia("a")],
      nuevas: [mia("a"), ...nuevas],
      vendedorId: "v1",
    });
    expect(MAXIMO_FOTOS).toBe(10);
    expect(guardadas).toEqual([mia("a"), ...nuevas.slice(0, MAXIMO_FOTOS - 1)]);
  });
});

describe("las fotos que sobran después de guardar", () => {
  it("las que tenía y ya no, y las descartadas; nunca una en uso", () => {
    expect(
      fotosQueSobran({
        antes: [mia("a"), mia("b")],
        descartadas: [mia("c"), mia("b"), ajena("z")],
        ahora: [mia("a"), mia("d")],
        vendedorId: "v1",
      }),
    ).toEqual([mia("b"), mia("c")]);
  });
});

describe("el nombre que sale del archivo de la foto", () => {
  it("lo limpia: sin extensión, sin guiones y con la primera en mayúscula", () => {
    expect(nombreDelArchivo("cafe-con-leche.jpg")).toBe("Cafe con leche");
    expect(nombreDelArchivo("Medialunas_de_manteca.JPEG")).toBe(
      "Medialunas de manteca",
    );
    expect(nombreDelArchivo("Empanadas  tucumanas (2).png")).toBe(
      "Empanadas tucumanas",
    );
    expect(nombreDelArchivo("tostado jamón y queso - copia.webp")).toBe(
      "Tostado jamón y queso",
    );
    expect(nombreDelArchivo("LOCRO.jpg")).toBe("Locro");
    expect(nombreDelArchivo("Café 500 ml.jpg")).toBe("Café 500 ml");
    // «Imagen» o «foto» con algo más pueden ser el producto.
    expect(nombreDelArchivo("Imagen de la Virgen tallada.jpg")).toBe(
      "Imagen de la Virgen tallada",
    );
    expect(nombreDelArchivo("foto-enmarcada.jpg")).toBe("Foto enmarcada");
  });

  it("los nombres que pone el teléfono o la aplicación quedan vacíos", () => {
    for (const archivo of [
      "IMG_20261130_102233.jpg",
      "IMG-20261130-WA0012.jpg",
      "WhatsApp Image 2026-11-30 at 10.22.33.jpeg",
      "PXL_20261130_134501123.jpg",
      "DSC0042.JPG",
      "Captura de pantalla 2026-11-30 102233.png",
      "Screenshot_20261130-102233.png",
      "image (3).png",
      "photo_2026-11-30_10-22-33.jpg",
      "1701345678901.jpg",
      "3f9a8c7e1b2d4c6a9e0f.jpg",
      "a.jpg",
      "imagen.png",
      "Sin título.png",
    ]) {
      expect(nombreDelArchivo(archivo), archivo).toBe("");
    }
  });

  it("no pasa del largo de un nombre", () => {
    expect(nombreDelArchivo(`${"torta ".repeat(40)}.jpg`).length).toBe(140);
  });
});

describe("cuándo se borra un borrador", () => {
  it("a los siete días del último cambio", () => {
    expect(seBorraEl(new Date("2026-11-26T13:00:00Z"))).toEqual(
      new Date("2026-12-03T13:00:00Z"),
    );
  });

  it("dicho con el día de Tucumán", () => {
    // 23:30 del 26 en Tucumán son las 02:30 del 27 en UTC: se borra el 3, no el 4.
    expect(cuandoSeBorra(new Date("2026-11-27T02:30:00Z"))).toBe(
      "el jueves 3 de diciembre",
    );
  });

  it("para mandarlo a revisión necesita nombre y al menos una foto", () => {
    expect(borradorCompleto("", 1)).toBe(false);
    expect(borradorCompleto("  a ", 1)).toBe(false);
    expect(borradorCompleto("Té", 1)).toBe(true);
    // Desde el 14/12/2026: sin foto no se manda.
    expect(borradorCompleto("Té", 0)).toBe(false);
  });
});

describe("la poda de los vencidos", () => {
  const ahora = new Date("2026-12-10T12:00:00Z");

  it("busca los borradores sin cambios hace más de 7 días", async () => {
    prisma.producto.findMany.mockResolvedValueOnce([]);
    expect(await podarBorradoresVencidos(ahora)).toBe(0);
    expect(prisma.producto.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          borrador: true,
          actualizadoEn: { lt: new Date("2026-12-03T12:00:00Z") },
        },
      }),
    );
    expect(prisma.producto.deleteMany).not.toHaveBeenCalled();
  });

  it("borra las filas y sus fotos, pero no las de uno que ya se mandó", async () => {
    prisma.producto.findMany
      .mockResolvedValueOnce([
        { id: "p1", imagenes: [mia("a")] },
        { id: "p2", imagenes: [mia("b")] },
      ])
      // p2 se mandó a revisión entre la consulta y el borrado: sigue existiendo.
      .mockResolvedValueOnce([{ id: "p2" }]);
    prisma.producto.deleteMany.mockResolvedValueOnce({ count: 1 });

    expect(await podarBorradoresVencidos(ahora)).toBe(1);
    expect(prisma.producto.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["p1", "p2"] }, borrador: true },
    });
    expect(almacenamiento.eliminar).toHaveBeenCalledTimes(1);
    expect(almacenamiento.eliminar).toHaveBeenCalledWith(mia("a"));
  });
});
