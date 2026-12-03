"use client";

import type { ChangeEvent } from "react";

import { estilosBoton, type VarianteBoton } from "@/components/ui/boton";
import { IconoCamara, IconoImagen } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";

/** Los formatos que acepta el servidor (ver `storage.ts`). */
const FORMATOS = "image/jpeg,image/png,image/webp,image/avif";

/**
 * Los botones para sumar fotos de producto: «Sacar foto», que abre la cámara
 * directo, y «Elegir de la galería» (pedido del 3/12/2026, desde el grupo de
 * feriantes: muchos sacan la foto en el puesto, con el producto a mano).
 *
 * La cámara se ofrece sólo con el dedo: en la compu `capture` no hace nada y
 * el botón abriría lo mismo que el otro. Ahí queda uno solo, «Elegir foto».
 * Cuál se muestra lo decide el CSS (`pointer-coarse:`) y no JavaScript: así
 * el celular ve sus dos botones desde que carga la página, sin que antes
 * aparezca un instante el de la compu y la página salte.
 *
 * `capture="environment"` pide la cámara de atrás, la que se usa para sacarle
 * a un producto. Los formatos son los mismos en todos: con la lista
 * explícita, el iPhone entrega JPEG en vez de HEIC, que el servidor no lee.
 * La foto de la cámara llega grande (3 a 15 MB) y con un nombre que no dice
 * nada («image.jpg», «IMG_2026…»): de las dos cosas ya se encargan
 * `achicarFoto` y `nombreDelArchivo`, igual que con las de la galería.
 *
 * Cada botón es un `<label>` con su `<input type="file">` escondido adentro,
 * así el toque abre el selector sin JavaScript de por medio, que es lo único
 * que Safari acepta. El valor del input se vacía después de cada elección:
 * si no, elegir la misma foto dos veces seguidas no avisaba nada.
 */
export function ElegirFoto({
  onElegir,
  varias = false,
  disabled = false,
  form,
  variante = "primario",
  className,
}: {
  /** Las fotos elegidas, o la que se sacó. Nunca se llama con la lista vacía. */
  onElegir: (archivos: File[]) => void;
  /** Si se pueden elegir varias de la galería. La cámara saca de a una. */
  varias?: boolean;
  disabled?: boolean;
  /**
   * El `form` de los inputs: dentro de otro formulario, uno que no exista,
   * para que el archivo no viaje con él (ver `SelectorDeFoto`).
   */
  form?: string;
  /**
   * Cómo se ve el botón principal: «Sacar foto» con el dedo, «Elegir foto» en
   * la compu. «Elegir de la galería», al lado de la cámara, va siempre de
   * contorno.
   */
  variante?: VarianteBoton;
  className?: string;
}) {
  function alCambiar(evento: ChangeEvent<HTMLInputElement>): void {
    const archivos = Array.from(evento.target.files ?? []);
    evento.target.value = "";
    if (archivos.length > 0) onElegir(archivos);
  }

  // El input está escondido: el foco del teclado y el «deshabilitado» se
  // dibujan en el botón que lo envuelve.
  const boton = (v: VarianteBoton, cuando: string) =>
    cn(
      estilosBoton(v, "md"),
      "cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-municipal-600",
      disabled && "pointer-events-none opacity-60",
      cuando,
    );

  const entrada = (camara: boolean) => (
    <input
      type="file"
      accept={FORMATOS}
      capture={camara ? "environment" : undefined}
      multiple={!camara && varias}
      form={form}
      disabled={disabled}
      onChange={alCambiar}
      className="sr-only"
    />
  );

  // Con el dedo van uno abajo del otro y del mismo ancho: lado a lado no
  // entran en un celular dentro de un recuadro, y cortados en dos renglones
  // quedaban de anchos distintos. Los que no corresponden quedan con
  // `display: none`, que los saca también del teclado y del lector de
  // pantalla.
  return (
    <div
      className={cn(
        "flex flex-wrap gap-2 pointer-coarse:grid pointer-coarse:max-w-sm",
        className,
      )}
    >
      <label className={boton(variante, "hidden pointer-coarse:flex")}>
        <IconoCamara className="size-4" />
        Sacar foto
        {entrada(true)}
      </label>
      <label className={boton("contorno", "hidden pointer-coarse:flex")}>
        <IconoImagen className="size-4" />
        Elegir de la galería
        {entrada(false)}
      </label>
      <label className={boton(variante, "pointer-coarse:hidden")}>
        <IconoImagen className="size-4" />
        {varias ? "Elegir fotos" : "Elegir foto"}
        {entrada(false)}
      </label>
    </div>
  );
}
