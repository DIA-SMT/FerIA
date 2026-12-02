/*
  El QR del feriante: lleva a su stand en el sitio. Lo usan el cartel para el
  puesto, la imagen para imprimir o subir a las redes y la contratapa de la
  carta impresa.

  No apunta a `/stands/<slug>` sino a `/qr/<id>`, que redirige al stand. El
  slug cambia si cambia el nombre del emprendimiento, y un QR impreso no se
  puede cambiar: con el id, el cartel que ya está pegado en el puesto sigue
  andando. De paso, la redirección cuenta cuánta gente entra así (ver
  `src/app/qr/[id]/route.ts`).

  Sin nada de servidor: lo importan también las pruebas.
*/

/** De dónde viene quien escanea: el cartel o la imagen, o la carta impresa. */
export type OrigenDelQr = "qr" | "carta";

/** Los días que se muestran en «cuánta gente entró con tu QR». */
export const DIAS_DE_ESCANEOS = 30;

/** El sitio, sin barra al final. */
export function sitioPublico(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://feria.smt.gob.ar"
  ).replace(/\/+$/, "");
}

/** Lo que lleva el QR. */
export function enlaceDelQr(
  vendedorId: string,
  origen: OrigenDelQr = "qr",
): string {
  return `${sitioPublico()}/qr/${encodeURIComponent(vendedorId)}${
    origen === "carta" ? "?de=carta" : ""
  }`;
}

/** El origen que llega en la dirección; cualquier otra cosa es el cartel. */
export function origenDelQr(valor: string | null | undefined): OrigenDelQr {
  return valor === "carta" ? "carta" : "qr";
}

/**
 * Las opciones del QR. Corrección de errores «Q» (aguanta un cuarto del
 * dibujo tapado o manchado): un cartel pegado en un puesto al aire libre se
 * moja, se raya y le da el sol. El margen de cuatro módulos es el que pide la
 * norma para que la cámara lo encuentre.
 */
export const OPCIONES_DEL_QR = {
  errorCorrectionLevel: "Q",
  margin: 4,
} as const;

/** El texto de «cuánta gente entró con tu QR». */
export function textoDeEscaneos(
  escaneos: { total: number; carta: number },
  conCarta: boolean,
): string {
  if (escaneos.total === 0) {
    return "Todavía nadie entró a tu stand con tu QR. Cuando lo pongas en tu puesto, acá vas a ver cuántos lo usan.";
  }
  const personas =
    escaneos.total === 1
      ? "entró 1 persona"
      : `entraron ${escaneos.total} personas`;
  const desdeLaCarta =
    conCarta && escaneos.carta > 0
      ? ` (${escaneos.carta === escaneos.total ? "todas" : escaneos.carta} desde tu carta impresa)`
      : "";
  return `En los últimos ${DIAS_DE_ESCANEOS} días ${personas} a tu stand con tu QR${desdeLaCarta}.`;
}
