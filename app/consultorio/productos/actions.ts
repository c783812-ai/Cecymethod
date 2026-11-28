"use server";
import { revalidatePath } from "next/cache";
import { requireNutri } from "@/lib/auth";

export async function marcarAgregado(codigo: string, agregado: boolean) {
  const { sb } = await requireNutri();
  await sb.from("productos_buenos").update({ agregado }).eq("codigo", codigo);
  revalidatePath("/consultorio/productos");
}
