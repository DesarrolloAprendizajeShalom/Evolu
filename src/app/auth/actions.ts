"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSafeRedirectPath } from "@/lib/auth";
import {
  dniToInternalEmail,
  isValidDni,
  normalizeDni,
  resolveLoginEmail,
} from "@/lib/auth-identifiers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState = {
  error?: string;
};

const GENERIC_LOGIN_ERROR = "Usuario o contraseña incorrectos.";

export async function signIn(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const rawIdentifier = String(
    formData.get("identifier") ?? formData.get("email") ?? "",
  ).trim();
  const password = String(formData.get("password") ?? "").trim();
  const next = getSafeRedirectPath(String(formData.get("next") ?? ""), "/");

  if (!rawIdentifier || !password) {
    return {
      error: "Ingresa tu número de DNI / CE (o correo) y contraseña.",
    };
  }

  let email = resolveLoginEmail(rawIdentifier);

  if (!rawIdentifier.includes("@")) {
    const doc = normalizeDni(rawIdentifier);
    if (!isValidDni(doc)) {
      return {
        error: GENERIC_LOGIN_ERROR,
      };
    }

    try {
      const adminClient = createAdminClient();
      const internalCandidateEmail = dniToInternalEmail(doc);

      const [{ data: matchedUser }, { data: matchedPadron }] =
        await Promise.all([
          adminClient
            .from("usuarios_sistema")
            .select("id, auth_user_id, dni, email, rol, activo")
            .eq("dni", doc)
            .maybeSingle(),
          adminClient
            .from("padron_colaboradores")
            .select(
              "id, dni, nombres_apellidos, agencia_sede, status_erp, activo_erp, usuario_id",
            )
            .eq("dni", doc)
            .maybeSingle(),
        ]);

      let resolvedUser = matchedUser;
      if (!resolvedUser) {
        const { data: userByEmail } = await adminClient
          .from("usuarios_sistema")
          .select("id, auth_user_id, dni, email, rol, activo")
          .eq("email", internalCandidateEmail)
          .maybeSingle();
        resolvedUser = userByEmail;
      }

      if (resolvedUser) {
        email = resolvedUser.email;

        // Evitar enumeración de cuentas desactivadas o status ERP antes de verificar contraseña
        if (
          !resolvedUser.activo ||
          (resolvedUser.rol !== "admin" &&
            matchedPadron &&
            !matchedPadron.activo_erp)
        ) {
          return { error: GENERIC_LOGIN_ERROR };
        }

        if (matchedPadron && !matchedPadron.usuario_id) {
          await adminClient
            .from("padron_colaboradores")
            .update({ usuario_id: resolvedUser.id })
            .eq("id", matchedPadron.id);
        }
      } else if (matchedPadron) {
        const docPasswordMatches =
          password === matchedPadron.dni ||
          normalizeDni(password) === matchedPadron.dni;

        if (!docPasswordMatches || !matchedPadron.activo_erp) {
          return { error: GENERIC_LOGIN_ERROR };
        }

        const { data: authCreated, error: authCreateError } =
          await adminClient.auth.admin.createUser({
            email: internalCandidateEmail,
            password: matchedPadron.dni,
            email_confirm: true,
            user_metadata: {
              dni: matchedPadron.dni,
              nombre_completo: matchedPadron.nombres_apellidos,
              origen: "jit_padron",
            },
          });

        if (authCreateError || !authCreated.user) {
          const msg = authCreateError?.message ?? "";
          if (!msg.toLowerCase().includes("already")) {
            return {
              error:
                "No se pudo completar el inicio de sesión. Comunícate con Desarrollo y Aprendizaje.",
            };
          }
          email = internalCandidateEmail;
        } else {
          const { data: insertedUser, error: insertError } = await adminClient
            .from("usuarios_sistema")
            .insert({
              auth_user_id: authCreated.user.id,
              dni: matchedPadron.dni,
              email: internalCandidateEmail,
              nombre_completo: matchedPadron.nombres_apellidos,
              rol: "postulante",
              agencia_sede: matchedPadron.agencia_sede,
              activo: true,
            })
            .select("id")
            .single();

          if (insertError || !insertedUser) {
            await adminClient.auth.admin.deleteUser(authCreated.user.id);
            return {
              error:
                "No se pudo completar el inicio de sesión. Intenta nuevamente.",
            };
          }

          await adminClient
            .from("padron_colaboradores")
            .update({ usuario_id: insertedUser.id })
            .eq("id", matchedPadron.id);

          email = internalCandidateEmail;
        }
      }
    } catch {
      // Fallback to standard Auth flow if admin client is unavailable
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return {
      error: GENERIC_LOGIN_ERROR,
    };
  }

  const { data: sysUser } = await supabase
    .from("usuarios_sistema")
    .select("id, dni, activo, rol")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (sysUser && !sysUser.activo) {
    await supabase.auth.signOut();
    return {
      error: GENERIC_LOGIN_ERROR,
    };
  }

  // Validar también activo_erp en login por correo (no solo por DNI)
  if (sysUser && sysUser.rol !== "admin") {
    try {
      const adminClient = createAdminClient();
      const { data: padronRow } = sysUser.dni
        ? await adminClient
            .from("padron_colaboradores")
            .select("activo_erp")
            .eq("dni", sysUser.dni)
            .maybeSingle()
        : await adminClient
            .from("padron_colaboradores")
            .select("activo_erp")
            .eq("usuario_id", sysUser.id)
            .maybeSingle();

      if (padronRow && !padronRow.activo_erp) {
        await supabase.auth.signOut();
        return { error: GENERIC_LOGIN_ERROR };
      }
    } catch {
      // Si adminClient no está disponible, continuar solo con usuarios_sistema.activo
    }
  }

  const destination =
    (sysUser?.rol === "postulante" || sysUser?.rol === "evaluador") &&
    next === "/"
      ? "/oportunidades"
      : next;

  revalidatePath("/", "layout");
  redirect(destination);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/login");
}
