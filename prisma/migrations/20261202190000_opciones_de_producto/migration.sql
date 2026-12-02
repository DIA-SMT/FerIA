-- Colores, modelos o talles que el vecino elige al consultar por un producto
-- (pedido del 2/12/2026). Sólo agrega la columna, vacía en todos los que ya
-- existen.
ALTER TABLE "productos" ADD COLUMN "opciones" TEXT[] DEFAULT ARRAY[]::TEXT[];
