import { NextResponse } from "next/server";

import { ferianteDeLaSesion } from "@/lib/imagen-del-feriante";
import { qrEnPng } from "@/lib/qr-del-feriante";

export const runtime = "nodejs";

/**
 * El QR solo, en PNG grande (negro sobre blanco, con su margen), para
 * imprimirlo del tamaño que quiera o ponerlo en sus propios diseños.
 */
export async function GET(): Promise<Response> {
  const feriante = await ferianteDeLaSesion();
  if (!feriante) return new NextResponse(null, { status: 404 });

  const png = await qrEnPng(feriante.id);
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="qr-${feriante.slug}.png"`,
      "Cache-Control": "private, no-store",
    },
  });
}
