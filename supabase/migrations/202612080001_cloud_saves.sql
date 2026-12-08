create table public.runebound_saves (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  payload jsonb not null,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  constraint runebound_save_format check (
    jsonb_typeof(payload) = 'object'
    and (payload -> 'v') is not distinct from '6'::jsonb
    and jsonb_typeof(payload -> 'S') is not distinct from 'object'
    and octet_length(payload::text) <= 524288
  )
);

alter table public.runebound_saves enable row level security;
revoke all on public.runebound_saves from public, anon, authenticated;
grant select, insert (payload), update (payload) on public.runebound_saves to authenticated;

create policy "Read own save" on public.runebound_saves
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Insert own save" on public.runebound_saves
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Update own save" on public.runebound_saves
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.advance_runebound_save_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger advance_runebound_save_revision
  before update on public.runebound_saves
  for each row execute function public.advance_runebound_save_revision();
