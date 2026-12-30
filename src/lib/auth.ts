import { io } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { RolUsuario, UsuarioSistema } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

/**
 * Validates that a redirect target is a safe relative path within this app
 * and avoids looping back into auth pages.
 */
export function getSafeRedirectPath(
  next: string | null | undefined,
  fallback = "/",
): string {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(next) ||
    next === "/login" ||
    next.startsWith("/login?") ||
    next.startsWith("/login/")
  ) {
    return fallback;
  }
  try {
    const parsed = new URL(next, "https://evolu.local");
    if (parsed.origin !== "https://evolu.local") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Returns the verified authenticated user from Supabase Auth, or null.
 * Deduplicated per request with React.cache() so layout, sidebar, and page
 * share a single Auth round-trip.
 */
export const getCurrentUser = cache(async () => {
  await io();
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
});

/**
 * Requires a verified authenticated user, redirecting to /login otherwise.
 * Use in protected Server Components and Server Actions as defense-in-depth
 * alongside proxy.ts.
 */
export async function requireAuth(redirectTo = "/login") {
  const user = await getCurrentUser();

  if (!user) {
    redirect(redirectTo);
  }

  return user;
}

/**
 * Returns the current authenticated user along with their active system profile
 * in public.usuarios_sistema. Deduplicated per request with React.cache().
 */
export const getCurrentSystemProfile = cache(
  async (): Promise<{
    authUserId: string;
    email: string | null;
    systemUser: UsuarioSistema | null;
  } | null> => {
    const user = await getCurrentUser();

    if (!user) {
      return null;
    }

    const supabase = await createClient();
    const { data: systemUser } = await supabase
      .from("usuarios_sistema")
      .select("*")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    return {
      authUserId: user.id,
      email: user.email ?? null,
      systemUser: (systemUser as UsuarioSistema | null) ?? null,
    };
  },
);

export async function checkModuleAccess(allowedRoles: RolUsuario[]): Promise<{
  allowed: boolean;
  rol: RolUsuario | null;
  systemUser: UsuarioSistema | null;
}> {
  const profile = await getCurrentSystemProfile();
  const sysUser = profile?.systemUser ?? null;
  const rol = sysUser?.activo ? sysUser.rol : null;

  return {
    allowed: Boolean(rol && allowedRoles.includes(rol)),
    rol,
    systemUser: sysUser,
  };
}
