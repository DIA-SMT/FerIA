import { NextResponse, type NextRequest } from "next/server";

import { ferianteDeLaSesion } from "@/lib/imagen-del-feriante";
import { cartelDelFeriante } from "@/lib/qr-del-feriante";

/** react-pdf necesita Node: no corre en el borde. */
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * El cartel del QR del feriante de la sesión, en PDF: una hoja A4 para pegar
 * en el puesto. Con `?descargar=1`, para bajarlo en vez de verlo.
 */
export async function GET(peticion: NextRequest): Promise<Response> {
  const feriante = await ferianteDeLaSesion();
  if (!feriante) return new NextResponse(null, { status: 404 });

  const pdf = await cartelDelFeriante(feriante);
  const modo =
    peticion.nextUrl.searchParams.get("descargar") === "1"
      ? "attachment"
      : "inline";
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${modo}; filename="cartel-qr-${feriante.slug}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
