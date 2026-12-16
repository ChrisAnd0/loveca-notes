import "server-only";
import { createClient } from "@/lib/supabase/server";

export type User = { id: string; name: string; avatarUrl: string | null };

// The signed-in user, or null. getClaims() verifies the session's JWT signature (with
// the project's public key, or by asking Supabase Auth), so the result can be trusted.
// Don't use getSession() for this on the server: it returns whatever the cookie says
// without verifying it.
export async function getCurrentUser(): Promise<User | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  // Discord fills user_metadata with the account's display name and avatar.
  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    (meta.custom_claims as { global_name?: string } | undefined)?.global_name ??
    (meta.full_name as string | undefined) ??
    (meta.name as string | undefined) ??
    "Signed in";
  return { id: claims.sub, name, avatarUrl: (meta.avatar_url as string | undefined) ?? null };
}

// Asks Postgres, so this is the same check the RLS policies use. Use it to decide what
// to show; it is not what protects the data.
export async function isAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_admin");
  return !error && data === true;
}

// Only same-site paths, so ?next=https://evil.example can't turn sign-in into a
// redirect to another site. "//evil.example" is protocol-relative, so it's rejected too.
export function safeNextPath(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/";
}
