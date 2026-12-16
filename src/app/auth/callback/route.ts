import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Step 4 of the OAuth flow. Supabase sends the browser here with ?code=... after
// Discord approves. exchangeCodeForSession() sends that code plus the PKCE verifier
// cookie from signIn() to Supabase Auth, gets back the session (access + refresh
// tokens), and writes it to cookies. From then on, every request is signed in.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  // No code (the user clicked Cancel on Discord) or the exchange failed.
  return NextResponse.redirect(`${origin}/login?error=callback`);
}
