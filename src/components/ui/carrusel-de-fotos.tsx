import type { ComponenteIcono } from "@/components/ui/iconos";
import { ImagenPortada } from "@/components/ui/imagen";
import { PasadorDeFotos } from "@/components/ui/pasador-de-fotos";

/**
 * Las fotos de un producto, con flechas para pasar de una a otra.
 *
 * Hasta acá un producto podía tener cuatro fotos y **se veía sólo la primera**,
 * en el catálogo del feriante y en el stand público. Las otras tres estaban
 * subidas, ocupaban lugar en el bucket y no las miraba nadie: no había forma de
 * llegar a ellas desde ninguna pantalla.
 *
 * Con una sola foto no hay flechas ni puntitos, y sin ninguna va el mismo
 * relleno institucional de siempre. Las flechas aparecen recién cuando hay algo
 * adónde ir. En el stand público y en «Mi stand» tocar la foto abre la ficha
 * del producto (`FichaDeProducto`); sin `ficha`, la foto en grande
 * (`VisorDeFotos`).
 *
 * **Por qué está partido en dos archivos.** Esto es un Server Component y la
 * parte interactiva vive en `PasadorDeFotos`, que es de cliente. La primera
 * versión era un único archivo con `"use client"` y fallaba en tiempo de
 * ejecución —no en `tsc` ni en `eslint`— con «Functions cannot be passed
 * directly to Client Components»: `icono` es un componente de React, o sea una
 * función, y una función no se puede serializar para cruzar al cliente. Funciona
 * con `ImagenPortada` porque ése es un componente de servidor y la función nunca
 * cruza ninguna frontera.
 *
 * La salida no fue cambiar el ícono por una cadena, sino notar que el ícono sólo
 * existe para el caso «no hay ninguna foto», y ése es justamente el caso en el
 * que no hace falta nada interactivo. Así que la decisión se toma acá, del lado
 * del servidor, y al cliente sólo baja lo que tiene flechas.
 */
export function CarruselDeFotos({
  imagenes,
  alt,
  icono,
  sizes,
  ajuste = "contain",
  compacto = false,
  ficha,
  className,
}: {
  /** Rutas en Storage, tal como están guardadas. La primera es la portada. */
  imagenes: string[];
  /** Nombre del producto: es la base del texto alternativo de cada foto. */
  alt: string;
  /** Ícono del relleno, sólo para cuando todavía no hay ninguna foto. */
  icono?: ComponenteIcono;
  sizes?: string;
  ajuste?: "cover" | "contain";
  /** Miniatura sin flechas, para las filas de la carta (ver `PasadorDeFotos`). */
  compacto?: boolean;
  /** Tocar la foto abre la ficha de este producto, montada en la página. */
  ficha?: string;
  /** La caja, ej. `aspect-square w-full`. */
  className?: string;
}) {
  // Sin fotos no hay nada que abrir en grande ni que pasar: el relleno con el
  // ícono, del lado del servidor. Con una o más, el pasador, que además las
  // abre a pantalla completa (ver `VisorDeFotos`).
  if (imagenes.length === 0) {
    return (
      <ImagenPortada
        src={null}
        alt={alt}
        icono={icono}
        sizes={sizes}
        ajuste={ajuste}
        className={className}
      />
    );
  }

  return (
    <PasadorDeFotos
      imagenes={imagenes}
      alt={alt}
      sizes={sizes}
      ajuste={ajuste}
      compacto={compacto}
      ficha={ficha}
      className={className}
    />
  );
}
