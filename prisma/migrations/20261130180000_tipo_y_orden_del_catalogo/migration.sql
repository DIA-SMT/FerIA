-- El catálogo del feriante, acomodado por él y con productos y servicios.
--
-- `tipo`: si cada ítem es un producto o un servicio. Todo lo que ya existe
-- queda como producto, que es lo que era.
--
-- `orden`: el lugar de cada ítem en su catálogo, elegido por el feriante.
-- Arranca con el orden que se veía hasta hoy —primero los destacados, después
-- los disponibles, después por nombre—, así nadie encuentra su vidriera
-- cambiada al día siguiente.

-- CreateEnum
CREATE TYPE "TipoDeOferta" AS ENUM ('PRODUCTO', 'SERVICIO');

-- AlterTable
ALTER TABLE "productos" ADD COLUMN     "tipo" "TipoDeOferta" NOT NULL DEFAULT 'PRODUCTO',
ADD COLUMN     "orden" INTEGER NOT NULL DEFAULT 0;

-- El orden de hoy, catálogo por catálogo.
UPDATE "productos" AS p
SET "orden" = o."posicion"
FROM (
  SELECT
    "id",
    (ROW_NUMBER() OVER (
      PARTITION BY "vendedorId"
      ORDER BY "destacado" DESC, "disponible" DESC, "nombre" ASC, "creadoEn" ASC
    ) - 1)::INTEGER AS "posicion"
  FROM "productos"
) AS o
WHERE p."id" = o."id";

-- CreateIndex
CREATE INDEX "productos_vendedorId_orden_idx" ON "productos"("vendedorId", "orden");
