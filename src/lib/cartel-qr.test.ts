import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { ESTILOS_DE_CARTA } from "@/lib/carta-impresa";
import { pdfDelCartel, type DatosDelCartel } from "@/lib/cartel-qr";
import { OPCIONES_DEL_QR } from "@/lib/qr";

async function cartel(extra: Partial<DatosDelCartel> = {}) {
  return pdfDelCartel({
    emprendimiento: "Dulces de Prueba",
    invitacion: "Escaneá y mirá todos mis productos",
    estilo: "CALIDO",
    paleta: ESTILOS_DE_CARTA.CALIDO.paleta,
    logo: null,
    qr: await QRCode.toBuffer("https://feria.smt.gob.ar/qr/prueba", {
      ...OPCIONES_DEL_QR,
      type: "png",
      width: 600,
    }),
    enlaceVisible: "feria.smt.gob.ar/stands/dulces-de-prueba",
    whatsapp: "381 555-1234",
    instagram: "prueba",
    ...extra,
  });
}

describe("el cartel del QR", { timeout: 30_000 }, () => {
  it("sale en una sola hoja A4 parada", async () => {
    const documento = await PDFDocument.load(await cartel());
    expect(documento.getPageCount()).toBe(1);
    const [pagina] = documento.getPages();
    expect(pagina!.getWidth()).toBeCloseTo(595.28, 0);
    expect(pagina!.getHeight()).toBeCloseTo(841.89, 0);
  });

  it("con un nombre largo y sin redes, también entra en una hoja", async () => {
    const documento = await PDFDocument.load(
      await cartel({
        emprendimiento: "Las Delicias Caseras de la Abuela Rosa y sus Nietos",
        estilo: "FESTIVO",
        paleta: ESTILOS_DE_CARTA.FESTIVO.paleta,
        whatsapp: null,
        instagram: null,
      }),
    );
    expect(documento.getPageCount()).toBe(1);
  });

  it("con logo, nombre largo y las dos redes, no se pasa a otra hoja", async () => {
    for (const estilo of Object.keys(ESTILOS_DE_CARTA) as Array<
      keyof typeof ESTILOS_DE_CARTA
    >) {
      const documento = await PDFDocument.load(
        await cartel({
          emprendimiento: "Las Delicias Caseras de la Abuela Rosa y sus Nietos",
          estilo,
          paleta: ESTILOS_DE_CARTA[estilo].paleta,
          logo: await sharp({
            create: {
              width: 200,
              height: 200,
              channels: 3,
              background: "#c33",
            },
          })
            .png()
            .toBuffer(),
          instagram: "un_usuario_de_instagram_largo",
        }),
      );
      expect(documento.getPageCount(), estilo).toBe(1);
    }
  });
});
