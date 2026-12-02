import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import {
  A4_APAISADA,
  ESTILOS_DE_CARTA,
  seccionesDeCarta,
  type PlatoDeCarta,
} from "@/lib/carta-impresa";
import {
  entraLaCarta,
  pdfDeLaCarta,
  type DatosDeLaCarta,
} from "@/lib/carta-pdf";

function carta(platos: PlatoDeCarta[]): DatosDeLaCarta {
  return {
    emprendimiento: "La Esquina de Prueba",
    secciones: seccionesDeCarta(platos),
    estilo: "CALIDO",
    paleta: ESTILOS_DE_CARTA.CALIDO.paleta,
    logo: null,
    ilustracion: null,
    whatsapp: "381 555-1234",
    instagram: "prueba",
    enlace: "https://feria.smt.gob.ar/stands/prueba",
    enlaceVisible: "feria.smt.gob.ar/stands/prueba",
  };
}

function platos(cuantos: number, secciones: number): PlatoDeCarta[] {
  return Array.from({ length: cuantos }, (_, i) => ({
    nombre: `Plato número ${i + 1}`,
    seccion: `Sección ${(i % secciones) + 1}`,
    descripcion: "Una descripción de una línea, como las de la carta.",
    precio: 1500 + i * 100,
  }));
}

describe("el PDF de la carta", { timeout: 30_000 }, () => {
  it("una carta chica sale en una hoja A4 apaisada, por los dos lados", async () => {
    const pdf = await pdfDeLaCarta(carta(platos(8, 3)));
    expect(pdf).not.toBeNull();
    const documento = await PDFDocument.load(pdf!);
    expect(documento.getPageCount()).toBe(2);
    for (const pagina of documento.getPages()) {
      expect(pagina.getWidth()).toBeCloseTo(A4_APAISADA.ancho);
      expect(pagina.getHeight()).toBeCloseTo(A4_APAISADA.alto);
    }
  });

  it("una carta sin secciones también", async () => {
    const sinSecciones = platos(5, 1).map((plato) => ({
      ...plato,
      seccion: null,
    }));
    expect(await entraLaCarta(carta(sinSecciones))).toBe(true);
  });

  it("si no entra en las dos caras de adentro, no hay PDF", async () => {
    const enorme = carta(platos(150, 12));
    expect(await entraLaCarta(enorme)).toBe(false);
    expect(await pdfDeLaCarta(enorme)).toBeNull();
  });

  it("sin platos, no hay carta", async () => {
    expect(await pdfDeLaCarta(carta([]))).toBeNull();
  });
});
