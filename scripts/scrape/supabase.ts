import { createClient } from "@supabase/supabase-js";
import type { ScrapedCard } from "./types";

// Service-role client: bypasses RLS. cards/expansions only have public SELECT
// policies (see supabase/migrations/0001_init.sql) — the anon key can't write to them,
// so this script needs the service_role secret, kept server-side only in .env.local.
export function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local. " +
        "Get the service_role secret from the Supabase dashboard (Project Settings > API).",
    );
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function upsertExpansion(
  code: string,
  nameJp: string,
  releaseDate: string | null,
): Promise<string> {
  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from("expansions")
    .upsert({ code, name_jp: nameJp, release_date: releaseDate }, { onConflict: "code" })
    .select("id")
    .single();
  if (error) throw new Error(`Upserting expansion ${code} failed: ${error.message}`);
  return data.id as string;
}

const CARD_TYPE_MAP: Record<string, string> = {
  メンバー: "member",
  ライブ: "live",
  エネルギー: "energy",
};

export async function upsertCards(cards: ScrapedCard[], expansionId: string): Promise<void> {
  if (cards.length === 0) return;
  const supabase = getAdminClient();
  const rows = cards.map((card) => ({
    card_number: card.cardNumber,
    card_type: CARD_TYPE_MAP[card.cardTypeJp],
    name_jp: card.nameJp,
    expansion_id: expansionId,
    rarity: card.rarity,
    // Decided in mapCard: the site's flag for Members/Lives, always true for Energy.
    // A wrong site flag on one card is fixed with a SITE_CORRECTIONS entry in parse.ts.
    is_parallel: card.isParallel,
    cost: card.cost,
    score: card.score,
    blade: card.blade,
    bladeheart: card.bladeheart,
    hearts: card.hearts,
    special_heart: card.specialHeart,
    series: card.seriesJp,
    idol_group: card.idolGroupJp,
    unit: card.unitJp ? [card.unitJp] : null,
    text_jp: card.textJp,
    image_url: card.imageUrl,
  }));
  const { error } = await supabase.from("cards").upsert(rows, { onConflict: "card_number" });
  if (error) throw new Error(`Upserting cards for expansion ${expansionId} failed: ${error.message}`);
}
