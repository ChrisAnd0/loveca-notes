// Verifies the database's write rules against the live project, as real users:
//   npm run test:rls
// Creates a throwaway email/password user (needs the Email provider enabled in
// Supabase), tries writes as signed-out, as a signed-in non-admin and as an admin,
// then restores the row it touched and deletes the user. Exits 1 on any failure.
import "dotenv/config";
import { config as loadEnvLocal } from "dotenv";
loadEnvLocal({ path: ".env.local", override: true, quiet: true });

import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getAdminClient } from "./scrape/supabase";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = getAdminClient();
const newAnonClient = () => createClient(url, anonKey, { auth: { persistSession: false } });

let failures = 0;
function expect(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
}

// RLS doesn't raise an error on a blocked UPDATE: the policy hides the row, so the
// update matches zero rows. Hence counting the rows that come back.
async function tryUpdate(client: SupabaseClient, stem: string, values: Record<string, unknown>) {
  const { data, error } = await client.from("card_translations").update(values).eq("card_stem", stem).select();
  return { rows: data?.length ?? 0, error: error?.message ?? null };
}

async function main() {
  // An untranslated row nobody has edited, so restoring it afterwards loses nothing.
  const { data: target, error: targetError } = await service
    .from("card_translations")
    .select("card_stem,name_en,text_en,status")
    .eq("status", "untranslated")
    .is("updated_by", null)
    .limit(1)
    .single();
  if (targetError) throw new Error(`Picking a test row failed: ${targetError.message}`);
  const stem = target.card_stem as string;

  const email = `rls-test-${randomUUID()}@example.com`;
  const password = randomUUID();
  const { data: created, error: createError } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createError) throw new Error(`Creating the test user failed: ${createError.message}`);
  const userId = created.user.id;
  console.log(`Test user ${userId}, test row ${stem}\n`);

  try {
    console.log("Signed out (anon key, no session)");
    const anon = newAnonClient();
    const a = await tryUpdate(anon, stem, { name_en: "rls test" });
    expect("update changes no rows", a.rows === 0, a.error ?? `${a.rows} rows`);
    const ai = await anon.from("card_translations").insert({ card_stem: "RLS-TEST-0" });
    expect("insert is rejected", ai.error !== null, ai.error?.message);

    console.log("\nSigned in, not an admin");
    const user = newAnonClient();
    const { error: signInError } = await user.auth.signInWithPassword({ email, password });
    if (signInError) throw new Error(`Signing in the test user failed: ${signInError.message}`);
    const rpc = await user.rpc("is_admin");
    expect("is_admin() is false", rpc.data === false, rpc.error?.message);
    const u = await tryUpdate(user, stem, { name_en: "rls test" });
    expect("update changes no rows", u.rows === 0, u.error ?? `${u.rows} rows`);
    const ui = await user.from("card_translations").insert({ card_stem: "RLS-TEST-0" });
    expect("insert is rejected", ui.error !== null, ui.error?.message);
    const ua = await user.from("admins").insert({ user_id: userId });
    expect("can't make themselves an admin", ua.error !== null, ua.error?.message);

    console.log("\nSigned in, admin");
    const { error: promoteError } = await service.from("admins").insert({ user_id: userId, note: "test-rls.ts" });
    if (promoteError) throw new Error(`Promoting the test user failed: ${promoteError.message}`);
    const rpc2 = await user.rpc("is_admin");
    expect("is_admin() is true", rpc2.data === true, rpc2.error?.message);
    const { data: edited, error: editError } = await user
      .from("card_translations")
      .update({ name_en: "rls test", status: "draft" })
      .eq("card_stem", stem)
      .select("name_en,status,updated_by")
      .single();
    expect("update succeeds", !editError && edited?.name_en === "rls test", editError?.message);
    expect("updated_by is stamped with the admin's id", edited?.updated_by === userId, String(edited?.updated_by));
    const forged = await tryUpdate(user, stem, { updated_by: null });
    expect("can't overwrite updated_by", forged.error !== null, forged.error ?? `${forged.rows} rows`);
    const rekey = await tryUpdate(user, stem, { card_stem: "RLS-TEST-0" });
    expect("can't change card_stem", rekey.error !== null, rekey.error ?? `${rekey.rows} rows`);
    const del = await user.from("card_translations").delete().eq("card_stem", stem).select();
    expect("delete is rejected", del.error !== null || (del.data?.length ?? 0) === 0, del.error?.message);
  } finally {
    // Restore through service_role. Its trigger stamp sets updated_by back to null,
    // which is what this row had.
    const { error: restoreError } = await service
      .from("card_translations")
      .update({ name_en: target.name_en, text_en: target.text_en, status: target.status })
      .eq("card_stem", stem);
    // Deleting the user also removes its admins row (on delete cascade).
    const { error: deleteError } = await service.auth.admin.deleteUser(userId);
    console.log(
      `\nCleanup: row ${restoreError ? `NOT restored (${restoreError.message})` : "restored"}, ` +
        `user ${deleteError ? `NOT deleted (${deleteError.message})` : "deleted"}`,
    );
    if (restoreError || deleteError) failures++;
  }

  console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
  if (failures) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
