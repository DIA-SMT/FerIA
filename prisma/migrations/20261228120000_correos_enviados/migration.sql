-- Los correos que la Dirección manda a los feriantes desde el panel (pedido
-- del 28/12/2026). Sólo agrega una tabla: volver a la versión anterior no
-- necesita deshacerla.

-- CreateTable
CREATE TABLE "correos_enviados" (
    "id" TEXT NOT NULL,
    "vendedorId" TEXT NOT NULL,
    "tipo" VARCHAR(40) NOT NULL,
    "para" VARCHAR(160) NOT NULL,
    "enviadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "correos_enviados_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "correos_enviados_vendedorId_tipo_key" ON "correos_enviados"("vendedorId", "tipo");

-- AddForeignKey
ALTER TABLE "correos_enviados" ADD CONSTRAINT "correos_enviados_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
