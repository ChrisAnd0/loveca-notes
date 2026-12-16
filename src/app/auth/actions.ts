"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Server Actions: functions the browser calls through a <form action={...}>. Next
// turns each call into a POST to the current page and runs this code on the server.
// No client-side JavaScript or browser Supabase client is needed for sign-in.

// Step 1 of the OAuth flow. Supabase builds the Discord consent URL and stores a
// one-time "code verifier" in a cookie (PKCE): proof, at step 4, that the code coming
// back was requested by this browser and not intercepted by someone else.
export async function signIn(formData: FormData) {
  const next = safeNextPath(formData.get("next"));
  // Next rejects Server Action calls whose Origin doesn't match the host, so this is
  // our own site's origin (http://localhost:3000 or https://lovecanotes.com).
  const origin = (await headers()).get("origin");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    // Adding Google or X later means a dashboard toggle and a provider value here.
    provider: "discord",
    options: {
      // Must be on the Redirect URLs list in Supabase (Authentication > URL
      // Configuration), or Supabase falls back to the Site URL.
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error || !data.url) redirect("/login?error=start");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
