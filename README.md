# Ferias Municipales — San Miguel de Tucumán

Plataforma de gestión de ferias municipales y sus stands, con un market público
donde cada feriante tiene su vidriera online.

Desarrollada para la **Dirección de Relaciones Institucionales** de la Municipalidad de
San Miguel de Tucumán.

---

## Índice

1. [Qué hace la plataforma](#qué-hace-la-plataforma)
2. [Stack](#stack)
3. [Puesta en marcha](#puesta-en-marcha)
4. [Usuarios de ejemplo](#usuarios-de-ejemplo)
5. [Comandos disponibles](#comandos-disponibles)
6. [Estructura del proyecto](#estructura-del-proyecto)
7. [Modelo de datos](#modelo-de-datos)
8. [Decisiones de diseño](#decisiones-de-diseño)
9. [Identidad visual](#identidad-visual)
10. [Despliegue a producción](#despliegue-a-producción)
11. [Problemas frecuentes](#problemas-frecuentes)

---

## Qué hace la plataforma

Tres áreas bien separadas, con acceso por rol:

### Market público — `/` (sin login)

La cara visible para los vecinos.

- **Inicio**: hero institucional, ferias en curso y próximas, stands destacados.
- **Ferias** (`/ferias`): listado filtrable por categoría.
- **Detalle de feria** (`/ferias/[slug]`): descripción, fechas de cada edición,
  ubicación con enlace a Google Maps y los feriantes que participan.
- **Directorio de stands** (`/stands`): todos los feriantes aprobados, con
  búsqueda por nombre o producto y filtros por rubro y por feria.
- **Vidriera del feriante** (`/stands/[slug]`): portada, descripción, catálogo
  y **botón de contacto por WhatsApp** con el mensaje ya escrito. El catálogo
  va en el orden que eligió el emprendedor, con filtros arriba (productos o
  servicios, sólo disponibles) que no recargan la página, y cada foto se abre
  a pantalla completa. Los gastronómicos muestran **carta** en vez de
  catálogo: filas por sección, con precio si el emprendedor lo eligió.
- **Modo Feria** (`/modo-feria`, `/modo-feria/regalos` y `/modo-feria/servicios`): la
  convocatoria de regalos y servicios con sello propio para empresas e
  instituciones. En el menú de arriba es un desplegable con las dos páginas:
  «Regalos con sello propio» (productos, cajas, combos) y «Servicios con sello
  propio» (food truck o puesto, patio gastronómico), cada una con su sello.
  Cada propuesta muestra el precio orientativo y las condiciones, y su botón le
  escribe al feriante por WhatsApp. La portada muestra las últimas tres
  aprobadas, y no muestra nada si todavía no hay ninguna.
  `/modo-feria` es la entrada: el logo de la convocatoria (recortado del
  centro del sello vectorial, `public/sello-propio/modo-feria.webp`), las dos
  opciones en grande con su sello y cómo funciona en tres pasos.

> No hay carrito ni pagos online, y **el catálogo no publica precios**: el
> modelo es vidriera + contacto directo entre el vecino y quien produce. El
> precio se acuerda por WhatsApp. La excepción, desde el 30/11/2026, es la
> carta de un gastronómico que elige mostrar sus precios
> (`Vendedor.preciosEnLaCarta`, «Mostrar precios» en Mi stand).

### Panel municipal — `/admin` (rol `ADMIN`)

- **Estadísticas**: stands ocupados vs. libres por edición, feriantes por rubro,
  recaudación de canon por edición y acumulada, solicitudes pendientes y alertas
  de morosidad.
- **Ferias y ediciones**: ABM completo. Cada edición define fechas, horario,
  estado (borrador / publicada / en curso / finalizada), cantidad de stands y
  canon.
- **Grilla de stands**: vista de un vistazo con ocupados y libres; se toca un
  stand y se le asigna o libera un feriante.
- **Solicitudes**: bandeja de registros pendientes con los datos del
  emprendimiento; se aprueban o se rechazan con motivo (el feriante lo ve en su
  panel). Sólo los aprobados aparecen en el market y pueden ocupar stands.
- **Feriantes**: listado completo filtrable por estado.
- **Modo Feria**: todas las propuestas, en tarjetas con su estado (publicada,
  en revisión, no se aprobó, borrador). Las de los feriantes se aprueban en
  **Revisiones**, como los productos. Para quien todavía no tiene cuenta, el
  equipo puede cargar una eligiendo el feriante (se busca por nombre, sólo
  aprobados); esa no pasa por la revisión y se publica con una casilla. Las
  fotos van al bucket `sello-propio`.
- **Canon y permisos**: registro de pagos por feriante y edición, con estado del
  permiso (al día / pendiente / vencido), comprobantes y alertas visuales de
  morosidad.

### Panel del feriante — `/mi-stand` (rol `VENDEDOR`)

- **Registro público** (`/registro`) con los datos del emprendimiento. Queda
  pendiente de aprobación y el feriante ve claramente ese estado al ingresar.
- Una vez aprobado: edición de su **vidriera** (nombre, descripción, portada,
  logo, contacto y redes) y de su **catálogo de productos** (nombre,
  descripción, hasta 4 fotos, disponible sí/no). Cada ítem es un producto o
  un servicio (`Producto.tipo`). «Ordenar catálogo»
  (`/mi-stand/productos/ordenar`) sube y baja cada uno con flechas; el orden
  (`Producto.orden`) no pasa por revisión y es el mismo para el vecino. Arriba
  del catálogo, filtros por tipo y por estado (`src/lib/catalogo.ts`).
- **Carta** (rubro gastronomía, `esCarta`): los platos llevan sección
  (`Producto.seccion`) y precio; la carta se ordena por secciones y el
  emprendedor elige si muestra precios. El precio, la sección, la cantidad y
  la disponibilidad se aplican sin revisión.
- **Borradores**: mientras arma un producto se guarda solo como borrador, que
  ve sólo él y no le llega a la Dirección hasta que lo manda a revisión. En
  `/mi-stand/productos/borradores` sube varias fotos de una vez (cada una es un
  producto), les pone nombre y descripción en la misma pantalla y los manda
  juntos. Un borrador que pasa 7 días sin cambios se borra solo, con sus
  fotos (`src/lib/borradores.ts`); no hay cron: la poda corre al guardar un
  borrador o abrir «Mi stand».
- **Sus ferias**: a qué ediciones y stands fue asignado.
- **Mis libros** (`/mi-stand/libros`): el cuaderno privado del negocio.
  Ventas (se registran en pocos toques, con un resumen del mes y barras por
  día de la semana), stock con su historial (entradas, correcciones) y la
  agenda de proveedores. Una venta descuenta `Producto.stock` en el momento,
  sin revisión, y en 0 la vidriera muestra «Sin stock»; borrarla lo devuelve.
  El producto se bloquea en la transacción para que dos ventas a la vez no
  pisen la cuenta (`src/actions/libros.ts`, cuentas en `src/lib/libros.ts`).
  «¿Cuánto ganaste?», en el Resumen, resta a lo vendido del mes el costo de
  cada producto: el de su ficha de costos o, sin ficha, el de la última
  entrada de mercadería con costo (`src/lib/ganancia.ts`). Es una estimación
  con el costo de hoy; lo que no tiene costo se aparta y se avisa.
- **Precios y costos** (`/mi-stand/costos`): arriba, una calculadora rápida
  (costo, gastos, margen sobre el precio de venta y un descuento promocional;
  corre en el navegador y no guarda nada, `src/lib/calculadora-rapida.ts`);
  abajo, las fichas de costos completas, que se arman con Migue o a mano.
- **Compartir**: arma una imagen de su catálogo (hasta seis productos con
  foto, y precios si quiere, que van sólo en la imagen y no se publican) en
  formato publicación o historia, con su WhatsApp, su Instagram y el link del
  stand. La genera `next/og` en el servidor con las fotos reales
  (`src/lib/imagen-catalogo.tsx`, tipografía Baloo 2 en
  `src/fuentes/imagenes/`). En el celular se comparte directo a WhatsApp o
  Instagram; en la compu se descarga.
- **Publicidad con IA** (otra pestaña de «Compartir»): el modelo de imagen
  arma una escena de campaña con las fotos reales de hasta tres productos
  (`src/lib/ia-publicidad.ts`, siempre en 4:5: en 9:16 rellenaba con franjas
  borroneadas) y el de texto propone un título. El título, el nombre, el
  WhatsApp y el Instagram los pone el código encima
  (`imagenPublicitaria` en `src/lib/imagen-catalogo.tsx`): un modelo de
  imagen escribe letras deformes y cambia números. La escena se guarda en
  `productos/vendedores/<id>/publicidad/` y la anterior se borra; cambiar el
  título o el formato no vuelve a llamar a la IA. Hasta 3 cada 3 días por
  feriante, contados en la tabla `publicidades_generadas` (no en memoria:
  el proceso se reinicia con cada despliegue); sólo cuentan las que salieron
  bien. El lugar se reserva antes de llamar al modelo, con la fila del
  emprendedor bloqueada, así dos pedidos a la vez no pasan el tope. «Poner mi
  logo» compone con sharp el logo publicado, arriba a la derecha sobre un
  recuadro blanco (`src/lib/logo-en-la-imagen.ts`): el modelo no lo dibuja.
- **Estilos de imagen**: el emprendedor elige uno de cinco
  (`Vendedor.estiloDeImagen`, `src/lib/estilos-de-imagen.ts`). Es un matiz
  sobre el mismo prompt, para que cada emprendimiento tenga su impronta con la
  misma calidad; con `CALIDO`, el de siempre, los prompts quedan iguales que
  antes. En «Mejorar imagen con IA» sólo cambia el clima del fondo y la luz.
- **Crear mi logo con Migue** (`/mi-stand/logo`): cinco preguntas y tres
  propuestas del modelo de imagen por tanda (3 tandas cada 7 días, en
  `tandas_de_logos`). La elegida entra por la revisión como un cambio de logo;
  las otras se borran, y las que nadie elige se podan a la semana al abrir
  Mi stand, Compartir o el propio segmento.
- **Migue para difundir**: le arma un plan de publicaciones atado a sus
  próximas ferias, los días en que más miran su página, sus productos más
  consultados y las fechas comerciales que se vienen
  (`src/lib/fechas-comerciales.ts`), y le escribe textos para Instagram y
  estados de WhatsApp. Los horarios son recomendación general: el sitio cuenta
  visitas por día, no por hora, y no tiene datos de Instagram.
- **Modo Feria**: sus propuestas de regalos y servicios con sello propio, con
  foto, precio orientativo, mínimo, capacidad y anticipación. Pasan por la
  revisión como un producto: la nueva aparece cuando la aprueban, y los
  cambios a una publicada esperan mientras se sigue viendo la anterior.
- **Canon**: estado de sus pagos, en sólo lectura.

---

## Stack

| Pieza          | Tecnología                                          |
| -------------- | --------------------------------------------------- |
| Framework      | Next.js 15 (App Router) + React 19                  |
| Lenguaje       | TypeScript en modo estricto                         |
| Estilos        | Tailwind CSS v4 (tokens en `src/app/globals.css`)   |
| Base de datos  | Supabase (PostgreSQL 17 + PostGIS)                  |
| ORM            | Prisma 6 (con migraciones y seed)                   |
| Autenticación  | Supabase Auth (email + contraseña) con roles        |
| Archivos       | Supabase Storage                                    |
| Validación     | Zod                                                 |
| IA             | Cliente de OpenRouter configurado, **sin uso aún**  |

Sin librerías de gráficos ni de íconos: ambos están hechos con SVG propio para
no sumar peso al bundle y respetar exactamente la paleta institucional.

---

## Puesta en marcha

### Requisitos

- **Node.js 20 o superior** (probado con 24.19 LTS).
- Una cuenta en [supabase.com](https://supabase.com) (el plan gratuito alcanza
  de sobra para desarrollo).

### 1. Crear el proyecto de Supabase

1. Entrá a [supabase.com/dashboard](https://supabase.com/dashboard) y creá un
   proyecto nuevo.
2. Elegí la región **South America (São Paulo)**: es la más cercana a Tucumán y
   se nota en la latencia.
3. **Guardá la contraseña de la base** que te muestra al crearlo. Se ve una sola
   vez; si la perdés, se puede regenerar desde *Project Settings → Database*.

### 2. Instalar dependencias

```bash
npm install
```

> npm 11 bloquea por defecto los scripts de instalación. Los paquetes que sí los
> necesitan (Prisma, esbuild, sharp) ya están autorizados en el campo
> `allowScripts` de `package.json`, así que no hace falta hacer nada extra.

### 3. Configurar las variables de entorno

```bash
cp .env.example .env
```

Necesitás cinco valores del panel de Supabase:

| Variable                        | Dónde sale                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                  | *Project Settings → Database → Connection string* → pestaña **Transaction pooler** (puerto **6543**)            |
| `DIRECT_URL`                    | La misma pantalla → pestaña **Session pooler** (puerto **5432**)                                                |
| `NEXT_PUBLIC_SUPABASE_URL`      | *Project Settings → API* → **Project URL**                                                                     |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | *Project Settings → API* → clave **anon / publishable**                                                        |
| `SUPABASE_SERVICE_ROLE_KEY`     | *Project Settings → API* → clave **service_role / secret**                                                     |

En las dos cadenas de conexión reemplazá `[YOUR-PASSWORD]` por la contraseña del
paso 1. A `DATABASE_URL` dejale los parámetros `?pgbouncer=true&connection_limit=1`
que ya trae el `.env.example`: el pooler de transacciones no soporta *prepared
statements* y así se lo avisamos a Prisma.

> ⚠️ La `service_role` key da acceso total a la base y a la administración de
> usuarios, salteándose RLS. Nunca la pongas en una variable `NEXT_PUBLIC_*` ni
> la subas al repositorio. El `.env` ya está en el `.gitignore`.

### 4. Aplicar las migraciones

```bash
npm run db:deploy
```

Esto crea la extensión PostGIS (en el schema `extensions`), todas las tablas,
los índices —incluido el GIST espacial— y habilita RLS.

### 5. Cargar los datos de ejemplo

```bash
npm run db:seed
```

El seed hace cuatro cosas: crea los buckets de Storage, crea los usuarios en
Supabase Auth con su rol, genera y sube las imágenes de ejemplo, y carga los
datos. Son cinco ferias en puntos reales
de la ciudad (Parque 9 de Julio, Plaza Urquiza, Parque Avellaneda, Plaza
Independencia y Plaza Alberdi), con ediciones pasadas, en curso y próximas,
catorce feriantes en distintos estados de aprobación, sus catálogos y pagos de
canon —algunos al día y otros vencidos, para poder ver las alertas de morosidad
funcionando.

> El seed **borra todo** antes de cargar, incluidos los usuarios de Auth con
> esos correos. No lo corras contra producción.

### 6. Levantar la aplicación

```bash
npm run dev
```

Abrí <http://localhost:3000>.

<details>
<summary>Desarrollo totalmente local (opcional)</summary>

Si preferís no depender del proyecto en la nube, la CLI de Supabase levanta el
stack completo —PostgreSQL, Auth, Storage y Studio— en tu máquina. Requiere
Docker:

```bash
npx supabase init && npx supabase start
```

El comando imprime la URL de la API y las claves locales; poné esos valores en
el `.env` y seguí desde el paso 4.

</details>

---

## Usuarios de ejemplo

Los crea el seed en Supabase Auth, con las contraseñas que vos elijas en el
`.env`:

```bash
SEED_PASSWORD_ADMIN="…"      # la cuenta del personal municipal
SEED_PASSWORD_FERIANTE="…"   # las tres cuentas de feriante
```

El seed **aborta** si faltan. No hay valores por defecto y no están escritas en
el código: elegilas por entorno.

| Rol                | Correo                        | Contraseña               |
| ------------------ | ----------------------------- | ------------------------ |
| Personal municipal | `admin@smt.gob.ar`            | `SEED_PASSWORD_ADMIN`    |
| Feriante aprobado  | `tejidosdelcerro@example.com` | `SEED_PASSWORD_FERIANTE` |
| Feriante pendiente | `telarandino@example.com`     | `SEED_PASSWORD_FERIANTE` |
| Feriante rechazado | `importadoslh@example.com`    | `SEED_PASSWORD_FERIANTE` |

Todos los feriantes del seed usan la misma contraseña. Los correos están en
`prisma/seed.ts`.

> **Por qué no están acá las contraseñas.** Hasta octubre de 2026 esta tabla
> traía los valores escritos, y este repositorio es público: la cuenta ADMIN del
> sitio desplegado tenía contraseña conocida por cualquiera que lo abriera.
> Borrarlas de acá no borra el historial de git — si alguna vez estuvieron
> publicadas, hay que **rotarlas en Supabase**, no sólo sacarlas del archivo.

### Accesos rápidos en el login

`/ingresar` puede mostrar un panel con estas cuatro cuentas: un click completa
el formulario y entra, para no tipear credenciales cada vez que se prueba otro
rol. Aparece **siempre en desarrollo**, y en un deploy sólo declarando
`ACCESOS_DEMO=true`.

> ⚠️ Prenderlo en una URL pública significa que cualquiera que la encuentre
> entra como ADMIN con un click y puede aprobar feriantes, borrar ferias o
> registrar pagos. Sirve para una demo; hay que apagarlo antes de que el sitio
> sea real.

**Las credenciales viven sólo en el servidor**, en `src/lib/accesos-demo.ts`.
`cuentasDemo()` decide si el panel corresponde y devuelve la lista o un arreglo
vacío; `src/components/auth/accesos-demo.tsx` sólo presenta lo que recibe. Con
el flag apagado no se manda nada y las credenciales no existen en el bundle del
navegador. Comprobable buscándolas en `.next/static` después de un
`npm run build`.

Dos detalles de esa separación, que no son casuales:

- **El flag no lleva el prefijo `NEXT_PUBLIC_`.** Así lo lee únicamente el
  servidor, en tiempo de ejecución: prenderlo o apagarlo no necesita recompilar.
- **La decisión no puede vivir en el componente de cliente.** La primera versión
  lo hacía, confiando en que el minificador eliminara el bloque al compilar.
  No es confiable: con la variable vacía, Next no la reemplaza por una constante,
  no se elimina nada y las credenciales terminan en el bundle igual. Una
  propiedad de seguridad no se apoya en la eliminación de código muerto.

---

## Comandos disponibles

| Comando              | Qué hace                                                     |
| -------------------- | ------------------------------------------------------------ |
| `npm run dev`        | Servidor de desarrollo.                                      |
| `npm run build`      | Genera el cliente de Prisma y compila para producción.       |
| `npm run start`      | Sirve el build de producción.                                |
| `npm run typecheck`  | Verifica los tipos sin compilar.                             |
| `npm run lint`       | ESLint.                                                      |
| `npm run db:deploy`  | **Aplica las migraciones.** Es el comando a usar con Supabase. |
| `npm run db:migrate` | Crea una migración nueva a partir de cambios en el schema.    |
| `npm run db:seed`    | Buckets + usuarios + datos de ejemplo (borra todo antes).     |
| `npm run db:importar` | Importa el padrón de Mi Feria Digital. Ver abajo.           |
| `npm run db:extraer` | Extrae ese padrón de la base del municipio. Ver abajo.       |
| `npm run db:studio`  | Prisma Studio, para inspeccionar la base.                    |
| `npm test`           | Pruebas de la lógica pura. Ver abajo.                        |
| `npm run test:ver`   | Igual, mirando archivos.                                     |

> `db:migrate` (`prisma migrate dev`) necesita crear una *shadow database* para
> calcular el diff. Contra Supabase eso a veces falla por permisos: si te pasa,
> escribí el archivo SQL a mano en `prisma/migrations/` y aplicalo con
> `db:deploy`, que es lo que hacen las dos migraciones actuales.

### Pruebas

`npm test` corre las pruebas una vez; `npm run test:ver` se queda mirando
archivos. Corren además en cada push y en cada pull request, junto con los
tipos y el linter (`.github/workflows/verificar.yml`).

Se prueba **lógica pura**: funciones que reciben datos y devuelven datos, sin
base, sin red y sin React. Es donde un error no se ve hasta que ya pasó y donde
una prueba cuesta tres líneas.

| Qué | Por qué |
| --- | ------- |
| `whatsapp` | El número normalizado es el botón de contacto de cada stand. Uno inexistente que pasa la validación no se nota hasta que un vecino le escribe a un desconocido. |
| `dinero`, `canon`, `pedidos` | Plata. Incluye el caso que nos rompió: $12.500,10 en tres cuotas de $4.166,70 daba un saldo de 1,8e-12 y el permiso figuraba VENCIDO con «$ 0» de saldo. |
| `feria-digital` | La traducción del padrón. Si se equivoca, la importación termina bien y el error aparece después, en la vidriera. |
| `refercom` | El armado de fichas desde la base del municipio. Los cruces son el punto: la vista que usan ellos le adjudica a cada emprendimiento todos los productos de su rubro. |
| `cidituc` | El `state` dentro del fragmento y la lectura del perfil: deciden si alguien entra y con qué documento. |
| `titular` | El orden de los respaldos, para que dos tablas del panel no muestren nombres distintos. |

Lo que **no** se prueba acá: pantallas, Server Actions y consultas. Eso necesita
una base y un navegador, y es otro trabajo con otro costo de mantenimiento;
mientras no exista, se verifica a mano antes de cada deploy. El `build` tampoco
está en CI: lo corre Vercel en cada deploy, que es cuando importa.

> La primera corrida encontró un error real: `PASTELERÍA ARTESANAL` caía en
> ARTESANIAS, porque la regla trataba el adjetivo «artesanal» como si fuera la
> categoría. Media feria gastronómica del padrón habría entrado en el rubro
> equivocado.

### El marketplace

Carrito, precios y pedidos están detrás de dos flags y vienen **apagados**:

| Variable | Qué habilita |
| -------- | ------------ |
| `PERMITIR_PRECIOS` | Que el feriante cargue precio y stock, y que se vean en la vidriera. |
| `PERMITIR_PEDIDOS` | El carrito, el checkout y la bandeja de pedidos del feriante. Requiere la anterior. |

Son dos y no uno porque son dos decisiones distintas: publicar un precio es
informar, tomar un pedido es intervenir en la operación.

**El municipio no cobra.** La plataforma arma el pedido, lo deja asentado y
manda al vecino a hablar por WhatsApp con quien produce; el pago y la entrega
se arreglan entre ellos. Por eso no hay medio de pago, ni comisión, ni estado
de acreditación en ningún lado, y el panel del feriante no tiene botón de
«cobrado»: el municipio no sabe si le pagaron ni tiene por qué saberlo.

Cómo funciona:

- Hay **un carrito por feriante**, no uno solo. Cada pedido se le hace a una
  persona que cobra y entrega por su cuenta; un carrito único con cosas de tres
  puestos serían tres pedidos disfrazados de una compra.
- El carrito vive en `localStorage`. No hay cuenta de comprador: pedirle
  registro a alguien que quiere dos docenas de empanadas vacía el canal.
- **Los precios no viajan en el formulario.** El navegador manda qué producto y
  cuántas unidades; el servidor busca el producto y pone el precio de la base.
  Editar el carrito desde las herramientas del navegador no cambia nada.
- La pantalla del pedido (`/pedido/<id>`) es pública por URL y por eso **no
  muestra datos de quien compró**: sólo qué se pidió, a quién y en qué estado
  está. Para mostrarle sus datos al comprador haría falta un token aleatorio en
  la URL, que es otra columna.

> Antes de prender `PERMITIR_PRECIOS` hay que actualizar
> `src/components/public/terminos-contenido.tsx`: hoy dice textualmente «La
> plataforma no publica precios» y que el municipio no interviene en la venta.
> Eso lo firma la Dirección de Relaciones Institucionales y Legales, no un deploy.

### Ingreso con CiDiTuc

[CiDiTuc](https://ciudaddigital.smt.gob.ar/) es la identidad digital del municipio.
Acá es **sólo para feriantes**: el vecino que compra no necesita cuenta, y el
carrito y el pedido no piden sesión en ningún momento.

No es OpenID Connect. No hay `client_id` ni `client_secret`: se manda a la
persona al login de Ciudad Digital (`ciudaddigital.smt.gob.ar/#/login`),
vuelve con un token en la URL y ese token se valida consultando su perfil. Si
el backend contesta el perfil, el token es bueno.

```
/auth/cidituc/ingresar   planta la cookie del state y redirige al login
/auth/cidituc/callback   verifica el state, consulta el perfil y abre la sesión
```

El token de CiDiTuc **no se guarda**: sirve para esa consulta y nada más. De
ahí en adelante la sesión es la de siempre, la de Supabase Auth — CiDiTuc no
la reemplaza, sólo prueba quién es la persona. El puente está en
`src/lib/cidituc-feriante.ts` y usa `generateLink` + `verifyOtp`, que es la
forma estándar de federar una identidad externa sin que nadie reciba un correo.

**La identidad es el documento, no el correo.** Al volver de CiDiTuc se busca
la ficha del feriante por DNI, normalizando a dígitos de los dos lados: así una
ficha del padrón importado —que existe pero nunca tuvo contraseña acá— queda
enganchada a la cuenta de su dueño la primera vez que entra. Eso es
exactamente para lo que `Vendedor.usuarioId` es opcional.

Quien entra sin ficha no es un error: es alguien que todavía no se postuló, y
va a `/registro` a completar su alta.

**El PR lo abrimos nosotros; el deploy lo hace DITEC.** El cambio va en
`src/routes/PrivateRoute.jsx` del repo
[`ditec-desarrollo/cidituc`](https://github.com/ditec-desarrollo/cidituc): la
constante del callback, la clave en `PIDEN_CLAVE_SIEMPRE` y un bloque
`else if` que devuelve el token en `auth` y el `state`. El nuestro es la rama
`feria`; el precedente, `41af364`, «SMT EstudIA entra por el login de Ciudad
Digital», es exactamente la misma forma de cambio.

Hasta el 5/11/2026 el login era el del Derivador (`ditec-desarrollo/derivador`,
en cidituc.smt.gob.ar) y FerIA estaba registrada ahí. DITEC lo borró («chau
login viejo») y el registro se fue con él: si el login vuelve a mudarse, el
alta hay que pedirla de nuevo.

Y **mergear no alcanza**: la entrada recién existe cuando ellos redespliegan,
así que hay que verificar el bundle **desplegado** (los `curl` están en
`.env.example`, al lado del flag).

La URL que hay que registrar es la del **dominio definitivo**:

```
clave:    feria
callback: https://feria.smt.gob.ar/auth/cidituc/callback
```

Cambiarla después obliga a otro deploy de ellos, así que el orden correcto es:
primero el dominio apuntando acá, después el alta en el login, y al final el
flag.

> `CIDITUC_INGRESO_HABILITADO=true` va **último**, después de ese `curl`. Antes,
> la persona entra bien a CiDiTuc y queda varada en su pantalla sin mensaje.

#### El dominio `feria.smt.gob.ar`

Apunta a la VPS desde el 13/11/2026. El dominio está cableado en tres lugares
y ninguno es el código de CiDiTuc, que redirige con rutas relativas y anda en
cualquier dominio:

| Dónde | Qué tiene |
| ----- | --------- |
| nginx de la VPS | `server_name` y el certificado; la dirección `sslip.io` de la primera etapa redirige acá |
| `NEXT_PUBLIC_APP_URL` | `https://feria.smt.gob.ar` — gobierna `metadataBase`, o sea las URLs canónicas y las de Open Graph |
| `.github/workflows/mantener-base-despierta.yml` | La variable `SITIO` del repositorio |

La guía completa, con las trampas que costaron caro en el Presupuesto
Participativo y en el Portal del Becario, está en el documento «Integrar el
login de CIDITUC» de la Dirección.

### Importar el padrón de Mi Feria Digital

[Mi Feria Digital](https://miferiadigital.smt.gob.ar/) es la otra plataforma de
ferias del municipio, con el padrón real de emprendimientos verificados por la
Dirección. El padrón está en dos lugares: un export de Firestore, que fue el
primero que se usó (867 fichas), y la base MySQL del municipio que tiene
detrás, `smt_refercom` (unas 1100). **La que manda es la base**, desde
noviembre de 2026. `db:extraer` la lee y escribe un JSON; `db:importar` lo
carga acá.

#### 1. Extraer, desde una máquina de la oficina

La base del municipio está en la red interna y el servidor de FerIA no llega,
así que se extrae desde la oficina y el archivo se copia al servidor.
`REFERCOM_HOST` y `REFERCOM_USUARIO` van en el `.env` (ver `.env.example`). La
clave se pide al correr, para que no quede escrita en ningún lado.

En PowerShell (con `npm.cmd` y no `npm`: en las máquinas donde la política
de ejecución bloquea los scripts, `npm` es un `npm.ps1` y no corre):

```powershell
$env:REFERCOM_CLAVE = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host "Clave" -AsSecureString)))
npm.cmd run db:extraer -- --contar
npm.cmd run db:extraer -- $HOME\Downloads\padron.json
$env:REFERCOM_CLAVE = $null
```

En bash:

```bash
read -rsp "Clave: " REFERCOM_CLAVE && export REFERCOM_CLAVE
npm run db:extraer -- --contar
npm run db:extraer -- ~/Descargas/padron.json
unset REFERCOM_CLAVE
```

`--contar` verifica la conexión y dice cuántos hay sin escribir nada. Con una
ruta, escribe el padrón, pero **se niega a hacerlo dentro de un repositorio**:
el archivo tiene DNI, teléfono y domicilio de unas mil personas, y este
repositorio es público. El script sólo lee; no usa nunca los permisos de
escritura que tiene la cuenta.

Una ficha por emprendimiento, no por persona: quien tiene dos emprendimientos
queda en dos fichas y, al entrar por CiDiTuc, va a poder manejar una sola.

#### 2. Importar, en el servidor

Con el archivo copiado al servidor, desde la versión desplegada:

```bash
npm run db:importar -- padron.json              # simulacro, no escribe nada
npm run db:importar -- padron.json --aplicar    # escribe
```

Al terminar, **borrá el padrón y su reporte de las dos máquinas**.

El simulacro **no necesita base**: se puede correr sobre un export para ver qué
entraría, qué se cae y cómo quedarían traducidos los rubros, antes de aplicar
ninguna migración. Deja un `padron.json.reporte.json` con el detalle de cada
ficha omitida, para devolvérselo a la Dirección y que corrija el origen.

Acepta el export en las formas en que puede llegar: un arreglo plano, un
`{ emprendedores: [...] }`, la respuesta de la API REST de Firestore
(`{ documents: [...] }`) o un objeto indexado por id.

| Opción | Qué hace |
| ------ | -------- |
| `--aplicar` | Escribe en la base. Sin esto sólo simula. |
| `--aprobar` | Las fichas entran `APROBADO` en vez de `PENDIENTE`. |
| `--con-productos` | Crea los productos del padrón, ocultos. |

Tres cosas que conviene saber antes de correrlo:

- **No publica a nadie.** Las fichas entran en `PENDIENTE`. Publicar cientos de
  fichas con nombre, teléfono y correo de personas reales en un dominio nuevo
  necesita el aviso del art. 6 de la Ley 25.326 y que los términos digan de
  dónde salieron esos datos. `--aprobar` existe para cuando esa decisión esté
  tomada por escrito.
- **No trae las imágenes.** Los logos de ellos son URLs de su Firebase Storage
  y nuestras columnas guardan rutas de nuestro bucket. Migrarlas es otro
  trabajo; el reporte dice cuántas fichas tienen logo.
- **No pisa lo que editó una persona.** Si alguien ya reclamó su ficha, la
  importación la saltea: sus datos son más nuevos que los del padrón.

Es idempotente: la ficha se identifica por `(origen, idExterno)`, así que
correrlo de nuevo actualiza en vez de duplicar.

---

## Estructura del proyecto

```
ferias-smt/
├─ prisma/
│  ├─ schema.prisma            Modelo de datos
│  ├─ migrations/
│  │  ├─ …_enable_postgis/     CREATE EXTENSION postgis en `extensions`
│  │  ├─ …_init/               Tablas, índices, GIST espacial y RLS
│  │  └─ …_quitar_precio_…/    DROP de `productos.precio`
│  ├─ seed.ts                  Buckets + usuarios + datos de ejemplo
│  └─ imagenes-seed.ts         Imágenes geométricas por rubro para el seed
├─ public/logo.png             Isologo municipal
└─ src/
   ├─ app/
   │  ├─ icon.png              Favicon (lo sirve Next automáticamente)
   │  ├─ apple-icon.png        Ícono para iOS
   │  ├─ layout.tsx            Layout raíz, tipografía y metadatos
   │  ├─ globals.css           Tokens de Tailwind v4 y utilidades
   │  ├─ (public)/             MARKET PÚBLICO
   │  ├─ (auth)/               Ingreso y registro
   │  ├─ admin/                PANEL MUNICIPAL
   │  ├─ mi-stand/             PANEL DEL FERIANTE
   │  └─ api/comprobantes/     Entrega de comprobantes con URL firmada
   ├─ actions/                 Server Actions (todas las mutaciones)
   ├─ components/
   │  ├─ ui/                   Sistema de diseño (botones, campos, tablas…)
   │  ├─ public/               Componentes del market
   │  ├─ admin/                Componentes del panel municipal
   │  ├─ auth/                 Formularios de ingreso y registro
   │  └─ vendedor/             Componentes del panel del feriante
   ├─ lib/
   │  ├─ supabase/
   │  │   ├─ servidor.ts       Cliente para Server Components y Actions
   │  │   ├─ navegador.ts      Cliente para el navegador
   │  │   ├─ admin.ts          Cliente service role (sólo servidor)
   │  │   ├─ middleware.ts     Refresco de sesión en el Edge
   │  │   └─ config.ts         Lectura de variables de entorno
   │  ├─ db.ts                 Cliente de Prisma (singleton)
   │  ├─ session.ts            Helpers de sesión y rol
   │  ├─ storage.ts            Subida y borrado en Supabase Storage
   │  ├─ media.ts              Resolución de URLs (seguro en cliente)
   │  ├─ ai.ts                 Cliente de OpenRouter (sin uso)
   │  ├─ geo.ts                Utilidades PostGIS y Google Maps
   │  ├─ canon.ts              Cálculo del estado del permiso
   │  ├─ consultas.ts          Consultas compartidas
   │  ├─ estadisticas.ts       Métricas del dashboard
   │  ├─ validations/          Esquemas Zod
   │  └─ …                     format, labels, slug, whatsapp, redes, cn
   └─ middleware.ts            Refresco de sesión y protección por rol
```

---

## Modelo de datos

```
auth.users  (Supabase Auth — credenciales)
     │ mismo UUID
     ▼
  Usuario ──1:1── Vendedor ──1:N── Producto
                     │  │
                     │  └──1:N── PagoCanon ──N:1── EdicionFeria
                     │                                  │
                     └──────1:N── Stand ────────N:1─────┘
                                                        │
                                               Feria ──1:N
```

| Modelo         | Para qué                                                     |
| -------------- | ------------------------------------------------------------ |
| `Usuario`      | Perfil de la aplicación. `id` = `auth.users.id`. Guarda nombre y rol. |
| `Vendedor`     | Perfil del feriante y su vidriera. Estado de aprobación.     |
| `Feria`        | Feria itinerante, con ubicación PostGIS.                     |
| `EdicionFeria` | Fechas concretas, estado, cantidad de stands y canon.        |
| `Stand`        | Un lugar numerado dentro de una edición, con feriante o sin él. |
| `Producto`     | Ítem del catálogo del feriante: producto o servicio, con su lugar en el catálogo (`orden`) y, en una carta, su sección. |
| `Venta`, `MovimientoStock`, `Proveedor` | «Mis libros»: lo vendido, cada cambio de stock con el número que dejó, y la agenda de proveedores. Privados. |
| `PagoCanon`    | Pago de canon de un feriante para una edición.               |
| `PropuestaSelloPropio` | Un regalo o servicio de Modo Feria, de un feriante. El tipo (regalo o servicio) sale de la modalidad; sus cambios pendientes son `CambioDelStand` de la sección `SELLO_PROPIO`. |

Restricciones que vale la pena conocer:

- `@@unique([edicionId, numero])` — no se repite el número de stand dentro de
  una edición.
- `@@unique([edicionId, vendedorId])` — un feriante ocupa como máximo un stand
  por edición. PostgreSQL permite varios `NULL` en un índice único, así que los
  stands libres no chocan entre sí.
- Al eliminar una feria caen en cascada sus ediciones, stands y pagos.
- Al rechazar a un feriante se liberan automáticamente los stands que ocupaba.

---

## Decisiones de diseño

### Autenticación: Supabase Auth con el rol en dos lugares

Las credenciales las administra Supabase en `auth.users`; el perfil de la
aplicación vive en `public.usuarios` con el mismo UUID como clave primaria.

El **rol está duplicado a propósito**:

- En `public.usuarios.rol` — es la **fuente de verdad**. Lo consultan las
  páginas y las Server Actions a través de `src/lib/session.ts`.
- En `app_metadata` del JWT — lo lee el middleware, que corre en el Edge y no
  puede usar Prisma. `app_metadata` sólo se puede escribir con la service role
  key, así que un usuario no puede ascenderse a sí mismo.

Si alguna vez divergen gana la base: el middleware es la primera barrera, no la
última. Un feriante que llegue a `/admin` pasando el middleware queda igual
frenado por `requerirAdmin()`.

El registro público usa `auth.admin.createUser` con `email_confirm: true`, es
decir **sin verificación por correo**. Es deliberado: la verificación real la
hace la Dirección de Relaciones Institucionales al aprobar la solicitud, y así el proyecto arranca
sin configurar un SMTP. Para activarla, configurá el SMTP en *Authentication →
Emails* y cambiá esa llamada por `supabase.auth.signUp`.

### RLS: habilitado y sin políticas

Supabase publica automáticamente todo el schema `public` por PostgREST, y la
anon key es pública por diseño. Si estas tablas no tuvieran RLS, cualquiera con
esa clave podría leerlas y escribirlas.

La migración habilita RLS en las siete tablas **sin definir ninguna política**,
lo que deniega todo a `anon` y `authenticated`. La aplicación no se ve afectada
porque entra por Prisma con la cadena de conexión directa, como dueña de las
tablas, y el dueño no está sujeto a RLS.

### Storage: rutas en la base, URLs armadas al vuelo

En la base se guarda la ruta del objeto con su bucket adelante
(`vendedores/8f3a….webp`), nunca la URL completa: así cambiar de proyecto de
Supabase no obliga a migrar datos.

- `src/lib/media.ts` arma las URL. Sólo usa `NEXT_PUBLIC_SUPABASE_URL`, así que
  puede importarse desde componentes de cliente.
- `src/lib/storage.ts` sube y borra archivos. Usa la service role key, así que
  es exclusivo del servidor.

Buckets: `ferias`, `vendedores` y `productos` son **públicos**;
`comprobantes` es **privado**. Los comprobantes de canon son documentación
administrativa, así que se sirven por `/api/comprobantes`, que verifica la
sesión —el personal municipal ve todos, cada feriante sólo los suyos— y recién
entonces genera una URL firmada de un minuto.

### La ubicación PostGIS

`Feria.ubicacion` es una columna `geometry(Point, 4326)` declarada en Prisma
como `Unsupported(...)`. Prisma **no puede leer ni escribir** ese tipo de
columnas, así que:

- La geometría es la fuente de verdad y se escribe por SQL crudo desde
  `src/lib/geo.ts` (`guardarUbicacion`).
- Las columnas `latitud` / `longitud` son un **espejo legible** desde Prisma. Se
  escriben en la misma sentencia `UPDATE` que la geometría, de modo que no
  pueden quedar desincronizadas.
- En Supabase PostGIS vive en el schema `extensions`, no en `public`. Por eso
  todas las referencias van calificadas (`extensions.ST_MakePoint`, …): así no
  dependemos del `search_path` que fije el pool de conexiones.
- Hoy la ubicación sólo se muestra como enlace a Google Maps. La migración ya
  crea un índice GIST y `src/lib/geo.ts` incluye `feriasCercanas()`, así que el
  mapa interactivo y las búsquedas por proximidad se pueden sumar sin tocar el
  esquema.

### El estado del permiso no se guarda: se deriva

`PagoCanon` tiene su propio estado (`PENDIENTE` / `PAGADO` / `ANULADO`), pero el
**estado del permiso** (al día / pendiente / vencido) se calcula en
`src/lib/canon.ts` comparando lo efectivamente abonado contra el canon de la
edición y su fecha de vencimiento. Así no puede quedar desactualizado y se
admiten pagos parciales sin lógica extra.

### Las imágenes del seed son generadas, no fotos

No podemos garantizar derechos de uso de fotos reales para un sitio municipal, y
dejar todo con el placeholder del degradé hacía ver el market más plano de lo
que se ve en producción. `prisma/imagenes-seed.ts` genera imágenes geométricas
—nada representacional, sin problema de licencia— y las sube a Storage.

- **Un motivo por rubro**: telar para artesanías, círculos concéntricos para
  gastronomía, cerros para productos regionales, y así con los doce. Se
  distinguen de un vistazo en la grilla del directorio.
- **Sólo la paleta institucional**, con el amarillo como realce puntual.
- **Determinista**: las variaciones salen de un hash del slug, no de
  `Math.random()`. Dos corridas del seed producen las mismas imágenes.
- **Nombres de objeto derivados del slug** y subida con `upsert`, así reejecutar
  el seed sobreescribe en lugar de acumular huérfanos en el bucket.
- Se rasteriza a WebP con `sharp` (que ya viene con Next.js). El set completo
  pesa unos 550 KB.

Cuatro feriantes quedan **a propósito sin imágenes** —los no aprobados y uno
aprobado— para que los placeholders y el avatar de iniciales sigan visibles en
la demo.

### OpenRouter

`src/lib/ai.ts` deja el cliente configurado y listo, pero **ninguna parte de la
aplicación lo usa todavía**. Se construye de forma perezosa, así que la app
arranca sin problemas con `OPENROUTER_API_KEY` vacía.

---

## Identidad visual

Los tres colores salen del isologo municipal y están definidos como tokens de
Tailwind en `src/app/globals.css`:

| Token          | Color     | Uso                                                |
| -------------- | --------- | -------------------------------------------------- |
| `municipal-500`| `#0567F2` | Primario: botones, enlaces, navegación, énfasis.   |
| `celeste-400`  | `#33ADFF` | Secundario: fondos claros, badges, degradés.       |
| `acento-400`   | `#F5D90A` | Acento puntual: destacados e indicadores.          |
| `slate-*`      | —         | Fondos, bordes y texto.                            |

Cada color tiene su escala completa de 50 a 950 (`bg-municipal-50`,
`text-celeste-900`, etc.).

**Contraste verificado (WCAG AA):**

- Blanco sobre `municipal-500` → 4.9:1 ✔
- `slate-900` sobre `acento-400` → 12.1:1 ✔
- Blanco sobre `celeste-400` → 2.4:1 ✘ — por eso el celeste **nunca** lleva
  texto blanco: se usa como fondo claro (`celeste-50`/`100`) con texto oscuro,
  en bordes, hovers y degradés.

Tipografía: **Inter** vía `next/font/google`, por su legibilidad en pantallas
chicas — la mayoría de los vecinos entra desde el celular.

### Las fotos del área pública

Todas son **imágenes generadas**.

**El hero de inicio («Ruta de ferias»)** sale de un kit de diseño y vive entero
en `public/ferias-hero/`: los dos fondos (día y noche), los tres Migue (uno por
tamaño de pantalla), el globo, los íconos de los accesos, los pines, la ruta,
los banderines y el destello. El componente es
`src/components/public/hero-ruta.tsx`, y su comentario de arriba cuenta qué se
cambió del kit y por qué. Los dos fondos son **la misma escena** con otra luz
—la de noche se hizo a partir de la de día—, así que cambiar de tema no mueve
nada. Si se reemplazan, tienen que seguir siendo un par así.

**El encabezado de `/ferias`** (`src/components/public/encabezado-ferias.tsx`)
usa los mismos dos fondos del hero de inicio, con un velo claro de día y azul
noche de noche: parejo en el celular y, desde `lg`, más denso del lado del
texto. Lleva la ruta con sus pines y `migue-mapa.webp`, un Migue con un mapa
de la ciudad generado con el modelo de imágenes a partir de una de sus poses
originales. Los filtros por categoría van adentro de la misma banda y sólo
muestran las categorías que tienen alguna feria.

**Los sellos de Modo Feria** (`public/sello-propio/`) son los de la
convocatoria, recortados en círculo sobre blanco para que se vean igual en los
dos temas. El de servicios sale del PDF de Illustrator que mandó la Dirección
(traía una marca de agua de CamScanner, que era lo único rasterizado y se
sacó al convertirlo); el de regalos, de una imagen de 425 px, hasta que llegue
su PDF.

El área pública es más cálida y visual (fotos, tarjetas, degradés); el panel
municipal es más denso y funcional (tablas, filtros, barra lateral).

---

## Despliegue a producción

### En la VPS

Desde el 29/10/2026 producción corre en una VPS con la convención de la
oficina: el usuario `feria` con su carpeta en `/srv/feria`, cada versión en
`versiones/<fecha>-<sha>`, el symlink `actual` apuntando a la que se sirve, y
pm2 en el puerto 3003 detrás de nginx. Se despliega de a uno, y en dos
mitades, con los scripts de `scripts/`:

1. **`deploy-construir.sh <sha>`** clona `main`, instala, construye, aplica
   las migraciones y prueba la versión nueva en el puerto 3013. No toca
   producción. Frena si `main` no está en ese sha, si el build falla dos
   veces o si el 3013 ya está ocupado (si no, la prueba le preguntaría a otro
   servidor: pasó del 17 al 26/11/2026).
2. **`deploy-cambiar.sh`** pasa `actual` a la versión que quedó lista,
   reinicia pm2 y espera que el 3003 responda. Si en 4 minutos no responde,
   vuelve sola a la anterior.

Los dos se copian a la VPS y corren como `feria` (`sudo -u feria`). El primero
va desprendido (`setsid nohup … > /tmp/deploy-<sha>.log 2>&1 &`), siguiendo el
log. Si hay migraciones, antes se hace un respaldo de la base con
`pg_dump -Fc`. Volver atrás es mover `actual` a la versión anterior y
reiniciar pm2: `deploy-cambiar.sh` imprime el comando exacto.

### Con Vercel y Supabase (hasta el 3/11/2026)

Checklist mínimo:

1. **Proyecto de Supabase aparte** para producción. No compartas el de
   desarrollo: el seed borra datos.
2. **Contraseñas**: cambiar las del seed. Idealmente, no correr el seed y crear
   el usuario administrador a mano (desde *Authentication → Users*, agregándole
   `{"rol": "ADMIN"}` en *App Metadata*, y la fila correspondiente en
   `public.usuarios`).
3. **Variables de entorno** en el hosting: las cinco de Supabase más
   `NEXT_PUBLIC_APP_URL` con la URL real.
4. **Site URL** en *Authentication → URL Configuration*, para que los enlaces de
   los correos apunten al dominio correcto.
5. **Migraciones**: `npm run db:deploy`.
6. **Buckets**: si no corrés el seed, creá a mano `ferias`, `vendedores` y
   `productos` como públicos, y `comprobantes` como privado.
7. **Revisá el linter de Supabase** (*Advisors → Security*) después del primer
   deploy.

#### Región de las funciones

`vercel.json` fija las funciones en `gru1` (São Paulo), que es donde está la
base. Sin eso corrían en `iad1` (Virginia) y **cada consulta cruzaba el
hemisferio dos veces**: `/api/salud` hace tres y tardaba ~0,92 s con sólo
0,03 s de conexión, o sea que casi todo el tiempo era geografía. Una ficha de
stand hace más consultas que eso.

Se verifica en la cabecera `x-vercel-id`, que trae `<entrada>::<función>`:

```bash
curl -s -D - -o /dev/null https://fer-ia.vercel.app/api/salud | grep -i x-vercel-id
```

`gru1::iad1` es el problema; `gru1::gru1` es lo que tiene que decir. Si después
de desplegar sigue diciendo `iad1`, la región está fijada en el panel de Vercel
(*Settings → Functions*) y ahí manda el panel, no el archivo.

> Si alguna vez se mueve la base a otra región, esto hay que moverlo con ella:
> un `vercel.json` desactualizado es peor que ninguno, porque parece resuelto.

---

## Problemas frecuentes

**`Can't reach database server` o `password authentication failed`**
Revisá que hayas reemplazado `[YOUR-PASSWORD]` en las dos cadenas de conexión y
que el usuario sea el del pooler (`postgres.TU_REF`, con el ref del proyecto),
no `postgres` a secas.

**`prepared statement "s0" already exists`**
Le falta `?pgbouncer=true` a `DATABASE_URL`. El pooler de transacciones no
soporta *prepared statements*.

**`type "geometry" does not exist`**
La migración de PostGIS no llegó a correr. Verificá que `DIRECT_URL` apunte al
puerto 5432 y volvé a correr `npm run db:deploy`. Si falla por permisos,
habilitá la extensión desde *Database → Extensions* buscando `postgis` (Supabase
la instala en `extensions`, que es justo lo que el código espera).

**`Bucket not found` al subir una imagen**
Faltan los buckets. Corré `npm run db:seed`, o crealos a mano en *Storage*
según el punto 6 del checklist de despliegue.

**Las imágenes no se muestran (`hostname not configured`)**
`next.config.ts` deriva el host permitido de `NEXT_PUBLIC_SUPABASE_URL` en
tiempo de compilación. Si cambiaste esa variable, reiniciá el servidor de
desarrollo o rehacé el build.

**Un usuario queda "sin perfil" al ingresar**
Existe en `auth.users` pero no en `public.usuarios`. Suele pasar si se creó el
usuario a mano desde el panel de Supabase. Agregá la fila en `public.usuarios`
con el mismo UUID, o borrá el usuario y registralo desde `/registro`.

**`The configuration property package.json#prisma is deprecated`**
Prisma 6 avisa que en la versión 7 el seed se va a configurar en un
`prisma.config.ts`. Hoy funciona igual; es sólo un aviso.

---

© Municipalidad de San Miguel de Tucumán
