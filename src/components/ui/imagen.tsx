import Image from "next/image";
import type { ComponentType, SVGProps } from "react";

import { cn } from "@/lib/cn";
import type { Degrade } from "@/components/ui/degrades-por-rubro";
import { FotoQueAparece } from "@/components/ui/foto-que-aparece";
import { IconoImagen } from "@/components/ui/iconos";
import { urlPublica } from "@/lib/media";

interface PropsImagenPortada {
  /** Ruta en Supabase Storage, ej. `ferias/abc.webp`. */
  src?: string | null;
  alt: string;
  /** Ícono del placeholder cuando todavía no se cargó una imagen. */
  icono?: ComponentType<SVGProps<SVGSVGElement>>;
  /**
   * Colores del placeholder. Sin esto va el degradé institucional; las
   * portadas de stand pasan el de su rubro (`DEGRADES_RUBRO`).
   */
  degrade?: Degrade;
  /** `sizes` de next/image; ajustalo a la grilla donde se usa. */
  sizes?: string;
  prioridad?: boolean;
  /**
   * `cover` recorta para llenar la caja; `contain` muestra la imagen entera.
   *
   * Para fotos de producto va `contain`. La insignia municipal se compone en una
   * esquina, entre el 3,5 % y el 13,5 % del borde, así que cualquier recorte se
   * la lleva: en una caja 4/3 se pierde 12,5 % arriba y abajo y del logo queda
   * una astilla. Las portadas de feria sí van recortadas: son escenas, y las
   * carga la Dirección.
   *
   * `ancho` es la de las portadas de stand: cada feriante sube lo que tiene
   * —un banner de 3 a 1 con letras, una foto vertical— y con `cover` el
   * celular le cortaba las letras de los costados (pedido del 2/12/2026). Va
   * siempre a todo el ancho y con su propio alto, centrada: una imagen más
   * apaisada que la caja se ve entera, con una copia desenfocada de sí misma
   * arriba y abajo; una más alta se recorta arriba y abajo, igual que con
   * `cover`. Así ninguna queda como una tira angosta en el medio.
   */
  ajuste?: "cover" | "contain" | "ancho";
  className?: string;
}

/**
 * Imagen de portada con relleno cuando no hay archivo cargado.
 *
 * Recibe la ruta tal como está guardada en la base y resuelve la URL pública
 * de Supabase Storage internamente, así ningún llamador tiene que saber cómo
 * se arman esas URL.
 *
 * El placeholder usa el degradé institucional en lugar de un gris plano, para
 * que las grillas del market no se vean rotas mientras los feriantes todavía
 * no subieron sus fotos.
 */
export function ImagenPortada({
  src,
  alt,
  icono: Icono = IconoImagen,
  degrade,
  sizes = "(max-width: 768px) 100vw, 33vw",
  prioridad = false,
  ajuste = "cover",
  className,
}: PropsImagenPortada) {
  const url = urlPublica(src);
  const contiene = ajuste === "contain";

  if (!url) {
    return (
      <div
        className={cn(
          "relative flex items-center justify-center overflow-hidden",
          // Por `style` y no por clase: son colores que vienen de un dato, y
          // Tailwind no genera clases armadas en tiempo de ejecución.
          !degrade && "degrade-institucional",
          className,
        )}
        style={
          degrade
            ? {
                backgroundImage: `linear-gradient(135deg, ${degrade[0]} 0%, ${degrade[1]} 45%, ${degrade[2]} 100%)`,
              }
            : undefined
        }
        role="img"
        aria-label={alt}
      >
        <div className="trama-puntos absolute inset-0" aria-hidden="true" />
        <Icono className="relative size-10 text-white/70" />
      </div>
    );
  }

  if (ajuste === "ancho") {
    return (
      <div className={cn("relative overflow-hidden bg-slate-100", className)}>
        {/* La copia de fondo se pide chica: desenfocada no se nota, y así no
            se baja dos veces la imagen grande. */}
        <Image
          src={url}
          alt=""
          aria-hidden="true"
          fill
          sizes="64px"
          className="scale-110 object-cover opacity-70 blur-xl"
        />
        {/* Sin `fill`, que la estira a la caja y no deja cambiarle el alto.
            Las medidas son sólo la proporción mientras carga: con `h-auto`,
            apenas llega manda la de la imagen. */}
        <FotoQueAparece
          src={url}
          alt={alt}
          width={1600}
          height={900}
          sizes={sizes}
          priority={prioridad}
          className="absolute top-1/2 left-0 h-auto w-full -translate-y-1/2"
        />
      </div>
    );
  }

  return (
    // El fondo se decide acá y no por `className`: `cn` no resuelve conflictos
    // entre utilidades, así que un `bg-*` que llegue por props no gana seguro.
    // Con `contain` va blanco, que es el fondo que compone el procesador de
    // fotos: si la imagen no fuera cuadrada, la banda no se ve.
    <div
      className={cn(
        "relative overflow-hidden",
        contiene ? "bg-superficie" : "bg-slate-100",
        className,
      )}
    >
      <FotoQueAparece
        src={url}
        alt={alt}
        fill
        sizes={sizes}
        priority={prioridad}
        className={contiene ? "object-contain" : "object-cover"}
      />
    </div>
  );
}
