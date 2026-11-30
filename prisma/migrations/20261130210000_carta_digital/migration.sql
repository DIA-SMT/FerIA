-- La carta digital de los gastronómicos.
--
-- `productos.seccion`: en qué parte de la carta va cada plato («Entradas»,
-- «Bebidas»…). Vacío en todo lo que ya existe; los que no son gastronómicos
-- no la usan.
--
-- `vendedores.preciosEnLaCarta`: si el gastronómico muestra sus precios.
-- Arranca apagado para todos: nadie publica un precio sin haberlo elegido.

-- AlterTable
ALTER TABLE "productos" ADD COLUMN     "seccion" VARCHAR(60);

-- AlterTable
ALTER TABLE "vendedores" ADD COLUMN     "preciosEnLaCarta" BOOLEAN NOT NULL DEFAULT false;
