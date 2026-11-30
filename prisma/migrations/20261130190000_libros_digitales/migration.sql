-- «Mis libros»: el cuaderno privado del emprendedor. Sólo agrega: un enum y
-- tres tablas (ventas, movimientos de stock y proveedores). No toca ninguna
-- columna existente; el stock que descuentan las ventas es el mismo
-- `productos.stock` de siempre.

-- CreateEnum
CREATE TYPE "TipoMovimientoStock" AS ENUM ('INICIO', 'PRODUCCION', 'COMPRA', 'AJUSTE', 'VENTA', 'VENTA_BORRADA');

-- CreateTable
CREATE TABLE "ventas" (
    "id" TEXT NOT NULL,
    "vendedorId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "productoId" TEXT,
    "descripcion" VARCHAR(140) NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precioUnitario" DECIMAL(12,2) NOT NULL,
    "medioPago" "MedioPago" NOT NULL,
    "nota" VARCHAR(500),
    "stockDescontado" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ventas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_stock" (
    "id" TEXT NOT NULL,
    "vendedorId" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "tipo" "TipoMovimientoStock" NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "stockResultante" INTEGER NOT NULL,
    "proveedorId" TEXT,
    "costo" DECIMAL(12,2),
    "nota" VARCHAR(300),
    "ventaId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proveedores" (
    "id" TEXT NOT NULL,
    "vendedorId" TEXT NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "provee" VARCHAR(200),
    "telefono" VARCHAR(40),
    "email" VARCHAR(160),
    "notas" VARCHAR(1000),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proveedores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ventas_vendedorId_fecha_idx" ON "ventas"("vendedorId", "fecha");

-- CreateIndex
CREATE INDEX "ventas_productoId_idx" ON "ventas"("productoId");

-- CreateIndex
CREATE INDEX "movimientos_stock_productoId_creadoEn_idx" ON "movimientos_stock"("productoId", "creadoEn");

-- CreateIndex
CREATE INDEX "movimientos_stock_vendedorId_idx" ON "movimientos_stock"("vendedorId");

-- CreateIndex
CREATE INDEX "movimientos_stock_proveedorId_idx" ON "movimientos_stock"("proveedorId");

-- CreateIndex
CREATE INDEX "movimientos_stock_ventaId_idx" ON "movimientos_stock"("ventaId");

-- CreateIndex
CREATE INDEX "proveedores_vendedorId_idx" ON "proveedores"("vendedorId");

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "productos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_stock" ADD CONSTRAINT "movimientos_stock_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_stock" ADD CONSTRAINT "movimientos_stock_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "productos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_stock" ADD CONSTRAINT "movimientos_stock_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "proveedores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_stock" ADD CONSTRAINT "movimientos_stock_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proveedores" ADD CONSTRAINT "proveedores_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Integridad de cantidades y de plata.
--
-- Prisma no expresa CHECK, así que van a mano, como en los items de pedido.
-- Lo que se devuelve al borrar una venta es `stockDescontado`: si pudiera ser
-- negativo o mayor que lo vendido, borrar una venta inventaría mercadería.
ALTER TABLE "ventas"
  ADD CONSTRAINT "ventas_cantidad_positiva" CHECK ("cantidad" > 0);
ALTER TABLE "ventas"
  ADD CONSTRAINT "ventas_precio_no_negativo" CHECK ("precioUnitario" >= 0);
ALTER TABLE "ventas"
  ADD CONSTRAINT "ventas_descontado_en_rango"
  CHECK ("stockDescontado" >= 0 AND "stockDescontado" <= "cantidad");

-- El stock que queda nunca es negativo, igual que `productos.stock`.
ALTER TABLE "movimientos_stock"
  ADD CONSTRAINT "movimientos_stock_resultante_no_negativo" CHECK ("stockResultante" >= 0);
ALTER TABLE "movimientos_stock"
  ADD CONSTRAINT "movimientos_stock_costo_no_negativo" CHECK ("costo" >= 0);
