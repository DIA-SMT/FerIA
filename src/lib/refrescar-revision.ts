import { revalidatePath } from "next/cache";

/**
 * Lo que hay que refrescar cuando se aprueba, se rechaza o se baja un cambio
 * del stand: la bandeja, el panel (sus contadores), lo del feriante y las
 * páginas públicas donde se ve. Lo usan las acciones del panel y Migue cuando
 * publica solo.
 */
export function refrescarLoRevisado(slugs: string[]): void {
  revalidatePath("/admin/revisiones");
  revalidatePath("/admin", "layout");
  revalidatePath("/mi-stand");
  revalidatePath("/stands");
  revalidatePath("/");
  // Una propuesta de Modo Feria aprobada aparece en sus páginas.
  revalidatePath("/modo-feria", "layout");
  for (const slug of slugs) revalidatePath(`/stands/${slug}`);
}
