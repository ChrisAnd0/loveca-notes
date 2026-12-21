"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { nextUntranslatedStem } from "@/lib/admin/translations";
import { isProductCode, isStatus, translateHref } from "@/lib/admin/types";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// The translation editor's save. A Server Action: the browser POSTs the form here, and
// this runs on the server as the signed-in user.
//
// Who may save is decided twice. The isAdmin() check below gives a clear message.
// The real lock is in Postgres (migration 0010): the update runs with the user's JWT,
// so RLS refuses it for a non-admin however this endpoint is called. (Server Actions
// are public POST endpoints: anyone can call one directly, bypassing the page.)
//
// Used with useActionState, so it receives the previous state first and returns the
// next one, which the editor shows ("Saved", or the error).

export type SaveState = { ok: boolean; message: string; savedAt?: number } | null;

export async function saveTranslation(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const stem = formData.get("stem");
  const status = formData.get("status");
  if (typeof stem !== "string" || !stem) return { ok: false, message: "Missing card stem." };
  if (!isStatus(status)) return { ok: false, message: "Pick a status." };

  if (!(await getCurrentUser())) return { ok: false, message: "You're signed out. Sign in again, then save." };
  if (!(await isAdmin())) return { ok: false, message: "This account isn't an admin, so nothing was saved." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("card_translations")
    .update({ name_en: clean(formData.get("name_en")), text_en: clean(formData.get("text_en")), status })
    .eq("card_stem", stem)
    // Ask for the updated row back: RLS doesn't raise an error for a blocked update, it
    // just matches no rows. Zero rows back means nothing was saved.
    .select("card_stem");
  if (error) return { ok: false, message: `Not saved: ${error.message}` };
  if (!data || data.length === 0) return { ok: false, message: "Not saved: the database refused the update." };

  if (formData.get("intent") === "next") {
    // The product queue, if one was chosen (?product=BP01): stay within that product.
    const rawProduct = formData.get("product");
    const product = isProductCode(rawProduct) ? rawProduct : null;
    const next = await nextUntranslatedStem(stem, product);
    // redirect() works by throwing, so it must stay outside any try/catch.
    redirect(next ? translateHref(next, product) : product ? `/admin?done=1&product=${product}` : "/admin?done=1");
  }

  // Re-render the page with the saved values (the admin pages read per request, so
  // nothing is cached to invalidate yet). Once public card pages cache translations
  // with "use cache", this is where to call revalidateTag() for the stem.
  refresh();
  return { ok: true, message: "Saved.", savedAt: Date.now() };
}

// Trimmed, with Windows line breaks turned into \n: browsers submit a textarea's line
// breaks as \r\n, whatever the OS. Empty means "not translated yet" (null), not "".
function clean(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  const text = value
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
  return text === "" ? null : text;
}
