-- English translations move off `cards` into their own table, one row per card-number
-- stem. The stem is the card number minus its rarity suffix: PL!N-sd1-001-SD,
-- PL!N-sd1-001-P and PL!N-sd1-001-SD2 are all the stem PL!N-sd1-001. Parallel prints
-- share their name and text, so a card is translated once, not once per print.
--
-- The relationship points from cards to translations: card_translations.card_stem is
-- the primary key, and cards.card_stem is a foreign key to it. That makes the
-- translation row the parent ("the card" for deckbuilding), and each print a child.
-- The foreign key is also what lets Supabase's API embed one in the other, e.g.
-- supabase.from('cards').select('*, card_translations(name_en, text_en)').
-- A trigger on cards creates the parent row automatically, so the scraper needs no
-- changes and every card always has a translation row (status 'untranslated' until
-- someone fills it in).

-- Safety check: the columns dropped below were never filled in. Fail rather than lose data.
do $$
begin
  if exists (
    select 1 from public.cards
    where name_en is not null or text_en is not null or translation_status <> 'untranslated'
  ) then
    raise exception 'cards has English translation data; migrate it before dropping the columns';
  end if;
end $$;

-- One definition of "stem", used by the generated column and the trigger below.
-- The TypeScript twin is stemOf() in scripts/scrape/check.ts, which verifies they agree.
-- immutable: same input, same output, always. Postgres requires this for a function
-- used in a generated column.
create function public.card_stem_of(card_number text) returns text
  language sql immutable strict
  set search_path = ''
  return pg_catalog.regexp_replace(card_number, '-[^-]+$', '');

create table public.card_translations (
  card_stem text primary key,
  name_en text,
  text_en text,
  status public.translation_status not null default 'untranslated',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Postgres computes a stored generated column on every insert/update. It can't be
-- written directly, so it can never drift from card_number.
alter table public.cards
  add column card_stem text generated always as (public.card_stem_of(card_number)) stored;

-- Postgres doesn't index the referencing side of a foreign key automatically. This one
-- serves "all prints of this card" lookups and translation -> cards embeds.
create index cards_card_stem_idx on public.cards (card_stem);

-- One row per existing stem (2,002 as of 2026-12-16: 1,343 Member/Live + 659 Energy).
insert into public.card_translations (card_stem)
select distinct card_stem from public.cards;

alter table public.cards
  add constraint cards_card_stem_fkey
  foreign key (card_stem) references public.card_translations (card_stem);

-- Creates the translation row for a new stem before the card row is inserted, so the
-- foreign key holds. In a BEFORE trigger, generated columns aren't computed yet
-- (NEW.card_stem is null), so it calls card_stem_of directly. It also fires for the
-- scraper's upserts (insert ... on conflict do update); "on conflict do nothing" makes
-- that a no-op for stems that already exist.
create function public.ensure_card_translation_row() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  insert into public.card_translations (card_stem)
  values (public.card_stem_of(new.card_number))
  on conflict (card_stem) do nothing;
  return new;
end;
$$;

create trigger cards_ensure_translation_row
  before insert on public.cards
  for each row execute function public.ensure_card_translation_row();

-- Keeps updated_at current on every edit (useful later for "recently translated").
create function public.set_updated_at() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger card_translations_set_updated_at
  before update on public.card_translations
  for each row execute function public.set_updated_at();

alter table public.cards
  drop column name_en,
  drop column text_en,
  drop column translation_status;

-- Public read, no public write. Table grants come from the default privileges set in
-- 0003, and RLS is the actual gate: with only a SELECT policy, anon and authenticated
-- writes are rejected. The scraper's service_role bypasses RLS, which is how the
-- trigger above can insert. Admin write policies come next (Supabase Auth).
alter table public.card_translations enable row level security;

create policy "Card translations are publicly readable"
  on public.card_translations for select
  using (true);
