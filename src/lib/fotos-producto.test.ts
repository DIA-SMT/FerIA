import { describe, expect, it } from "vitest";

/*
  Las rutas de fotos que vuelven del navegador: que una ruta «de la carpeta
  propia» no pueda salirse de ella con `..`. El almacenamiento en disco los
  resuelve, y sin este control un emprendedor podía hacer leer o borrar la
  foto de otro.
*/

import { rutaEsDelVendedor } from "@/lib/fotos-producto";

describe("¿la ruta es de su carpeta?", () => {
  it("las suyas, sí", () => {
    expect(rutaEsDelVendedor("productos/vendedores/v1/a.webp", "v1")).toBe(true);
    expect(
      rutaEsDelVendedor("productos/vendedores/v1/publicidad/b.webp", "v1"),
    ).toBe(true);
    expect(
      rutaEsDelVendedor("productos/vendedores/v1/logo-propuestas/c.webp", "v1"),
    ).toBe(true);
  });

  it("las de otro, no", () => {
    expect(rutaEsDelVendedor("productos/vendedores/v2/a.webp", "v1")).toBe(false);
    expect(rutaEsDelVendedor("productos/vendedores/v12/a.webp", "v1")).toBe(false);
    expect(rutaEsDelVendedor("vendedores/v1/a.webp", "v1")).toBe(false);
    expect(rutaEsDelVendedor("comprobantes/vendedores/v1/a.pdf", "v1")).toBe(false);
  });

  it("no se sale de la carpeta con .. ni con barras invertidas", () => {
    for (const ruta of [
      "productos/vendedores/v1/../v2/a.webp",
      "productos/vendedores/v1/publicidad/../../v2/publicidad/a.webp",
      "productos/vendedores/v1/./a.webp",
      "productos/vendedores/v1/..",
      "productos/vendedores/v1/..\\v2\\a.webp",
      "productos/vendedores/v1//a.webp",
      "productos/vendedores/v1/",
    ]) {
      expect(rutaEsDelVendedor(ruta, "v1")).toBe(false);
    }
  });

  it("sin emprendedor o sin texto, no", () => {
    expect(rutaEsDelVendedor("productos/vendedores//a.webp", "")).toBe(false);
    expect(rutaEsDelVendedor(undefined as unknown as string, "v1")).toBe(false);
  });
});
