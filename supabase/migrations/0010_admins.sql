-- Admin-only translation editing, enforced in Postgres. The app hides admin pages from
-- other users, but that's only UX: these policies are what actually stop a signed-in
-- non-admin from writing, whatever code or API call they use.

-- Who is an admin. Rows are added by hand (Table Editor or SQL), never by the app.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

-- RLS on with no policies: anon and authenticated can't read or change this table at
-- all (not even to see who the admins are). Only is_admin() below, the dashboard and
-- service_role can read it. The grants from 0003's default privileges are revoked too,
-- so there are two locks, not one.
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

-- "Is the user making this request an admin?" auth.uid() is the user id from the
-- request's verified JWT, or null when signed out.
--
-- security definer: runs with the privileges of its owner (postgres), not the caller.
-- That's how it can read admins although the caller can't. It's safe because it only
-- answers yes/no about the caller themselves, and search_path = '' stops anyone from
-- swapping in their own "admins" table through the search path.
-- stable: same answer within one statement, so Postgres can evaluate it once per query
-- instead of once per row (also why the policies wrap it in a select).
create function public.is_admin() returns boolean
  language sql stable security definer
  set search_path = ''
  return exists (select 1 from public.admins where user_id = (select auth.uid()));

-- Functions are executable by everyone by default. Policies run as the requesting role,
-- so authenticated needs execute; anon doesn't (signed-out requests never pass).
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Who last edited a translation through the app. Set by the trigger below, not by the
-- client, so it can't be forged. Null when the last edit came from service tools
-- (dashboard, scripts), which have no auth.uid().
alter table public.card_translations
  add column updated_by uuid references auth.users (id) on delete set null;

create function public.set_updated_by() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  new.updated_by = auth.uid();
  return new;
end;
$$;

create trigger card_translations_set_updated_by
  before update on public.card_translations
  for each row execute function public.set_updated_by();

-- Column-level privileges: even an admin can only change the translation itself, never
-- card_stem (the key the cards hang off) or the timestamps/updated_by stamps. Rows are
-- created by the cards trigger (0009) and never deleted by the app, so there's no
-- insert or delete for anyone but service_role.
revoke insert, update, delete on public.card_translations from anon, authenticated;
grant update (name_en, text_en, status) on public.card_translations to authenticated;

-- The row-level gate: an update is allowed only when the requester is an admin.
-- using = which existing rows they may target; with check = what the row may look like
-- afterwards. Both call is_admin(), so a non-admin's update matches zero rows.
create policy "Admins can edit card translations"
  on public.card_translations for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
