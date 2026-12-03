"use client";

import Image, { type ImageProps } from "next/image";
import { useCallback, useState } from "react";

import { cn } from "@/lib/cn";

/**
 * Una foto que aparece fundiéndose cuando termina de bajar, en vez de
 * dibujarse de a tiras o de golpe (pedido del 3/12/2026). En una grilla de
 * productos con el celular lento se notaba mucho: cada foto saltaba por su
 * cuenta.
 *
 * Desde el servidor sale visible: si la página tarda en arrancar, las fotos
 * que ya llegaron no se esconden. Recién en el navegador, la que todavía no
 * terminó se pone transparente hasta que llega. La que ya estaba —por ejemplo,
 * de la caché— no se toca.
 *
 * Las de `priority` no se funden: son lo primero que se ve, y demorarlas sólo
 * haría que la página parezca más lenta.
 */
export function FotoQueAparece({
  className,
  onLoad,
  onError,
  ...props
}: ImageProps) {
  const [esperando, setEsperando] = useState(false);

  const alMontar = useCallback((foto: HTMLImageElement | null) => {
    if (foto && !foto.complete) setEsperando(true);
  }, []);

  if (props.priority) {
    return (
      <Image
        {...props}
        onLoad={onLoad}
        onError={onError}
        className={className}
      />
    );
  }

  return (
    <Image
      {...props}
      ref={alMontar}
      onLoad={(evento) => {
        setEsperando(false);
        onLoad?.(evento);
      }}
      onError={(evento) => {
        setEsperando(false);
        onError?.(evento);
      }}
      className={cn(
        "transition-opacity duration-300 ease-aparecer",
        esperando && "opacity-0",
        className,
      )}
    />
  );
}
