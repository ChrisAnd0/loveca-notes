import "server-only";
import { createServerClient } from "@supabase/ssr";
import { connection } from "next/server";
import { cookies } from "next/headers";

// Supabase client for Server Components, Server Actions and Route Handlers. It acts as
// whoever is signed in: the session lives in cookies, so every query carries that
// user's JWT and Postgres applies RLS as that user. (The scraper's service-role client
// in scripts/scrape/supabase.ts bypasses RLS; never use that key in the app.)
//
// This client is per-request by nature, so a component that calls it must sit inside a
// <Suspense> boundary (Cache Components). Public data that's the same for everyone
// should use a cookie-free client inside "use cache" instead.
export async function createClient() {
  // cookies() alone isn't enough to keep this out of prerendering: with
  // partialPrefetching on, Next prefetches pages with cookies available. Supabase then
  // reads Date.now() (getClaims checks token expiry), which Next refuses to bake into a
  // prefetch. connection() says "only run this for a real request". See
  // node_modules/next/dist/docs/messages/next-prerender-runtime-current-time.md
  await connection();
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          // Server Components can't set cookies, only Server Actions and Route
          // Handlers can. That's fine: src/proxy.ts refreshes the session (and writes
          // the cookies) before any page renders, so a page never needs to.
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {}
        },
      },
    },
  );
}
