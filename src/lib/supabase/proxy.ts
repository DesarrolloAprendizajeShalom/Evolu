import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

/**
 * Public routes accessible without an active session.
 * All other routes in EVOLU require authentication by default.
 */
const PUBLIC_PREFIXES = ["/login", "/auth", "/api/sync/padron"];

/**
 * Auth UI routes that authenticated users should be redirected away from.
 */
const AUTH_UI_ROUTES = ["/login"];

function matchesPrefix(pathname: string, prefixes: string[]) {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function redirectWithCookies(url: URL, source: NextResponse) {
  const redirectResponse = NextResponse.redirect(url);

  source.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });

  redirectResponse.headers.set(
    "cache-control",
    "no-store, no-cache, must-revalidate",
  );

  return redirectResponse;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([headerKey, headerValue]) => {
          supabaseResponse.headers.set(headerKey, headerValue);
        });
      },
    },
  });

  // Validate active session with Auth server so revoked/stale cookies never cause / <-> /login redirect loops.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isAuthenticated = Boolean(user);

  if (!isAuthenticated) {
    const staleAuthCookies = request.cookies
      .getAll()
      .filter((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

    if (staleAuthCookies.length > 0) {
      staleAuthCookies.forEach((c) => {
        supabaseResponse.cookies.set(c.name, "", {
          path: "/",
          maxAge: 0,
        });
      });
    }
  }

  const { pathname, search } = request.nextUrl;
  const isPublic = matchesPrefix(pathname, PUBLIC_PREFIXES);

  if (!isAuthenticated && !isPublic) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    if (pathname !== "/" || search !== "") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  if (
    isAuthenticated &&
    matchesPrefix(pathname, AUTH_UI_ROUTES) &&
    !request.nextUrl.searchParams.has("error")
  ) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return redirectWithCookies(homeUrl, supabaseResponse);
  }

  return supabaseResponse;
}
