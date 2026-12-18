import { io } from "next/cache";
import { redirect } from "next/navigation";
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
    next === "/login" ||
    next.startsWith("/login?") ||
    next.startsWith("/login/")
  ) {
    return fallback;
  }
  return next;
}

/**
 * Returns the verified authenticated user from Supabase Auth, or null.
 * Must be called inside a Server Component wrapped in <Suspense>, a Server Action,
 * or a Route Handler (reads request cookies).
 */
export async function getCurrentUser() {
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
}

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
