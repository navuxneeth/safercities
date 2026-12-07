-- Safer Cities Pune: database setup for a free Supabase project.
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run. Safe to run twice.

create extension if not exists pgcrypto;

-- ---------- Reports ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  type text not null check (type in ('streetlight','footpath','bus_stop','toilet','crossing','garbage','other')),
  note text check (note is null or char_length(note) <= 280),
  lat double precision not null check (lat between 18.35 and 18.70),
  lng double precision not null check (lng between 73.65 and 74.10),
  photo_path text check (photo_path is null or photo_path ~ '^[0-9]{4}-[0-9]{2}/[0-9a-f-]{36}\.jpg$'),
  status text not null default 'open' check (status in ('open','fixed','hidden')),
  ip_hash text
);
create index if not exists reports_created_idx on public.reports (created_at desc);
create index if not exists reports_ip_idx on public.reports (ip_hash, created_at desc);

alter table public.reports enable row level security;

-- Anyone may add a report. Nobody (without the service key) may read, change or delete rows in this table directly.
drop policy if exists "anyone can add a report" on public.reports;
create policy "anyone can add a report" on public.reports
  for insert to anon, authenticated with check (true);

-- The public reads this view instead. It leaves out ip_hash and hidden reports.
create or replace view public.public_reports as
  select id, created_at, type, note, lat, lng, photo_path, status
  from public.reports
  where status <> 'hidden';
grant select on public.public_reports to anon, authenticated;

-- ---------- Spam limits ----------
-- Runs before every insert: sets server-side fields and refuses floods.
-- Per connection: 10 reports per hour (kept generous because many Indian mobile users share one IP).
-- Whole site: 300 reports per hour.
-- Change the salt below to your own random text before running.
create or replace function public.reports_guard() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  hdrs json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ip text := coalesce(hdrs->>'cf-connecting-ip', split_part(hdrs->>'x-forwarded-for', ',', 1), 'unknown');
  recent int;
  total int;
begin
  new.ip_hash := encode(digest(ip || 'CHANGE-THIS-SALT-safercities', 'sha256'), 'hex');
  new.created_at := now();
  new.status := 'open';
  new.id := gen_random_uuid();

  select count(*) into recent from public.reports
    where ip_hash = new.ip_hash and created_at > now() - interval '1 hour';
  if recent >= 10 then
    raise exception 'Too many reports from this connection. Please try again in an hour.';
  end if;

  select count(*) into total from public.reports where created_at > now() - interval '1 hour';
  if total >= 300 then
    raise exception 'Reporting is paused for a short while. Please try again later.';
  end if;
  return new;
end $$;

drop trigger if exists reports_guard on public.reports;
create trigger reports_guard before insert on public.reports
  for each row execute function public.reports_guard();

-- ---------- Photo storage ----------
-- Public bucket: photos can be viewed by link. JPEG only, 1.5 MB max (the site sends about 150 to 300 KB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', true, 1572864, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 1572864, allowed_mime_types = array['image/jpeg'];

-- Anyone may upload a new photo with the site's file name pattern. No one may overwrite, list or delete.
drop policy if exists "anyone can upload a report photo" on storage.objects;
create policy "anyone can upload a report photo" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'report-photos' and name ~ '^[0-9]{4}-[0-9]{2}/[0-9a-f-]{36}\.jpg$');

-- ---------- Moderation ----------
-- To hide a report: Table Editor > reports > set status to 'hidden'.
-- To mark one fixed: set status to 'fixed'. It stays on the map with a "Marked fixed" note.
-- To delete a photo: Storage > report-photos > find the file > Delete.
