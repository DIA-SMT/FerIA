-- CreateEnum
CREATE TYPE "VeredictoMigue" AS ENUM ('BIEN', 'MIRAR');

-- AlterTable
ALTER TABLE "vendedores" ADD COLUMN     "revisionPorPersonaHasta" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "cambios_del_stand" ADD COLUMN     "aprobadoPorMigue" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "motivoMigue" TEXT,
ADD COLUMN     "revisadoPorMigueEn" TIMESTAMP(3),
ADD COLUMN     "veredictoMigue" "VeredictoMigue";

-- CreateIndex
CREATE INDEX "cambios_del_stand_aprobadoPorMigue_revisadoEn_idx" ON "cambios_del_stand"("aprobadoPorMigue", "revisadoEn");

