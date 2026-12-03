/*
  Los recorridos guiados: Migue le muestra al feriante y a la administración
  para qué sirve cada parte de su panel.

  Hay uno por sección, cortos, en vez de uno solo que lo cuente todo: uno de
  cuarenta pasos nadie lo termina. La bienvenida es el mapa general y arranca
  la primera vez que se entra al panel; los demás, la primera vez que se entra
  a su sección. Todos se pueden saltear y volver a ver desde «Ayuda».

  Cada paso señala un elemento por su atributo `data-recorrido`. Si en esa
  pantalla no está —un feriante sin productos, una sección que el teléfono
  esconde—, el paso se saltea solo. Una prueba revisa que cada objetivo de acá
  exista en algún componente (ver `recorridos.test.ts`).

  Qué vio cada cuenta se guarda en `usuarios.recorridosVistos`.
*/

import { HAY_CUPOS_PRESENCIALES } from "@/lib/cupos";

export type RolDeRecorrido = "feriante" | "admin";

export interface PasoDeRecorrido {
  /**
   * El `data-recorrido` del elemento a señalar. Con varios, el primero que se
   * vea: el mismo botón puede estar en un lugar en la computadora y en otro en
   * el celular. Sin objetivo, el globo va en el medio de la pantalla.
   */
  objetivo?: string | readonly string[];
  titulo: string;
  /** Lo que va entre `**` sale en negrita. */
  texto: string;
  /** Sólo con el alta aprobada, o sólo mientras no lo está. */
  alta?: "con" | "sin";
}

export interface Recorrido {
  id: string;
  rol: RolDeRecorrido;
  /** Dónde corre. Un `*` vale por cualquier tramo: `/admin/ediciones/*`. */
  ruta: string;
  /** Cómo aparece en «Ayuda». */
  titulo: string;
  descripcion: string;
  /** Las pantallas que muestra no existen antes de que aprueben el alta. */
  soloConAlta?: boolean;
  /** La bienvenida ofrece «No mostrar más» además de «Saltear». */
  bienvenida?: boolean;
  /** Al terminar, ofrece seguir con otro recorrido de la misma pantalla. */
  siguiente?: { id: string; texto: string };
  /** Al terminar, ofrece ir a hacerlo. */
  final?: { texto: string; href: string };
  pasos: readonly PasoDeRecorrido[];
}

/** Con esto en la lista, la cuenta dijo «No mostrar más». */
export const NO_MOSTRAR_MAS = "*";

export const RECORRIDOS: readonly Recorrido[] = [
  // ---------------------------------------------------------------- Feriante
  {
    id: "bienvenida",
    rol: "feriante",
    ruta: "/mi-stand",
    titulo: "Bienvenida al panel",
    descripcion: "Qué hay en cada sección y dónde pedir ayuda.",
    bienvenida: true,
    siguiente: { id: "mi-stand", texto: "Seguir con mi stand" },
    pasos: [
      {
        titulo: "{saludo} Soy Migue",
        texto:
          "En unos pasos cortos te muestro tu panel y para qué sirve cada parte.",
      },
      {
        objetivo: "pestanias-feriante",
        titulo: "Tus secciones",
        texto:
          "Arriba están las secciones de tu panel: tocás una y vas directo. Te cuento qué hay en cada una.",
      },
      {
        objetivo: "pestania-mi-stand",
        alta: "con",
        titulo: "Mi stand",
        texto:
          "Tu **vidriera online**, tal como la ven los vecinos. Desde acá cambiás las fotos y los datos, y cargás tus productos.",
      },
      {
        objetivo: "pestania-mi-stand",
        alta: "sin",
        titulo: "Mi stand",
        texto:
          "Acá ves **cómo va tu alta**. Cuando la aprueben, desde acá vas a armar tu vidriera online y cargar tus productos.",
      },
      {
        objetivo: "pestania-compartir",
        titulo: "Compartir",
        texto:
          "Arma una **imagen con tus productos** para mandar por WhatsApp o subir a Instagram, y te da ideas para publicar.",
      },
      {
        objetivo: "pestania-ferias",
        titulo: "Mis ferias",
        texto: HAY_CUPOS_PRESENCIALES
          ? "Para **anotarte en las próximas ferias presenciales** y ver tu número de stand. Son opcionales: tu stand online funciona igual."
          : "Las **próximas fechas de feria** y, si la Dirección te asigna un lugar, tu número de stand.",
      },
      {
        objetivo: "pestania-modo-feria",
        titulo: "Modo Feria",
        texto:
          "Para ofrecer **regalos y servicios a empresas** e instituciones, con tu sello: cajas, combos, catering, tu food truck.",
      },
      {
        objetivo: "pestania-costos",
        titulo: "Precios y costos",
        texto:
          "Te ayuda a calcular **a cuánto vender** cada cosa sin perder plata. Es privado: no lo ve nadie más.",
      },
      {
        objetivo: "estado-alta",
        titulo: "Cómo está tu alta",
        texto:
          "Este cartel te dice si tu alta está **pendiente**, **aprobada** —tu stand está publicado— o **rechazada**.",
      },
      {
        objetivo: "ver-mi-stand",
        alta: "con",
        titulo: "Ver mi stand",
        texto:
          "Abre tu stand **como lo ve cualquier vecino**, para que veas cómo quedó.",
      },
      {
        objetivo: "migue",
        titulo: "Preguntame lo que quieras",
        texto:
          "Si te trabás con algo, tocame acá: cómo cargar un producto, qué poner en la descripción, a cuánto vender. **Estoy siempre en esta esquina.**",
      },
      {
        objetivo: "ayuda",
        titulo: "¿Lo querés ver de nuevo?",
        texto:
          "En **Ayuda**, el signo de pregunta, están esta recorrida y la de cada sección. Las podés repetir cuando quieras.",
      },
    ],
  },
  {
    id: "mi-stand",
    rol: "feriante",
    ruta: "/mi-stand",
    titulo: "Mi stand",
    descripcion: "Cambiar las fotos y los datos, y cargar productos.",
    soloConAlta: true,
    final: { texto: "Cargar un producto", href: "/mi-stand/productos/nuevo" },
    pasos: [
      {
        titulo: "Tu stand, como lo ven los vecinos",
        texto:
          "Esta es tu vidriera. Cada parte tiene un **lápiz** o una **cámara** para cambiarla ahí mismo.",
      },
      {
        objetivo: "editar-portada",
        titulo: "La portada",
        texto:
          "La foto grande de arriba. Poné una que muestre lo tuyo: tus productos, tu puesto o tu taller. Queda mejor **apaisada**, más ancha que alta.",
      },
      {
        objetivo: "editar-logo",
        titulo: "Tu logo",
        texto:
          "Con esta cámara cambiás tu logo. Si no tenés, se muestra la inicial de tu emprendimiento.",
      },
      {
        objetivo: "editar-identidad",
        titulo: "Nombre y rubro",
        texto:
          "Con el lápiz cambiás el **nombre** de tu emprendimiento y el **rubro**, que es lo que usan los vecinos para encontrarte.",
      },
      {
        objetivo: "editar-descripcion",
        titulo: "La descripción",
        texto:
          "Contá quién sos, qué hacés y qué te hace distinto. Si no sabés cómo arrancar, **la IA te ayuda a escribirla**.",
      },
      {
        objetivo: "editar-contacto",
        titulo: "Tu contacto",
        texto:
          "WhatsApp, teléfono y redes. **Es por donde te escriben los vecinos**, así que fijate que estén bien.",
      },
      {
        objetivo: "agregar-producto",
        titulo: "Tus productos",
        texto:
          "Con **Agregar producto** cargás uno con foto y descripción. Si tenés muchos, abajo podés **subir varias fotos de una vez** y completarlas después.",
      },
      {
        titulo: "Todo pasa por revisión",
        texto:
          "Lo que cambies o cargues **lo revisa la Dirección de Relaciones Institucionales** antes de publicarse. Mientras tanto, los vecinos ven la versión anterior, y vos, un cartel en esa parte. Si algo no se aprueba, el cartel te dice por qué.",
      },
      {
        objetivo: "interes",
        titulo: "Cuánto miran tu vidriera",
        texto:
          "Acá vas a ver **cuántos vecinos visitan tu stand** y cuántos te escriben.",
      },
    ],
  },
  {
    id: "producto-nuevo",
    rol: "feriante",
    ruta: "/mi-stand/productos/nuevo",
    titulo: "Cargar un producto",
    descripcion: "Los cuatro pasos, y cómo mandarlo a revisión.",
    soloConAlta: true,
    pasos: [
      {
        titulo: "Cargar un producto",
        texto:
          "Son **cuatro pasos**, y se guarda solo como borrador mientras lo armás: si te tenés que ir, lo seguís después.",
      },
      {
        objetivo: "producto-nombre",
        titulo: "1. El nombre",
        texto:
          "Corto y claro, como lo buscaría un vecino: «Alfajores de maicena x 12», «Mate de calabaza».",
      },
      {
        objetivo: "producto-fotos",
        titulo: "2. Las fotos",
        texto:
          "Sacala con el celular o elegila de la galería; podés poner varias. Con **Mejorar imagen con IA** te armo una versión con mejor luz y fondo, y elegís con cuál te quedás.",
      },
      {
        objetivo: "producto-descripcion",
        titulo: "3. La descripción",
        texto:
          "Materiales, medidas, cuánto tardás en hacerlo. Si te trabás, **pedile ayuda a la IA**. Si viene en varios talles, colores o sabores, abajo está **Agregar variantes**.",
      },
      {
        objetivo: "producto-cantidad",
        titulo: "4. Cantidad y precio",
        texto:
          "Los dos son **opcionales**. Si trabajás a pedido, dejá la cantidad vacía; si preferís arreglar el precio por WhatsApp, también.",
      },
      {
        objetivo: "producto-enviar",
        titulo: "Enviar a revisión",
        texto:
          "Cuando esté listo, tocá **Enviar a revisión**. Lo vas a ver publicado en tu stand apenas lo aprueben.",
      },
    ],
  },
  {
    id: "borradores",
    rol: "feriante",
    ruta: "/mi-stand/productos/borradores",
    titulo: "Varias fotos de una vez",
    descripcion: "Cargar el catálogo de una sentada.",
    soloConAlta: true,
    pasos: [
      {
        objetivo: "borradores-subir",
        titulo: "Todas las fotos juntas",
        texto:
          "Elegí varias fotos a la vez, o sacalas de a una con el celular: **cada una se vuelve un producto en borrador**. Sirve para cargar todo el catálogo de una sentada.",
      },
      {
        objetivo: "borradores-lista",
        titulo: "Completalos",
        texto:
          "El nombre sale del archivo de la foto o, si no dice qué es, lo propone Migue mirándola. Revisalo, sumale una descripción y, cuando estén listos, **mandalos a revisión**.",
      },
    ],
  },
  {
    id: "compartir",
    rol: "feriante",
    ruta: "/mi-stand/compartir",
    titulo: "Compartir",
    descripcion: "La imagen del catálogo, la publicidad con IA y el link.",
    soloConAlta: true,
    pasos: [
      {
        objetivo: "compartir-herramientas",
        titulo: "Las herramientas",
        texto:
          "**Catálogo** arma una imagen con tus fotos tal cual. **Mi QR** te da el QR de tu stand para el puesto, en un cartel o solo. **Publicidad con IA** arma una imagen publicitaria a partir de tus productos. Si vendés comida, **Carta para imprimir** arma tu carta en PDF para imprimirla y doblarla.",
      },
      {
        objetivo: "compartir-elegir",
        titulo: "Elegí qué mostrar",
        texto:
          "Tocá los productos que van en la imagen. El precio es opcional.",
      },
      {
        objetivo: "compartir-formato",
        titulo: "El formato",
        texto:
          "**Publicación** para mandar por chat o subir al feed de Instagram; **Estado o historia** para los estados de WhatsApp y las historias.",
      },
      {
        objetivo: "compartir-vista",
        titulo: "Así va a salir",
        texto:
          "Con **Compartir la imagen** la mandás directo por WhatsApp o Instagram. Con **Descargar** la guardás en el teléfono.",
      },
      {
        objetivo: "compartir-link",
        titulo: "El link de tu stand",
        texto:
          "Pegalo en tu perfil de Instagram o en tus mensajes: lleva directo a tu vidriera.",
      },
      {
        objetivo: "compartir-migue",
        titulo: "Ideas para publicar",
        texto:
          "Si no sabés qué publicar o cuándo, tocá una de estas preguntas y **te armo ideas** al toque.",
      },
    ],
  },
  {
    id: "mis-ferias",
    rol: "feriante",
    ruta: "/mi-stand/ferias",
    titulo: "Mis ferias",
    descripcion: HAY_CUPOS_PRESENCIALES
      ? "Anotarte en las próximas ferias y ver tu stand."
      : "Las próximas ferias y tu stand.",
    soloConAlta: true,
    pasos: [
      {
        objetivo: "ferias-proximas",
        titulo: "Las próximas ferias",
        texto: HAY_CUPOS_PRESENCIALES
          ? "Acá aparecen **las próximas fechas de feria**, con el día, el horario y el lugar. Podés anotarte en cualquiera."
          : "Acá aparecen **las próximas fechas de feria**, con el día, el horario y el lugar. Los lugares los asigna la Dirección y, cuando te da uno, acá ves **tu número de stand**.",
      },
      // Sin cupos no hay «Anotarme» (ver `cupos.ts`), y el paso que lo
      // explica se va con el botón.
      ...(HAY_CUPOS_PRESENCIALES
        ? [
            {
              objetivo: "ferias-anotarme",
              titulo: "Anotarte",
              texto:
                "Tocá **Anotarme** en la que quieras. La Dirección elige entre los anotados y, cuando te da lugar, acá ves **tu número de stand**.",
            },
          ]
        : []),
    ],
  },
  {
    id: "modo-feria",
    rol: "feriante",
    ruta: "/mi-stand/modo-feria",
    titulo: "Modo Feria",
    descripcion: "Regalos y servicios con tu sello para empresas.",
    soloConAlta: true,
    pasos: [
      {
        titulo: "Modo Feria",
        texto:
          "Es una vidriera aparte, **para empresas e instituciones** que buscan regalos o servicios: cajas navideñas, combos, catering, tu food truck.",
      },
      {
        objetivo: ["modo-feria-nueva", "modo-feria-primera"],
        titulo: "Sumá una propuesta",
        texto:
          "Contás qué ofrecés, con una foto, un precio orientativo y **para cuántas personas** podés preparar.",
      },
      {
        objetivo: "modo-feria-lista",
        titulo: "Tus propuestas",
        texto:
          "Quedan acá, con un cartel que te dice si están en revisión, publicadas o si hay que corregir algo.",
      },
    ],
  },
  {
    id: "costos",
    rol: "feriante",
    ruta: "/mi-stand/costos",
    titulo: "Precios y costos",
    descripcion: "Calcular a cuánto vender sin perder plata.",
    pasos: [
      {
        objetivo: "costos-migue",
        titulo: "Calcular con Migue",
        texto:
          "La forma más fácil: te hago **unas preguntas de a una** —qué usás, cuánto pagaste, cuánto tardás— y te digo a cuánto venderlo.",
      },
      {
        objetivo: ["costos-nueva", "costos-primera"],
        titulo: "Una ficha de costos",
        texto:
          "Anotás la materia prima, el tiempo que te lleva y cuánto querés ganar, y **te sale el precio**.",
      },
      {
        objetivo: "costos-fichas",
        titulo: "Tus fichas",
        texto:
          "Cada cálculo queda guardado con su **precio sugerido**. Cuando suba lo que comprás, entrás y lo actualizás.",
      },
    ],
  },

  // ----------------------------------------------------------- Administración
  {
    id: "bienvenida-admin",
    rol: "admin",
    ruta: "/admin",
    titulo: "Bienvenida al panel",
    descripcion: "El menú, Migue y dónde pedir ayuda.",
    bienvenida: true,
    siguiente: {
      id: "admin-estadisticas",
      texto: "Seguir con las estadísticas",
    },
    pasos: [
      {
        titulo: "¡Hola! Soy Migue",
        texto:
          "En unos pasos cortos te muestro el panel municipal y para qué sirve cada sección.",
      },
      {
        objetivo: ["admin-menu", "admin-menu-movil"],
        titulo: "Las secciones",
        texto:
          "Desde el menú vas a cada sección. Un número amarillo al lado de una te avisa **cuántas cosas esperan respuesta**.",
      },
      {
        objetivo: "ver-market",
        titulo: "Ver el market",
        texto:
          "Abre el sitio público en otra pestaña, **como lo ve un vecino**.",
      },
      {
        objetivo: "migue",
        titulo: "Preguntame",
        texto:
          "Tocame acá y preguntame lo que necesites: cuántos feriantes hay en una feria, quién tiene cambios esperando, dónde está un emprendimiento. **Consulto la base en el momento.**",
      },
      {
        objetivo: "ayuda",
        titulo: "¿Lo querés ver de nuevo?",
        texto:
          "En **Ayuda**, el signo de pregunta, están esta recorrida y la de cada sección. Las podés repetir cuando quieras.",
      },
    ],
  },
  {
    id: "admin-estadisticas",
    rol: "admin",
    ruta: "/admin",
    titulo: "Estadísticas",
    descripcion: "Cómo viene la plataforma y qué queda por hacer.",
    pasos: [
      {
        objetivo: "admin-metricas",
        titulo: "Los números de hoy",
        texto:
          "**Feriantes activos**, el **padrón** que falta reclamar, lo **pendiente** y el **interés de los vecinos**. Tocá cualquier número para ver la lista.",
      },
      {
        objetivo: "admin-graficos",
        titulo: "Próximas fechas",
        texto:
          "Cada fecha que viene, con sus stands asignados y los anotados. **Asignar stands** te lleva a la grilla.",
      },
      {
        objetivo: "admin-mas-mirados",
        titulo: "Los más mirados",
        texto:
          "Los stands que más abrieron los vecinos en el último mes, con sus **consultas por WhatsApp**.",
      },
    ],
  },
  {
    // Cambió de nombre con el panel nuevo de ferias (pedido del 3/12/2026),
    // para que quien ya vio el anterior vea éste una vez.
    id: "admin-ferias-fechas",
    rol: "admin",
    ruta: "/admin/ferias",
    titulo: "Ferias",
    descripcion: "Las ferias, sus fechas y lo que falta hacer.",
    pasos: [
      {
        objetivo: "admin-para-hacer",
        titulo: "Para hacer",
        texto:
          "Lo que está esperando: **anotados sin stand** y fechas que **no se ven en el sitio**. Cada cosa tiene su botón.",
      },
      {
        objetivo: "admin-feria",
        titulo: "Cada feria",
        texto:
          "Dice cuándo es la **próxima fecha** y cuántos stands hay asignados. Tocala para ver sus fechas y **asignar los stands**.",
      },
      {
        objetivo: "admin-cargar-fecha",
        titulo: "Cargar fecha",
        texto:
          "Los días, el horario y la cantidad de stands. **Así aparece en el inicio** y en la página de la feria.",
      },
      {
        objetivo: "admin-nueva-feria",
        titulo: "Nueva feria",
        texto: "Para sumar una feria que todavía no está en la lista.",
      },
    ],
  },
  {
    id: "admin-edicion",
    rol: "admin",
    ruta: "/admin/ediciones/*",
    titulo: "Una fecha",
    descripcion: "La grilla de stands de una fecha.",
    pasos: [
      {
        objetivo: "admin-grilla-stands",
        titulo: "La grilla de stands",
        texto:
          "Cada cuadrito es un stand de esta fecha. Cuando asignás uno, el feriante lo ve en **Mis ferias** con su número.",
      },
      {
        objetivo: "admin-ocupacion",
        titulo: "Ocupación",
        texto: "Cuántos stands quedan libres en esta fecha.",
      },
      {
        objetivo: "admin-copiar-stands",
        titulo: "Copiar de otra fecha",
        texto:
          "Si van los mismos feriantes que otra fecha de la feria, **copiá sus stands** en vez de asignarlos de nuevo. Sólo ocupa los stands libres.",
      },
      {
        objetivo: "admin-anotados",
        titulo: "Anotados",
        texto:
          "Los feriantes que **se anotaron para esta fecha** desde Mis ferias. Al tocar un stand para asignarlo, aparecen primero.",
      },
      {
        objetivo: "admin-editar-edicion",
        titulo: "Editar la fecha",
        texto:
          "Para cambiar los días, el horario, los stands o si se ve en el sitio.",
      },
    ],
  },
  {
    id: "admin-postulaciones",
    rol: "admin",
    ruta: "/admin/postulaciones",
    titulo: "Postulaciones",
    descripcion: "Las altas nuevas y los pedidos para estar en una feria.",
    pasos: [
      {
        objetivo: "admin-postulaciones-filtros",
        titulo: "Dos tipos de pedido",
        texto:
          "Filtrá entre **altas** de emprendimientos nuevos y **pedidos para estar en una feria** presencial.",
      },
      {
        objetivo: "admin-altas",
        titulo: "Altas",
        texto:
          "Emprendimientos que se registraron y esperan respuesta. **Al aprobarlos, su stand se publica** en el sitio.",
      },
      {
        objetivo: "admin-pedidos-feria",
        titulo: "Pedidos de feria",
        texto:
          "Feriantes ya aprobados que quieren estar en una feria. Aceptarlos los habilita; **el número de stand se asigna después**, en cada fecha.",
      },
    ],
  },
  {
    id: "admin-revisiones",
    rol: "admin",
    ruta: "/admin/revisiones",
    titulo: "Revisiones",
    descripcion: "Aprobar o rechazar lo que cambian los feriantes.",
    pasos: [
      {
        objetivo: "admin-revisiones-filtros",
        titulo: "Qué hay para revisar",
        texto:
          "Fotos, descripciones, contactos, productos y propuestas de Modo Feria. Filtrá **por tipo de cambio o por feria**.",
      },
      {
        objetivo: "admin-revisiones-lista",
        titulo: "Agrupado por feriante",
        texto:
          "Cada cambio muestra **lo que hay ahora y lo que propone** el feriante, uno al lado del otro.",
      },
      {
        objetivo: "admin-revision-acciones",
        titulo: "Aprobar o rechazar",
        texto:
          "**Aprobar y publicar** lo pone en el sitio al instante. **Rechazar** te pide que escribas el motivo.",
      },
    ],
  },
  {
    id: "admin-feriantes",
    rol: "admin",
    ruta: "/admin/feriantes",
    titulo: "Feriantes",
    descripcion: "Buscar un emprendimiento y ver su ficha.",
    pasos: [
      {
        objetivo: "admin-feriantes-buscar",
        titulo: "Buscar",
        texto:
          "Por **nombre del emprendimiento o de quien lo lleva**, y si querés, sólo dentro de una feria.",
      },
      {
        objetivo: "admin-feriantes-filtros",
        titulo: "Filtrar por estado",
        texto:
          "**Padrón sin reclamar** son las fichas que vinieron de Feria Digital y cuyo dueño todavía no entró con su CiDiTuc.",
      },
      {
        objetivo: "admin-feriantes-tabla",
        titulo: "La lista",
        texto: "Tocá un emprendimiento para ver **su ficha completa**.",
      },
    ],
  },
  {
    id: "admin-modo-feria",
    rol: "admin",
    ruta: "/admin/modo-feria",
    titulo: "Modo Feria",
    descripcion: "Las propuestas para empresas e instituciones.",
    pasos: [
      {
        objetivo: ["admin-modo-feria-nueva", "admin-modo-feria-primera"],
        titulo: "Cargar una propuesta",
        texto: "Con **Nueva propuesta** cargás una en nombre de un feriante.",
      },
      {
        objetivo: "admin-modo-feria-lista",
        titulo: "Las propuestas",
        texto:
          "Todas, con su estado. Las que esperan aprobación las encontrás en **Revisiones**.",
      },
    ],
  },
];

/** Si es el nombre de un recorrido que existe (o el de «No mostrar más»). */
export function esMarcaDeRecorrido(valor: string): boolean {
  return (
    valor === NO_MOSTRAR_MAS ||
    RECORRIDOS.some((recorrido) => recorrido.id === valor)
  );
}

/**
 * Los recorridos de una cuenta, ya listos para mostrar: sólo los de su rol, sin
 * los pasos que no le tocan según su alta y con el saludo puesto.
 */
export function recorridosPara({
  rol,
  conAlta,
  nombre,
}: {
  rol: RolDeRecorrido;
  /** El feriante tiene el alta aprobada. En la administración, siempre. */
  conAlta: boolean;
  /** Nombre de pila para el saludo, si se sabe. */
  nombre?: string | null;
}): Recorrido[] {
  const saludo = nombre ? `¡Hola, ${nombre}!` : "¡Hola!";

  const propios = RECORRIDOS.filter(
    (recorrido) => recorrido.rol === rol && (conAlta || !recorrido.soloConAlta),
  );
  const ids = new Set(propios.map((recorrido) => recorrido.id));

  return propios.map((recorrido) => ({
    ...recorrido,
    siguiente:
      recorrido.siguiente && ids.has(recorrido.siguiente.id)
        ? recorrido.siguiente
        : undefined,
    pasos: recorrido.pasos
      .filter((paso) => !paso.alta || (paso.alta === "con") === conAlta)
      .map((paso) => ({
        ...paso,
        titulo: paso.titulo.replace("{saludo}", saludo),
      })),
  }));
}

/** Si la ruta de la página es la del recorrido. */
export function coincideLaRuta(patron: string, ruta: string): boolean {
  const esperado = patron.split("/");
  const real = ruta.replace(/\/+$/, "").split("/");
  if (esperado.length !== real.length) return false;
  return esperado.every(
    (tramo, indice) => tramo === "*" || tramo === real[indice],
  );
}

/** El recorrido que arranca solo en esta página, si hay alguno sin ver. */
export function recorridoQueArranca(
  recorridos: readonly Recorrido[],
  ruta: string,
  vistos: readonly string[],
): Recorrido | null {
  if (vistos.includes(NO_MOSTRAR_MAS)) return null;
  return (
    recorridos.find(
      (recorrido) =>
        coincideLaRuta(recorrido.ruta, ruta) && !vistos.includes(recorrido.id),
    ) ?? null
  );
}

/** El texto partido en tramos comunes y en negrita (lo que va entre `**`). */
export function tramosDelTexto(
  texto: string,
): Array<{ texto: string; negrita: boolean }> {
  return texto
    .split(/\*\*(.+?)\*\*/)
    .map((tramo, indice) => ({ texto: tramo, negrita: indice % 2 === 1 }))
    .filter((tramo) => tramo.texto !== "");
}

/** Los objetivos de un paso, siempre como lista. */
export function objetivosDelPaso(paso: PasoDeRecorrido): readonly string[] {
  if (!paso.objetivo) return [];
  return typeof paso.objetivo === "string" ? [paso.objetivo] : paso.objetivo;
}
