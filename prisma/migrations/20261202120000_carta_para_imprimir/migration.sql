-- «Carta para imprimir» de los gastronómicos: el diseño que arma la IA (estilo,
-- colores sacados del logo e ilustración de la tapa). Cada fila es una llamada
-- paga al modelo de imagen y cuenta para el tope. Tabla nueva: no toca datos.

-- CreateTable
CREATE TABLE "disenos_de_carta" (
    "id" TEXT NOT NULL,
    "vendedorId" TEXT NOT NULL,
    "estilo" "EstiloDeImagen" NOT NULL,
    "paleta" JSONB NOT NULL,
    "ilustracion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disenos_de_carta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "disenos_de_carta_vendedorId_creadoEn_idx" ON "disenos_de_carta"("vendedorId", "creadoEn");

-- AddForeignKey
ALTER TABLE "disenos_de_carta" ADD CONSTRAINT "disenos_de_carta_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
