"use server";

import { revalidatePath } from "next/cache";
import {
  dniToInternalEmail,
  isValidDni,
  normalizeDni,
} from "@/lib/auth-identifiers";
import { createAdminClient } from "@/lib/supabase/admin";
import type { RolUsuario } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type UsuarioActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

const VALID_ROLES = new Set<RolUsuario>([
  "admin",
  "desarrollador",
  "evaluador",
  "postulante",
]);

async function assertAdminSession() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("Sesión no válida. Vuelve a iniciar sesión.");
  }

  const { data: sysUser } = await supabase
    .from("usuarios_sistema")
    .select("id, email, rol, activo")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!sysUser || !sysUser.activo || sysUser.rol !== "admin") {
    throw new Error(
      "Acceso denegado. Solo un Administrador activo puede gestionar usuarios.",
    );
  }

  return sysUser as {
    id: string;
    email: string;
    rol: RolUsuario;
    activo: boolean;
  };
}

async function createSingleUserInternal({
  dniInput,
  nombreInput,
  rolInput,
  agenciaInput,
  emailOpcional,
}: {
  dniInput: string;
  nombreInput: string;
  rolInput: string;
  agenciaInput?: string;
  emailOpcional?: string;
}): Promise<{ dni: string; email: string; nombre: string }> {
  const dni = normalizeDni(dniInput);
  const nombre = nombreInput.trim();
  const rol = rolInput.trim() as RolUsuario;
  const agenciaSede = agenciaInput?.trim() || null;

  if (!isValidDni(dni)) {
    throw new Error(
      `El documento "${dniInput}" no es válido. Debe tener entre 6 y 20 caracteres alfanuméricos (DNI o CE conservando los ceros iniciales).`,
    );
  }

  if (nombre.length < 3) {
    throw new Error(
      `Ingresa el nombre completo válido para el DNI ${dni} (mínimo 3 caracteres).`,
    );
  }

  if (!VALID_ROLES.has(rol)) {
    throw new Error(`El rol "${rolInput}" no es válido.`);
  }

  if (rol === "evaluador" && !agenciaSede) {
    throw new Error(
      `El rol Evaluador (Encargado de Agencia) para DNI ${dni} requiere indicar su Agencia / Sede.`,
    );
  }

  const customEmail = emailOpcional?.trim().toLowerCase();
  if (customEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customEmail)) {
    throw new Error(`El correo "${customEmail}" no tiene un formato válido.`);
  }

  const email = customEmail || dniToInternalEmail(dni);
  const initialPassword = dni;
  const adminClient = createAdminClient();

  const { data: existingRows, error: lookupError } = await adminClient
    .from("usuarios_sistema")
    .select("id, dni, email")
    .or(`dni.eq.${dni},email.eq.${email}`)
    .limit(1);

  if (lookupError) {
    throw new Error(
      `Error al verificar usuarios existentes: ${lookupError.message}`,
    );
  }

  if (existingRows && existingRows.length > 0) {
    const existing = existingRows[0];
    if (existing.dni === dni) {
      throw new Error(`Ya existe un usuario registrado con el DNI ${dni}.`);
    }
    throw new Error(`Ya existe un usuario registrado con el correo ${email}.`);
  }

  const { data: authCreated, error: authError } =
    await adminClient.auth.admin.createUser({
      email,
      password: initialPassword,
      email_confirm: true,
      user_metadata: {
        dni,
        nombre_completo: nombre,
      },
    });

  if (authError || !authCreated.user) {
    const msg = authError?.message ?? "No se pudo crear la cuenta en Auth.";
    if (msg.toLowerCase().includes("already")) {
      throw new Error(
        `El correo ${email} ya existe en Supabase Auth. Verifica o usa otro correo.`,
      );
    }
    throw new Error(msg);
  }

  const { data: insertedUser, error: insertError } = await adminClient
    .from("usuarios_sistema")
    .insert({
      auth_user_id: authCreated.user.id,
      dni,
      email,
      nombre_completo: nombre,
      rol,
      agencia_sede: agenciaSede,
      activo: true,
    })
    .select("id")
    .single();

  if (insertError || !insertedUser) {
    await adminClient.auth.admin.deleteUser(authCreated.user.id);
    throw new Error(
      `No se pudo registrar el usuario en el sistema: ${
        insertError?.message ?? "error desconocido"
      }`,
    );
  }

  await adminClient
    .from("padron_colaboradores")
    .update({ usuario_id: insertedUser.id })
    .eq("dni", dni)
    .is("usuario_id", null);

  return { dni, email, nombre };
}

export async function createUserByDniAction(
  _prevState: UsuarioActionResult,
  formData: FormData,
): Promise<UsuarioActionResult> {
  try {
    await assertAdminSession();

    const created = await createSingleUserInternal({
      dniInput: String(formData.get("dni") ?? ""),
      nombreInput: String(formData.get("nombre_completo") ?? ""),
      rolInput: String(formData.get("rol") ?? "postulante"),
      agenciaInput: String(formData.get("agencia_sede") ?? ""),
      emailOpcional: String(formData.get("email_opcional") ?? ""),
    });

    revalidatePath("/usuarios");
    return {
      ok: true,
      message: `Usuario creado: ${created.nombre}. Ya puede ingresar con DNI ${created.dni} y clave ${created.dni}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo crear el usuario.",
    };
  }
}

export async function createUsersBatchAction(
  _prevState: UsuarioActionResult,
  formData: FormData,
): Promise<UsuarioActionResult> {
  try {
    await assertAdminSession();

    const rawLines = String(formData.get("batch_lines") ?? "");
    const defaultRol = String(formData.get("default_rol") ?? "postulante");
    const lines = rawLines
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return {
        ok: false,
        error: "Pega al menos una línea con formato: DNI, Nombre completo.",
      };
    }

    if (lines.length > 100) {
      return {
        ok: false,
        error: "Máximo 100 usuarios por lote para asegurar estabilidad.",
      };
    }

    let createdCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const parts = line
        .split(/\t|;|,/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);

      if (i === 0 && parts[0]?.toLowerCase() === "dni") {
        continue;
      }

      if (parts.length < 2) {
        errors.push(`Línea ${i + 1}: formato inválido ("${line}").`);
        continue;
      }

      const [dniCol, nombreCol, rolOrAgencia, maybeAgencia] = parts;
      const maybeRole = rolOrAgencia?.toLowerCase();
      const hasExplicitRole = Boolean(
        maybeRole && VALID_ROLES.has(maybeRole as RolUsuario),
      );
      const resolvedRol = hasExplicitRole ? maybeRole! : defaultRol;
      const resolvedAgencia = hasExplicitRole
        ? (maybeAgencia ?? "")
        : (rolOrAgencia ?? "");

      try {
        await createSingleUserInternal({
          dniInput: dniCol,
          nombreInput: nombreCol,
          rolInput: resolvedRol,
          agenciaInput: resolvedAgencia,
        });
        createdCount++;
      } catch (lineErr) {
        errors.push(
          `DNI ${dniCol}: ${
            lineErr instanceof Error ? lineErr.message : "error"
          }`,
        );
      }
    }

    revalidatePath("/usuarios");

    if (createdCount === 0 && errors.length > 0) {
      return {
        ok: false,
        error: `No se creó ningún usuario. ${errors.slice(0, 3).join(" · ")}`,
      };
    }

    if (errors.length > 0) {
      return {
        ok: true,
        message: `Se crearon ${createdCount} usuarios (usuario y clave = DNI). ${errors.length} omitidos: ${errors
          .slice(0, 3)
          .join(" · ")}`,
      };
    }

    return {
      ok: true,
      message: `Carga completada: se crearon ${createdCount} usuarios con su DNI como usuario y contraseña inicial.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo procesar la carga masiva.",
    };
  }
}

export async function updateUserRoleAction(
  targetId: string,
  newRole: RolUsuario,
): Promise<UsuarioActionResult> {
  try {
    const admin = await assertAdminSession();

    if (!VALID_ROLES.has(newRole)) {
      return { ok: false, error: "Rol no válido." };
    }

    if (targetId === admin.id && newRole !== "admin") {
      return {
        ok: false,
        error: "No puedes quitarte tu propio rol de Administrador.",
      };
    }

    const adminClient = createAdminClient();
    const { error } = await adminClient
      .from("usuarios_sistema")
      .update({ rol: newRole })
      .eq("id", targetId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/usuarios");
    return { ok: true, message: "Rol actualizado correctamente." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo actualizar el rol.",
    };
  }
}

export async function updateUserAgenciaAction(
  targetId: string,
  agenciaSede: string,
): Promise<UsuarioActionResult> {
  try {
    await assertAdminSession();
    const adminClient = createAdminClient();
    const normalized = agenciaSede.trim() || null;

    const { error } = await adminClient
      .from("usuarios_sistema")
      .update({ agencia_sede: normalized })
      .eq("id", targetId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/usuarios");
    return {
      ok: true,
      message: normalized
        ? `Agencia actualizada a "${normalized}".`
        : "Agencia desvinculada.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo actualizar la agencia.",
    };
  }
}

export async function toggleUserActiveAction(
  targetId: string,
  nextActive: boolean,
): Promise<UsuarioActionResult> {
  try {
    const admin = await assertAdminSession();

    if (targetId === admin.id && !nextActive) {
      return {
        ok: false,
        error: "No puedes desactivar tu propia cuenta mientras estás conectado.",
      };
    }

    const adminClient = createAdminClient();
    const { data: target, error: fetchError } = await adminClient
      .from("usuarios_sistema")
      .select("id, auth_user_id, nombre_completo")
      .eq("id", targetId)
      .single();

    if (fetchError || !target) {
      return { ok: false, error: "Usuario no encontrado." };
    }

    if (target.auth_user_id) {
      const { error: authErr } = await adminClient.auth.admin.updateUserById(
        target.auth_user_id,
        { ban_duration: nextActive ? "none" : "876000h" },
      );
      if (authErr) {
        return {
          ok: false,
          error: `No se pudo actualizar el estado en Auth: ${authErr.message}`,
        };
      }
    }

    const { error: updateErr } = await adminClient
      .from("usuarios_sistema")
      .update({ activo: nextActive })
      .eq("id", targetId);

    if (updateErr) {
      return { ok: false, error: updateErr.message };
    }

    revalidatePath("/usuarios");
    return {
      ok: true,
      message: nextActive
        ? `Acceso reactivado para ${target.nombre_completo}.`
        : `Acceso desactivado para ${target.nombre_completo}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el estado del usuario.",
    };
  }
}

export async function resetPasswordToDniAction(
  targetId: string,
): Promise<UsuarioActionResult> {
  try {
    await assertAdminSession();
    const adminClient = createAdminClient();

    const { data: target, error: fetchError } = await adminClient
      .from("usuarios_sistema")
      .select("id, auth_user_id, dni, email, nombre_completo")
      .eq("id", targetId)
      .single();

    if (fetchError || !target) {
      return { ok: false, error: "Usuario no encontrado." };
    }

    const candidateDni = normalizeDni(
      target.dni ?? target.email.split("@")[0] ?? "",
    );

    if (!isValidDni(candidateDni)) {
      return {
        ok: false,
        error:
          "Este usuario no tiene un documento (DNI/CE) válido asignado para restablecer la clave.",
      };
    }

    if (!target.auth_user_id) {
      return {
        ok: false,
        error: "Este registro no tiene una cuenta de Auth vinculada.",
      };
    }

    const { error: authErr } = await adminClient.auth.admin.updateUserById(
      target.auth_user_id,
      { password: candidateDni },
    );

    if (authErr) {
      return { ok: false, error: authErr.message };
    }

    revalidatePath("/usuarios");
    return {
      ok: true,
      message: `Clave de ${target.nombre_completo} restablecida a su DNI (${candidateDni}).`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo restablecer la contraseña.",
    };
  }
}
