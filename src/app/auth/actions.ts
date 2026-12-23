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
        error:
          "Documento inválido. Ingresa tu DNI de 8 dígitos o Carnet de Extranjería (con 00 iniciales).",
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

        if (!resolvedUser.activo) {
          return {
            error:
              "Tu cuenta está desactivada. Comunícate con Desarrollo y Aprendizaje.",
          };
        }

        if (
          resolvedUser.rol !== "admin" &&
          matchedPadron &&
          !matchedPadron.activo_erp
        ) {
          return {
            error: `Tu estado actual en el padrón ERP (${matchedPadron.status_erp}) no habilita el acceso a EVOLU.`,
          };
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

        if (!docPasswordMatches) {
          return { error: "Usuario o contraseña incorrectos." };
        }

        if (!matchedPadron.activo_erp) {
          return {
            error: `Tu ficha en el padrón figura con estado "${matchedPadron.status_erp}". Solo colaboradores activos pueden ingresar.`,
          };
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
                "No se pudo habilitar tu acceso inicial. Comunícate con Desarrollo y Aprendizaje.",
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
                "No se pudo completar el registro de tu perfil en EVOLU. Intenta nuevamente.",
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
      error:
        error?.message === "Invalid login credentials"
          ? "Usuario o contraseña incorrectos."
          : (error?.message ?? "No se pudo iniciar sesión."),
    };
  }

  const { data: sysUser } = await supabase
    .from("usuarios_sistema")
    .select("activo, rol")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (sysUser && !sysUser.activo) {
    await supabase.auth.signOut();
    return {
      error:
        "Tu cuenta está desactivada. Comunícate con Desarrollo y Aprendizaje.",
    };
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
