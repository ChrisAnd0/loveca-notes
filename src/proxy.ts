import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Runs before every matched request (Next 16's renamed middleware). Its only job is to
// keep the Supabase session fresh: the access token (a JWT) expires after an hour, and
// getClaims() swaps an expired one for a new one using the refresh token, writing the
// new cookies onto both the request (so this render sees them) and the response (so
// the browser keeps them).
//
// It does NOT decide who may see what. Pages and Server Actions check the user
// themselves, and Postgres RLS is the real gate on writes. See
// node_modules/next/dist/docs/app/getting-started/proxy.md#limitations.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          // no-store headers, so a CDN never caches a response carrying someone's
          // session cookie and serves it to someone else.
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  // Verifies the JWT and refreshes it if expired. Don't put code between creating the
  // client and this call: it has to run before anything reads the session.
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  matcher: [
    // Everything except static files and images, which never need a session.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
