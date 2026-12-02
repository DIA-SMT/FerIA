-- CreateTable
CREATE TABLE "cartas_impresas" (
    "vendedorId" TEXT NOT NULL,
    "grupos" JSONB NOT NULL,
    "fuera" JSONB NOT NULL,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cartas_impresas_pkey" PRIMARY KEY ("vendedorId")
);

-- CreateTable
CREATE TABLE "escaneos_de_qr" (
    "id" TEXT NOT NULL,
    "vendedorId" TEXT NOT NULL,
    "origen" VARCHAR(20) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "escaneos_de_qr_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "escaneos_de_qr_vendedorId_creadoEn_idx" ON "escaneos_de_qr"("vendedorId", "creadoEn");

-- AddForeignKey
ALTER TABLE "cartas_impresas" ADD CONSTRAINT "cartas_impresas_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escaneos_de_qr" ADD CONSTRAINT "escaneos_de_qr_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

