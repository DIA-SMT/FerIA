-- Las imágenes con IA del emprendedor.
--
-- `vendedores.estiloDeImagen`: el estilo que elige para sus imágenes con IA
-- (la publicidad de «Compartir» y «Mejorar imagen con IA»). Todos arrancan en
-- `CALIDO`, que es como se veían hasta hoy: nadie encuentra sus imágenes
-- cambiadas sin haberlo elegido.
--
-- `tandas_de_logos`: cada tanda de propuestas de «Crear mi logo con Migue»,
-- para el tope por emprendedor, con las rutas de las propuestas que siguen
-- guardadas para poder borrar las que no eligió.

-- CreateEnum
CREATE TYPE "EstiloDeImagen" AS ENUM ('CALIDO', 'MINIMALISTA', 'FESTIVO', 'RUSTICO', 'ELEGANTE');

-- AlterTable
ALTER TABLE "vendedores" ADD COLUMN     "estiloDeImagen" "EstiloDeImagen" NOT NULL DEFAULT 'CALIDO';

-- CreateTable
CREATE TABLE "tandas_de_logos" (
    "id" TEXT NOT NULL,
    "vendedorId" TEXT NOT NULL,
    "propuestas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tandas_de_logos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tandas_de_logos_vendedorId_creadoEn_idx" ON "tandas_de_logos"("vendedorId", "creadoEn");

-- AddForeignKey
ALTER TABLE "tandas_de_logos" ADD CONSTRAINT "tandas_de_logos_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
