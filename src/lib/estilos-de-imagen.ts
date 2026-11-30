import type { EstiloDeImagen } from "@prisma/client";

/*
  Los estilos de las imágenes con IA del emprendedor.

  El pedido fue que todos lleguen a un resultado de calidad parecida pero que
  cada emprendimiento tenga una impronta propia. Por eso un estilo no es otro
  prompt: es un bloque chico que se suma al de siempre y no toca sus reglas de
  calidad. Esas reglas salieron de probar con fotos reales (ver los comentarios
  de `ia-imagenes.ts` y `ia-publicidad.ts`) y siguen mandando.

  Pesa distinto según dónde:
  · en la publicidad cambia la luz, los colores y la ambientación de la escena;
  · en «Mejorar imagen con IA» es apenas el clima del fondo y de la luz. La
    fidelidad del producto no se negocia: es su foto en el catálogo.

  `CALIDO` es como se veían las imágenes antes de que se pudiera elegir, y no
  suma ningún bloque: con él los dos prompts quedan letra por letra como
  estaban, que es lo que se había medido.

  Sin nada de servidor: lo importa también el selector, en el navegador.
*/

export interface DatosDelEstilo {
  /** Cómo se llama en el selector. */
  nombre: string;
  /** Una línea que lo describe, debajo del nombre. */
  descripcion: string;
  /** Dos colores para la muestra del selector. */
  muestra: readonly [string, string];
  /** La luz y los colores de la escena publicitaria, en la regla 2. */
  climaDeLaEscena: string;
  /** Lo que se suma al prompt de la publicidad. Vacío en el de siempre. */
  publicidad: string;
  /** Lo que se suma al de «Mejorar imagen con IA»: sólo fondo y luz. */
  foto: string;
}

export const ESTILOS_DE_IMAGEN: Record<EstiloDeImagen, DatosDelEstilo> = {
  CALIDO: {
    nombre: "Cálido y artesanal",
    descripcion: "Luz cálida y colores vivos pero naturales. Es el de siempre.",
    muestra: ["#F6D7A7", "#C8643B"],
    climaDeLaEscena: "iluminación cálida de estudio, colores vivos pero naturales",
    publicidad: "",
    foto: "",
  },
  MINIMALISTA: {
    nombre: "Limpio y minimalista",
    descripcion: "Fondos claros, pocos elementos y mucho aire. Ordenado y moderno.",
    muestra: ["#F4F5F7", "#9AA5B1"],
    climaDeLaEscena:
      "luz suave, pareja y neutra, fondo claro y despejado, con una paleta de blancos y grises claros",
    publicidad:
      "Escena ordenada y moderna: superficies lisas y claras, mucho espacio libre alrededor de los productos, a lo sumo un elemento de ambientación muy simple y un solo color de acento suave. Nada de texturas recargadas ni decoración de más.",
    foto: "Fondo blanco o gris muy claro, liso, con a lo sumo un detalle de ambientación muy discreto. Luz suave y pareja, de temperatura neutra —ni cálida ni fría—, con sombras apenas marcadas.",
  },
  FESTIVO: {
    nombre: "Colorido y festivo",
    descripcion: "Colores alegres y clima de celebración. Para llamar la atención.",
    muestra: ["#FFB703", "#E8467C"],
    climaDeLaEscena:
      "iluminación brillante y alegre, colores vivos y festivos en el fondo y la ambientación",
    publicidad:
      "Clima de celebración: un fondo de color alegre, liso o con formas simples, y uno o dos detalles festivos acordes al rubro —confites, cintas, globos chicos, flores de papel—, sin letras ni números. Los colores del fondo no tapan ni cambian los de los productos.",
    foto: "Fondo liso en un tono pastel muy suave —durazno, celeste, verde agua o amarillo muy claros— que se sigue leyendo casi blanco, y luz luminosa y alegre. Si hay un detalle de ambientación, puede tener un toque de color suave. Nada saturado.",
  },
  RUSTICO: {
    nombre: "Natural y rústico",
    descripcion: "Madera, plantas y luz natural. Para lo hecho a mano y lo regional.",
    muestra: ["#D9C3A0", "#6B8E4E"],
    climaDeLaEscena:
      "luz natural de ventana, suave y lateral, con tonos tierra y verdes naturales",
    publicidad:
      "Superficies de madera, lino, fibras o piedra, y una o dos plantas, hojas o elementos de campo acordes al rubro, con luz natural como de mañana o de tarde. Que se sienta hecho a mano y de la región, sin caer en el desorden.",
    foto: "Superficie de madera clara o tela de lino y luz natural de ventana, suave y lateral. Si hay un detalle de ambientación, que sea natural —una hoja, una ramita, una tela de algodón—, chico y desenfocado.",
  },
  ELEGANTE: {
    nombre: "Elegante",
    descripcion: "Sobrio y cuidado, con fondos lisos. Para regalos y productos especiales.",
    muestra: ["#2F3A4A", "#C9A227"],
    climaDeLaEscena:
      "luz de estudio suave y dirigida, con sombras cuidadas y una paleta sobria",
    publicidad:
      "Composición sobria y ordenada sobre un fondo liso de tono profundo o neutro —gris piedra, verde oscuro, azul noche o beige—, superficies nobles como mármol, piedra o tela, y a lo sumo un detalle dorado discreto. Que se sienta un producto especial, para regalar.",
    foto: "Fondo liso gris claro o color piedra claro, y luz suave y dirigida que modele el volumen del producto, con un contraste apenas más marcado y sombras delicadas. Sobrio y cuidado, pero el fondo sigue siendo claro: nada oscuro.",
  },
};

/** El de antes de que se pudiera elegir; también el de la columna nueva. */
export const ESTILO_POR_DEFECTO: EstiloDeImagen = "CALIDO";

/** En el orden del selector: primero el de siempre. */
export const ORDEN_DE_LOS_ESTILOS = Object.keys(
  ESTILOS_DE_IMAGEN,
) as EstiloDeImagen[];

/** ¿Es uno de los estilos? Lo que llega del navegador es un texto cualquiera. */
export function esEstiloDeImagen(valor: unknown): valor is EstiloDeImagen {
  return typeof valor === "string" && Object.hasOwn(ESTILOS_DE_IMAGEN, valor);
}

/** El estilo pedido si es válido; si no, el de siempre. */
export function estiloONormal(valor: unknown): EstiloDeImagen {
  return esEstiloDeImagen(valor) ? valor : ESTILO_POR_DEFECTO;
}

/**
 * El bloque que se suma al prompt de la publicidad, o `""` con el de siempre.
 *
 * Cierra nombrando qué no puede tocar: en un prompt largo lo último que se lee
 * pesa, y el estilo no puede ganarle a la fidelidad de los productos ni a las
 * zonas libres para el texto. No dice «mandan las reglas de arriba» a secas:
 * la regla 2 pide «uno o dos elementos de ambientación» y el minimalista pide
 * a lo sumo uno, y ahí tiene que ganar el estilo.
 */
export function bloqueDeEstiloParaPublicidad(estilo: EstiloDeImagen): string {
  const datos = ESTILOS_DE_IMAGEN[estilo];
  if (!datos.publicidad) return "";
  return `ESTILO DEL EMPRENDIMIENTO («${datos.nombre.toLowerCase()}»): ${datos.publicidad}
El estilo cambia la luz, los colores y la ambientación de la escena, nada más. Si algo de esto choca con la regla 1 (los productos iguales a las fotos) o con las zonas libres para el texto, mandan esas reglas.`;
}

/**
 * El bloque que se suma al prompt de «Mejorar imagen con IA», o `""` con el de
 * siempre. Es más corto y más acotado que el de la publicidad: sólo el clima
 * del fondo y de la luz, y nombra las reglas de fidelidad para que quede claro
 * que el producto no se toca.
 */
export function bloqueDeEstiloParaFoto(estilo: EstiloDeImagen): string {
  const datos = ESTILOS_DE_IMAGEN[estilo];
  if (!datos.foto) return "";
  return `CLIMA DEL FONDO Y DE LA LUZ (lo eligió el emprendedor; es un matiz sutil, no un cambio de estilo):
${datos.foto}
Esto cambia sólo el fondo y la luz. El producto no se toca: forma, colores, temperatura del color, etiquetas y detalles quedan exactamente como en la foto, y las reglas 2, 3 y 4 mandan sobre esto.`;
}
