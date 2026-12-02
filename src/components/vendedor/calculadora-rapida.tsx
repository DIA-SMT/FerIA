"use client";

import { useId, useState } from "react";

import { Tarjeta, TarjetaCuerpo } from "@/components/ui/tarjeta";
import {
  calcularRapido,
  DESCUENTO_MAXIMO,
  leerImporte,
  MARGEN_MAXIMO,
} from "@/lib/calculadora-rapida";
import { cn } from "@/lib/cn";
import { formatearMoneda } from "@/lib/format";

/**
 * La cuenta rápida de «Precios y costos»: dos importes y dos deslizadores, y
 * el precio sale mientras se mueven. Ver `src/lib/calculadora-rapida.ts`.
 *
 * Arranca con un ejemplo cargado para que se entienda qué hace sin leer nada;
 * con tocar un número ya es la cuenta propia.
 */
export function CalculadoraRapida({
  conMigue,
}: {
  /** Con Migue, la cuenta completa se arma con él, en la tarjeta de abajo. */
  conMigue: boolean;
}) {
  const id = useId();
  const [costo, setCosto] = useState("3500");
  const [gastos, setGastos] = useState("1200");
  const [margen, setMargen] = useState(30);
  const [descuento, setDescuento] = useState(15);

  const costoLeido = leerImporte(costo);
  const gastosLeidos = gastos.trim() === "" ? 0 : leerImporte(gastos);
  const listo = costoLeido !== null && gastosLeidos !== null && costoLeido > 0;
  const cuenta = calcularRapido({
    costo: costoLeido ?? 0,
    gastos: gastosLeidos ?? 0,
    margen,
    descuento,
  });

  // La barra parte el precio sugerido en tres: lo que cuesta, lo que queda
  // con el descuento y lo que el descuento se come. Con pérdida, el costo
  // ocupa todo y lo perdido se dice en el número de arriba.
  const base = cuenta.precioSugerido || 1;
  const parteCosto = Math.min(100, (cuenta.costoTotal / base) * 100);
  const parteResultado = Math.max(
    0,
    (cuenta.resultadoPromocional / base) * 100,
  );
  const parteResignada = Math.max(0, 100 - parteCosto - parteResultado);

  return (
    <Tarjeta className="mb-6" recorrido="costos-calculadora">
      <TarjetaCuerpo className="space-y-6">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Calculadora rápida
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Para sacar un precio en el momento. No se guarda: para la cuenta
            completa, {conMigue ? "calculalo con Migue" : "armá una ficha"}.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <CampoImporte
            id={`${id}-costo`}
            etiqueta="Costo del producto"
            ayuda="Lo que te cuesta hacer o comprar una unidad."
            valor={costo}
            onCambio={setCosto}
            invalido={costo.trim() !== "" && costoLeido === null}
          />
          <CampoImporte
            id={`${id}-gastos`}
            etiqueta="Gastos asociados"
            ayuda="Envase, envío, comisión: lo que se suma por unidad."
            valor={gastos}
            onCambio={setGastos}
            invalido={gastosLeidos === null}
          />
        </div>

        <Deslizador
          id={`${id}-margen`}
          etiqueta="Margen sobre el precio de venta"
          ayuda="De cada $100 que cobrás, cuántos te quedan de ganancia."
          valor={margen}
          maximo={MARGEN_MAXIMO}
          onCambio={setMargen}
        />

        <div className="border-t border-slate-100 pt-5" aria-live="polite">
          {listo ? (
            <>
              <p className="text-sm text-slate-500">Precio de venta sugerido</p>
              <p className="text-4xl font-bold tracking-tight text-emerald-700 tabular-nums">
                {formatearMoneda(cuenta.precioSugerido)}
              </p>
              {cuenta.precioRedondeado !==
                Math.round(cuenta.precioSugerido) && (
                <p className="mt-0.5 text-sm text-slate-500">
                  Redondeado para cobrar:{" "}
                  <span className="font-medium text-slate-700 tabular-nums">
                    {formatearMoneda(cuenta.precioRedondeado)}
                  </span>
                </p>
              )}
              <dl className="mt-4 space-y-2 text-sm">
                <Fila
                  etiqueta="Costo total"
                  valor={formatearMoneda(cuenta.costoTotal)}
                />
                <Fila
                  etiqueta="Ganancia por unidad"
                  valor={formatearMoneda(cuenta.gananciaPorUnidad)}
                />
              </dl>
            </>
          ) : (
            <p className="text-sm text-slate-500">
              Escribí cuánto te cuesta una unidad para ver el precio.
            </p>
          )}
        </div>

        <div className="space-y-5 border-t border-slate-100 pt-5">
          <Deslizador
            id={`${id}-descuento`}
            etiqueta="Descuento promocional"
            ayuda="Para ver cuánto te queda si hacés una promo."
            valor={descuento}
            maximo={DESCUENTO_MAXIMO}
            onCambio={setDescuento}
          />

          {listo && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-slate-500">Precio promocional</p>
                  <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {formatearMoneda(cuenta.precioPromocional)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-slate-500">Resultado por unidad</p>
                  <p
                    className={cn(
                      "text-2xl font-bold tracking-tight tabular-nums",
                      cuenta.resultadoPromocional < 0
                        ? "text-red-700"
                        : "text-emerald-700",
                    )}
                  >
                    {formatearMoneda(cuenta.resultadoPromocional)}
                  </p>
                </div>
              </div>
              {cuenta.resultadoPromocional < 0 && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                  Con este descuento perdés plata en cada venta: bajalo o subí
                  el margen.
                </p>
              )}

              <div>
                <div
                  className="flex h-3 overflow-hidden rounded-full bg-slate-100"
                  role="img"
                  aria-label={`Del precio sugerido, ${Math.round(parteCosto)} % es costo, ${Math.round(parteResultado)} % queda de ganancia con el descuento y ${Math.round(parteResignada)} % se lo lleva el descuento.`}
                >
                  <span
                    className="bg-slate-400"
                    style={{ width: `${parteCosto}%` }}
                  />
                  <span
                    className="bg-emerald-500"
                    style={{ width: `${parteResultado}%` }}
                  />
                  <span
                    className="bg-amber-300"
                    style={{ width: `${parteResignada}%` }}
                  />
                </div>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  <Referencia color="bg-slate-400" texto="Costos" />
                  <Referencia
                    color="bg-emerald-500"
                    texto="Te queda con la promo"
                  />
                  <Referencia
                    color="bg-amber-300"
                    texto="Lo que resignás por el descuento"
                  />
                </ul>
              </div>
            </>
          )}
        </div>
      </TarjetaCuerpo>
    </Tarjeta>
  );
}

function CampoImporte({
  id,
  etiqueta,
  ayuda,
  valor,
  onCambio,
  invalido,
}: {
  id: string;
  etiqueta: string;
  ayuda: string;
  valor: string;
  onCambio: (valor: string) => void;
  invalido: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {etiqueta}
      </label>
      <div className="relative mt-1.5">
        <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-400">
          $
        </span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={valor}
          onChange={(evento) => onCambio(evento.target.value)}
          aria-invalid={invalido}
          aria-describedby={`${id}-ayuda`}
          className={cn(
            "h-12 w-full rounded-full border bg-superficie pr-4 pl-8 text-lg text-slate-900 tabular-nums focus:ring-2 focus:outline-none",
            invalido
              ? "border-red-400 focus:ring-red-200"
              : "border-slate-300 focus:border-municipal-500 focus:ring-municipal-100",
          )}
        />
      </div>
      <p id={`${id}-ayuda`} className="mt-1 text-xs text-slate-500">
        {invalido ? "Escribí sólo el número, por ejemplo 3500." : ayuda}
      </p>
    </div>
  );
}

function Deslizador({
  id,
  etiqueta,
  ayuda,
  valor,
  maximo,
  onCambio,
}: {
  id: string;
  etiqueta: string;
  ayuda: string;
  valor: number;
  maximo: number;
  onCambio: (valor: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-slate-700">
          {etiqueta}
        </label>
        <span className="text-lg font-bold text-slate-900 tabular-nums">
          {valor} %
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={maximo}
        step={1}
        value={valor}
        onChange={(evento) => onCambio(Number(evento.target.value))}
        aria-describedby={`${id}-ayuda`}
        className="mt-2 h-8 w-full cursor-pointer accent-municipal-600"
      />
      <p id={`${id}-ayuda`} className="text-xs text-slate-500">
        {ayuda}
      </p>
    </div>
  );
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-slate-600">{etiqueta}</dt>
      <dd className="font-semibold text-slate-900 tabular-nums">{valor}</dd>
    </div>
  );
}

function Referencia({ color, texto }: { color: string; texto: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={cn("size-2.5 rounded-full", color)} aria-hidden="true" />
      {texto}
    </li>
  );
}
