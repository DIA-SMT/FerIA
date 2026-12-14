import { describe, expect, it } from "vitest";

import { partirRuta } from "@/lib/media";

/*
  `/archivos/[...ruta]` decide con el primer tramo si el bucket es público.
  Con `..` en el medio se podía pedir un bucket público y leer de otro
  (revisión del 14/12/2026).
*/
describe("partirRuta", () => {
  it("separa el bucket del objeto", () => {
    expect(partirRuta("productos/vendedores/abc/foto.webp")).toEqual({
      bucket: "productos",
      objeto: "vendedores/abc/foto.webp",
    });
  });

  it("no deja salir del bucket", () => {
    expect(partirRuta("productos/../comprobantes/x.pdf")).toBeNull();
    expect(
      partirRuta("productos/vendedores/../../comprobantes/x.pdf"),
    ).toBeNull();
    expect(partirRuta("productos/./foto.webp")).toBeNull();
    expect(partirRuta("productos//foto.webp")).toBeNull();
    expect(partirRuta("productos/..\\comprobantes\\x.pdf")).toBeNull();
  });

  it("sigue rechazando lo que no tiene objeto", () => {
    expect(partirRuta("productos")).toBeNull();
    expect(partirRuta("productos/")).toBeNull();
    expect(partirRuta("/foto.webp")).toBeNull();
  });
});
