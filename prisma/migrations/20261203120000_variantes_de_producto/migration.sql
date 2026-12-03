-- Las variantes de un producto (pedido del 3/12/2026): lo que el vecino elige
-- al consultar, en grupos con nombre —talle, color, sabor— y sus valores.
-- Ver `src/lib/variantes-del-producto.ts`.
--
-- Reemplaza a `opciones`, la lista suelta del 2/12. Las que había pasan a una
-- variante sin nombre, que se ve igual que antes («Para elegir»).
--
-- Sólo agrega: `opciones` queda en la base, sin usar, para poder volver a la
-- versión anterior. Se borra más adelante con su propia migración.
ALTER TABLE "productos" ADD COLUMN "variantes" JSONB NOT NULL DEFAULT '[]';

UPDATE "productos"
SET "variantes" = jsonb_build_array(
  jsonb_build_object('nombre', '', 'valores', to_jsonb("opciones"))
)
WHERE cardinality("opciones") > 0;
