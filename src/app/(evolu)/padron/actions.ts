"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type PadronActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

export async function toggleMemoPadronAction(
  colaboradorId: string,
  field: "tiene_memo_grave" | "tiene_memo_leve_6m",
  nextValue: boolean,
): Promise<PadronActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { ok: false, error: "Sesión expirada. Vuelve a iniciar sesión." };
    }

    const { data: sysUser } = await supabase
      .from("usuarios_sistema")
      .select("rol, activo")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (
      !sysUser ||
      !sysUser.activo ||
      (sysUser.rol !== "admin" && sysUser.rol !== "desarrollador")
    ) {
      return {
        ok: false,
        error:
          "Solo Administrador o Equipo D&A pueden actualizar indicadores disciplinarios.",
      };
    }

    const payload =
      field === "tiene_memo_grave"
        ? { tiene_memo_grave: nextValue }
        : { tiene_memo_leve_6m: nextValue };

    const { error: updateError } = await supabase
      .from("padron_colaboradores")
      .update(payload)
      .eq("id", colaboradorId);

    if (updateError) {
      return { ok: false, error: updateError.message };
    }

    revalidatePath("/padron");
    return {
      ok: true,
      message:
        field === "tiene_memo_grave"
          ? `Memorándum grave ${nextValue ? "activado" : "retirado"}.`
          : `Memorándum leve (<6m) ${nextValue ? "activado" : "retirado"}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el indicador disciplinario.",
    };
  }
}
