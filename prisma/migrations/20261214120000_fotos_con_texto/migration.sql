-- Fotos con texto encima (pedido del 14/12/2026): Migue mira las fotos de
-- los productos publicados y, si tienen textos, precios, @usuario o son una
-- historia de Instagram, el feriante ve un aviso con plazo. Vencido, el
-- producto se da de baja. Ver `src/lib/fotos-con-texto.ts`.
--
-- Sólo agrega columnas: volver a la versión anterior no necesita deshacerla.
ALTER TABLE "productos" ADD COLUMN "avisoFoto" VARCHAR(200);
ALTER TABLE "productos" ADD COLUMN "avisoFotoHasta" TIMESTAMP(3);
ALTER TABLE "productos" ADD COLUMN "fotosMiradasEn" TIMESTAMP(3);
ALTER TABLE "productos" ADD COLUMN "bajaPorFoto" BOOLEAN NOT NULL DEFAULT false;
