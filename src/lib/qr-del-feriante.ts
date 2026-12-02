import type { Rubro } from "@prisma/client";
import QRCode from "qrcode";

import {
  disenoDeLaCarta,
  logoParaLaCarta,
  type FerianteDeLaCarta,
} from "@/lib/carta-del-feriante";
import { pdfDelCartel } from "@/lib/cartel-qr";
import { esCarta } from "@/lib/catalogo";
import { prisma } from "@/lib/db";
import {
  enlaceParaImagen,
  whatsappParaImagen,
} from "@/lib/imagen-del-feriante";
import {
  DIAS_DE_ESCANEOS,
  enlaceDelQr,
  OPCIONES_DEL_QR,
  type OrigenDelQr,
} from "@/lib/qr";

/*
  El QR del feriante, del lado del servidor: dibujarlo, armar el cartel y
  contar quién entra con él. Las reglas están en `src/lib/qr.ts`.
*/

/** Los píxeles de la imagen para descargar: unos 13 cm a 300 ppp. */
export const LADO_DE_LA_IMAGEN = 1600;

/** El QR en PNG, negro sobre blanco. `lado` en píxeles. */
export function qrEnPng(
  vendedorId: string,
  {
    lado = LADO_DE_LA_IMAGEN,
    origen = "qr",
    color = "#000000",
  }: { lado?: number; origen?: OrigenDelQr; color?: string } = {},
): Promise<Buffer> {
  return QRCode.toBuffer(enlaceDelQr(vendedorId, origen), {
    ...OPCIONES_DEL_QR,
    type: "png",
    width: lado,
    color: { dark: color, light: "#FFFFFF" },
  });
}

/**
 * El cartel para el puesto, en PDF, con el estilo y los colores de su carta
 * impresa o, si no tiene, de su logo.
 */
export async function cartelDelFeriante(
  feriante: FerianteDeLaCarta & { rubro: Rubro },
): Promise<Buffer> {
  const logo = await logoParaLaCarta(feriante.logo);
  const diseno = await disenoDeLaCarta(feriante, logo);
  return pdfDelCartel({
    emprendimiento: feriante.emprendimiento,
    invitacion: esCarta(feriante.rubro)
      ? "Escaneá y mirá toda mi carta"
      : "Escaneá y mirá todos mis productos",
    estilo: diseno.estilo,
    paleta: diseno.paleta,
    logo,
    qr: await qrEnPng(feriante.id, { lado: 1200, color: diseno.paleta.texto }),
    enlaceVisible: enlaceParaImagen(feriante.slug),
    whatsapp: feriante.whatsapp ? whatsappParaImagen(feriante.whatsapp) : null,
    instagram: feriante.instagram || null,
  });
}

/** Anota que alguien entró con el QR. Nunca lanza: la redirección va igual. */
export async function anotarEscaneo(
  vendedorId: string,
  origen: OrigenDelQr,
): Promise<void> {
  await prisma.escaneoDeQr
    .create({ data: { vendedorId, origen } })
    .catch((error) => console.error("[qr] no se pudo anotar", error));
}

/** Cuántos entraron con su QR en los últimos días, y cuántos desde la carta. */
export async function escaneosDelFeriante(
  vendedorId: string,
  ahora = new Date(),
): Promise<{ total: number; carta: number }> {
  const desde = new Date(ahora.getTime() - DIAS_DE_ESCANEOS * 24 * 3600 * 1000);
  const porOrigen = await prisma.escaneoDeQr.groupBy({
    by: ["origen"],
    where: { vendedorId, creadoEn: { gt: desde } },
    _count: { _all: true },
  });
  const total = porOrigen.reduce((suma, fila) => suma + fila._count._all, 0);
  const carta =
    porOrigen.find((fila) => fila.origen === "carta")?._count._all ?? 0;
  return { total, carta };
}
