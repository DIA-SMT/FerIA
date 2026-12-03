"use client";

import { useEffect, useState } from "react";

/**
 * Deja montado algo que se está cerrando, lo que dura su animación de salida.
 *
 * Lo que React desarma desaparece en el acto: el chat de Migue o un aviso se
 * iban de golpe aunque hubieran entrado animados. Con esto quien lo dibuja
 * sabe que tiene que seguir mostrándolo (`montado`) y que es para irse
 * (`saliendo`), y pone la clase de salida (ver «Movimiento» en globals.css).
 *
 * `duracionMs` tiene que ser la de esa animación. Con «reducir movimiento»
 * la salida no se anima, así que se desarma enseguida.
 */
export function usePresencia(
  visible: boolean,
  duracionMs: number,
): { montado: boolean; saliendo: boolean } {
  const [saliendo, setSaliendo] = useState(false);
  const [anterior, setAnterior] = useState(visible);

  // Se ajusta mientras se dibuja y no en un efecto: así el cuadro en que se
  // cierra ya sale con la clase de salida, sin un parpadeo sin nada.
  if (anterior !== visible) {
    setAnterior(visible);
    setSaliendo(!visible);
  }

  useEffect(() => {
    if (!saliendo) return;
    const quieto = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const temporizador = window.setTimeout(
      () => setSaliendo(false),
      quieto ? 0 : duracionMs,
    );
    return () => window.clearTimeout(temporizador);
  }, [saliendo, duracionMs]);

  return { montado: visible || saliendo, saliendo };
}
