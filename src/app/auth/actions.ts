"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSafeRedirectPath } from "@/lib/auth";
import {
  isValidDni,
  normalizeDni,
  resolveLoginEmail,
} from "@/lib/auth-identifiers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState = {
  error?: string;
};

export async function signIn(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const rawIdentifier = String(
    formData.get("identifier") ?? formData.get("email") ?? "",
  ).trim();
  const password = String(formData.get("password") ?? "");
  const next = getSafeRedirectPath(String(formData.get("next") ?? ""), "/");

  if (!rawIdentifier || !password) {
    return { error: "Ingresa tu número de DNI (o correo) y contraseña." };
  }

  let email = resolveLoginEmail(rawIdentifier);
  if (!rawIdentifier.includes("@")) {
    const dni = normalizeDni(rawIdentifier);
    if (isValidDni(dni)) {
      try {
        const adminClient = createAdminClient();
        const { data: matchedUser } = await adminClient
          .from("usuarios_sistema")
          .select("email")
          .eq("dni", dni)
          .maybeSingle();

        if (matchedUser?.email) {
          email = matchedUser.email;
        }
      } catch {
        // Fallback to <dni>@shalomcontrol.com if admin client is unavailable
      }
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return {
      error:
        error?.message === "Invalid login credentials"
          ? "Usuario o contraseña incorrectos."
          : (error?.message ?? "No se pudo iniciar sesión."),
    };
  }

  const { data: sysUser } = await supabase
    .from("usuarios_sistema")
    .select("activo")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (sysUser && !sysUser.activo) {
    await supabase.auth.signOut();
    return {
      error:
        "Tu cuenta está desactivada. Comunícate con Desarrollo y Aprendizaje.",
    };
  }

  revalidatePath("/", "layout");
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
