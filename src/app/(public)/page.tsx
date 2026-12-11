import { AgendaDeLaPortada } from "@/components/public/agenda-portada";
import { HeroFerias } from "@/components/public/hero-ferias";
import { SeccionFeriante } from "@/components/public/seccion-feriante";
import { SeccionRubros } from "@/components/public/seccion-rubros";
import { SeccionSelloPropio } from "@/components/public/seccion-sello-propio";
import { hayIAConfigurada } from "@/lib/ai";
import { EDICIONES_PUBLICAS, FERIANTES_VISIBLES } from "@/lib/consultas";
import { ultimasPropuestas } from "@/lib/consultas-sello-propio";
import { prisma } from "@/lib/db";
import { hoyEnZona } from "@/lib/format";
import { agendaDeLaPortada, DIAS_DE_AGENDA } from "@/lib/horarios";

export const metadata = {
  title: "Ferias Municipales — San Miguel de Tucumán",
  description:
    "Conocé las ferias de artesanos, emprendedores y gastronómicas de la ciudad. Recorré los stands online y contactá a cada feriante por WhatsApp.",
};

export default async function PaginaInicio() {
  const hoy = hoyEnZona();
  const hasta = new Date(hoy.getTime() + DIAS_DE_AGENDA * 24 * 60 * 60 * 1000);

  const [proximas, porRubro, propuestas] = await Promise.all([
    // Las que todavía no terminaron y empiezan dentro de los próximos
    // DIAS_DE_AGENDA días: de ahí salen las tarjetas de la agenda.
    prisma.edicionFeria.findMany({
      where: {
        ...EDICIONES_PUBLICAS,
        fechaInicio: { lte: hasta },
        fechaFin: { gte: hoy },
        feria: { activa: true },
      },
      orderBy: { fechaInicio: "asc" },
      select: {
        id: true,
        fechaInicio: true,
        fechaFin: true,
        diasSemana: true,
        horaApertura: true,
        horaCierre: true,
        horario: true,
        lugar: true,
        feria: {
          select: {
            nombre: true,
            slug: true,
            direccion: true,
            categoria: true,
            imagen: true,
            latitud: true,
            longitud: true,
          },
        },
      },
    }),
    prisma.vendedor.groupBy({
      by: ["rubro"],
      where: FERIANTES_VISIBLES,
      _count: true,
      orderBy: { _count: { rubro: "desc" } },
      take: 4,
    }),
    ultimasPropuestas(3),
  ]);

  // Una tarjeta por edición, de hoy en adelante: lo que queda de esta semana
  // o, si ya no queda nada, las próximas. Un fin de semana es una tarjeta.
  const {
    deEstaSemana,
    tarjetas: agenda,
    semana,
  } = agendaDeLaPortada(hoy, proximas, 4);

  return (
    <>
      <HeroFerias />

      {/* ----------------------- Ferias de la semana o próximas ------------- */}
      <AgendaDeLaPortada
        hoy={hoy}
        deEstaSemana={deEstaSemana}
        tarjetas={agenda}
        semana={semana}
      />

      {/* ------------------------------ Modo Feria -------------------------- */}
      {propuestas.length > 0 && <SeccionSelloPropio propuestas={propuestas} />}

      {/* --------------------------- Qué vas a encontrar -------------------- */}
      <SeccionRubros rubros={porRubro} conMigue={hayIAConfigurada()} />

      {/* --------------------------- Ser feriante --------------------------- */}
      <SeccionFeriante />
    </>
  );
}
