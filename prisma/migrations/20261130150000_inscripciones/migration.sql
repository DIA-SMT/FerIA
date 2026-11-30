-- CreateTable
CREATE TABLE "inscripciones" (
    "id" TEXT NOT NULL,
    "vendedorId" TEXT NOT NULL,
    "edicionId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inscripciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inscripciones_edicionId_idx" ON "inscripciones"("edicionId");

-- CreateIndex
CREATE UNIQUE INDEX "inscripciones_vendedorId_edicionId_key" ON "inscripciones"("vendedorId", "edicionId");

-- AddForeignKey
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "ediciones_feria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

