import { hoyEnZona } from "@/lib/format";

/**
 * «Descubrí»: todos los productos del sitio en un solo scroll vertical, uno
 * por pantalla, como los reels (pedido del 16/12/2026).
 *
 * Lo que decide este archivo es el orden. Va mezclado, con dos cuidados:
 *
 * · **Ningún stand se adueña del feed.** Con un orden al azar común, el stand
 *   que tiene cuarenta productos sale cada dos por tres y el que tiene tres
 *   casi no aparece. Acá cada stand se reparte parejo a lo largo de todo el
 *   recorrido: sus productos caen en tramos de igual largo (el primero en el
 *   primer tramo, el segundo en el segundo…), con un corrimiento al azar dentro
 *   de cada tramo. Así el que tiene muchos aparece seguido pero no todo junto,
 *   y el que tiene pocos aparece temprano igual que los demás.
 * · **Dos seguidos del mismo stand, sólo si no queda otra.** Después de
 *   repartir, una pasada separa los vecinos iguales.
 *
 * El azar sale de una semilla —el día— y no de `Math.random`: el orden es el
 * mismo durante todo el día, así que volver atrás o recargar no cambia lo que
 * se estaba mirando, y al día siguiente arranca distinto.
 */

/** Un número de 32 bits a partir de un texto (FNV-1a). */
function hashDeTexto(texto: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Generador con semilla (mulberry32): da números en [0, 1). */
function generador(semilla: string): () => number {
  let estado = hashDeTexto(semilla);
  return () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function intercambiar<T>(lista: T[], a: number, b: number): void {
  const guardado = lista[a]!;
  lista[a] = lista[b]!;
  lista[b] = guardado;
}

function barajar<T>(lista: T[], azar: () => number): T[] {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    intercambiar(lista, i, j);
  }
  return lista;
}

/**
 * Los productos mezclados como se explica arriba. No cambia la lista que
 * recibe; devuelve una nueva con los mismos elementos.
 */
export function mezclarPorStand<T>(
  items: readonly T[],
  {
    standDe,
    idDe,
  }: { standDe: (item: T) => string; idDe: (item: T) => string },
  semilla: string,
): T[] {
  const azar = generador(semilla);

  const porStand = new Map<string, T[]>();
  for (const item of items) {
    const stand = standDe(item);
    const grupo = porStand.get(stand);
    if (grupo) grupo.push(item);
    else porStand.set(stand, [item]);
  }

  // El resultado no depende del orden en que llegaron de la base: stands y
  // productos se ordenan por su clave antes de usar el azar, así la misma
  // semilla da siempre lo mismo.
  const porId = (a: T, b: T) =>
    idDe(a) < idDe(b) ? -1 : idDe(a) > idDe(b) ? 1 : 0;
  const conLugar: { item: T; lugar: number }[] = [];
  for (const stand of [...porStand.keys()].sort()) {
    const grupo = barajar([...porStand.get(stand)!].sort(porId), azar);
    grupo.forEach((item, indice) => {
      conLugar.push({ item, lugar: (indice + azar()) / grupo.length });
    });
  }
  const mezclados = conLugar
    .sort((a, b) => a.lugar - b.lugar)
    .map(({ item }) => item);

  // Separar los vecinos del mismo stand: si uno repite al anterior, se trae
  // el primero de más adelante que no lo repita.
  for (let i = 1; i < mezclados.length; i++) {
    const anterior = standDe(mezclados[i - 1]!);
    if (standDe(mezclados[i]!) !== anterior) continue;
    const otro = mezclados.findIndex(
      (item, j) => j > i && standDe(item) !== anterior,
    );
    if (otro === -1) break;
    intercambiar(mezclados, i, otro);
  }

  return mezclados;
}

/**
 * Una lista mezclada con una semilla: con la misma semilla, el mismo orden,
 * aunque lleguen en otro orden (se ordenan por `idDe` antes de mezclar).
 *
 * La usa el catálogo de emprendedores (pedido del 23/12/2026): en orden
 * alfabético, la primera pantalla mostraba siempre a los mismos. Con el día
 * como semilla el orden cambia cada día y se mantiene mientras se pasa de
 * página, así nadie aparece dos veces ni se queda afuera.
 */
export function barajarConSemilla<T>(
  items: readonly T[],
  idDe: (item: T) => string,
  semilla: string,
): T[] {
  const ordenados = [...items].sort((a, b) =>
    idDe(a) < idDe(b) ? -1 : idDe(a) > idDe(b) ? 1 : 0,
  );
  return barajar(ordenados, generador(semilla));
}

/**
 * El día en Tucumán, `AAAA-MM-DD`: es la semilla del orden. En «Descubrí» viaja
 * del servidor al navegador y vuelve en cada pedido, así que si el vecino
 * cruza la medianoche mirando, sigue con el orden con el que empezó. El
 * catálogo de emprendedores la usa también.
 */
export function semillaDeHoy(): string {
  return hoyEnZona().toISOString().slice(0, 10);
}
