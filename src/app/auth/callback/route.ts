import { NextResponse, type NextRequest } from "next/server";
import { getSafeRedirectPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = getSafeRedirectPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const requestUrl = new URL(request.url);
      const isLocalEnv = process.env.NODE_ENV === "development";

      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`);
      }

      const allowedHosts = new Set<string>([requestUrl.host]);
      if (process.env.VERCEL_URL) {
        allowedHosts.add(process.env.VERCEL_URL);
      }
      if (process.env.NEXT_PUBLIC_SITE_URL) {
        try {
          allowedHosts.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host);
        } catch {
          // ignore malformed env URL
        }
      }

      const forwardedHost = request.headers
        .get("x-forwarded-host")
        ?.split(",")[0]
        ?.trim();
      if (forwardedHost && allowedHosts.has(forwardedHost)) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`);
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  const errorUrl = new URL("/login", origin);
  errorUrl.searchParams.set(
    "error",
    "No se pudo completar la autenticación. Intenta nuevamente.",
  );
  return NextResponse.redirect(errorUrl);
}
