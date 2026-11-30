-- Los recorridos guiados que cada cuenta ya vio o salteó. Sólo agrega una
-- columna: todas las cuentas que ya existen arrancan sin ninguno visto, así
-- que a cada una le aparece la bienvenida la próxima vez que entre.

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "recorridosVistos" TEXT[] DEFAULT ARRAY[]::TEXT[];
