import { describe, expect, it } from "vitest";

import {
  LADO_AL_SUBIR,
  medidasAlAchicar,
  nombreAchicado,
} from "@/lib/achicar-foto";

/*
  Las fotos que se achican en el celular antes de subirlas: las medidas y el
  nombre con que quedan. El achicado en sí corre en el navegador.
*/

describe("las medidas de la foto achicada", () => {
  it("el lado más largo queda en 2048 y se mantiene la proporción", () => {
    expect(medidasAlAchicar(4000, 3000)).toEqual({ ancho: 2048, alto: 1536 });
    expect(medidasAlAchicar(3000, 4000)).toEqual({ ancho: 1536, alto: 2048 });
    expect(medidasAlAchicar(8192, 8192)).toEqual({
      ancho: LADO_AL_SUBIR,
      alto: LADO_AL_SUBIR,
    });
  });

  it("una foto más chica no se agranda", () => {
    expect(medidasAlAchicar(1600, 1200)).toEqual({ ancho: 1600, alto: 1200 });
  });
});

describe("el nombre de la foto achicada", () => {
  it("conserva el nombre: de ahí sale el del producto en borradores", () => {
    expect(nombreAchicado("cafe-con-leche.jpeg", "image/jpeg")).toBe(
      "cafe-con-leche.jpg",
    );
    expect(nombreAchicado("Logo nuevo.PNG", "image/webp")).toBe(
      "Logo nuevo.webp",
    );
    expect(nombreAchicado("IMG_20261202_113045.heic.jpg", "image/jpeg")).toBe(
      "IMG_20261202_113045.heic.jpg",
    );
  });

  it("sin nombre, «foto»", () => {
    expect(nombreAchicado(".jpg", "image/jpeg")).toBe("foto.jpg");
  });
});
