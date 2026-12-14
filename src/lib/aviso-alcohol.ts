/*
  Aviso de +18 cuando Migue habla de bebidas con alcohol (pedido del
  14/12/2026). El prompt se lo pide, pero el modelo puede olvidarlo: por eso
  también se agrega por código, siempre igual, si la pregunta o la respuesta
  tratan de alcohol y la respuesta no lo dijo ya.
*/

export const AVISO_ALCOHOL =
  "🔞 Bebidas con alcohol sólo para mayores de 18 años: está prohibida su venta y su consumo a menores de edad.";

// Raíces sin tilde: el texto se compara ya sin tildes y en minúsculas.
const PALABRAS_DE_ALCOHOL = [
  /\btragos?\b/,
  /\bcoctel(es|eria)?\b/,
  /\bcocktails?\b/,
  /\bcervez/,
  /\bbirras?\b/,
  /\bvinos?\b/,
  /\bvinoteca/,
  /\bfernet/,
  /\blicor/,
  /\bgin\b/,
  /\bvodka/,
  /\bwhisky/,
  /\bron\b/,
  /\bvermut/,
  /\bvermouth/,
  /\baperitivo/,
  /\bespumante/,
  /\bchampa(n|gne)/,
  /\bsidra/,
  /\bdaiquiri/,
  /\bmojito/,
  /\bgancia/,
  /\balcohol/,
  /\bbebidas? alcoholica/,
];

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function hablaDeAlcohol(texto: string): boolean {
  const limpio = normalizar(texto);
  return PALABRAS_DE_ALCOHOL.some((palabra) => palabra.test(limpio));
}

/** ¿La respuesta ya avisa que es para mayores de 18? */
function yaAvisa(respuesta: string): boolean {
  const limpio = normalizar(respuesta);
  return (
    respuesta.includes("🔞") ||
    /\b(mayores|menores) de (18|edad)\b/.test(limpio) ||
    /\+ ?18\b/.test(limpio)
  );
}

/**
 * La respuesta, con el aviso al final si hace falta. «sin alcohol» solo no
 * cuenta: «tragos sin alcohol» igual nombra tragos, y una barra que sirve los
 * dos merece el aviso.
 */
export function conAvisoDeAlcohol(pregunta: string, respuesta: string): string {
  if (!respuesta.trim()) return respuesta;
  if (!hablaDeAlcohol(`${pregunta}\n${respuesta}`)) return respuesta;
  if (yaAvisa(respuesta)) return respuesta;
  return `${respuesta.trimEnd()}\n\n${AVISO_ALCOHOL}`;
}
