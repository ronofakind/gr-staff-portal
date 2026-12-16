-- 148 · Staff party poll (Dec 16). Which Thursdays in January 2027 can each person make it?
-- One private link per staff member: /party/<token>. No login: the token says who answers.
-- Opening the link again shows their answer and lets them change it (one answer per person, never two).
-- Ronnie sees counts + names per date and copies each person's link on /admin/party.

create table if not exists public.party_poll (
  staff_id     uuid primary key references public.staff(id) on delete cascade,
  token        text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 20),
  dates        date[] not null default '{}',
  no_date         boolean not null default false,
  answered_at  timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.party_poll enable row level security;
drop policy if exists party_poll_admin on public.party_poll;
create policy party_poll_admin on public.party_poll for all using (public.is_admin()) with check (public.is_admin());

-- The four Thursdays. Change here (and in src/lib/party.ts) to poll other dates.
create or replace function public.party_poll_dates() returns date[] language sql immutable as $$
  select array['2027-01-07','2027-01-14','2027-01-21','2027-01-28']::date[];
$$;

-- Public: what the link shows (first name, language, current answer). Unknown token → null.
create or replace function public.party_poll_get(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'name', coalesce(nullif(s.nickname, ''), split_part(s.full_name, ' ', 1)),
    'lang', s.language, 'dates', p.dates, 'no_date', p.no_date, 'answered_at', p.answered_at)
  from party_poll p join staff s on s.id = p.staff_id
  where p.token = p_token and s.active;
$$;

-- Public: save (or replace) that person's answer. Only the poll's dates are kept.
create or replace function public.party_poll_save(p_token text, p_dates date[], p_no_date boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare d date[];
begin
  select coalesce(array_agg(x order by x), '{}') into d
    from (select distinct unnest(coalesce(p_dates, '{}')) x) u where x = any(public.party_poll_dates());
  if coalesce(p_no_date, false) then d := '{}'; end if;
  if cardinality(d) = 0 and not coalesce(p_no_date, false) then return false; end if;
  update party_poll p set dates = d, no_date = cardinality(d) = 0, answered_at = now()
   where p.token = p_token and exists (select 1 from staff s where s.id = p.staff_id and s.active);
  return found;
end $$;

-- Admin: everyone active (not admins) gets a link the first time; returns the full list.
create or replace function public.party_poll_admin() returns table (
  staff_id uuid, full_name text, token text, dates date[], no_date boolean, answered_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  insert into party_poll (staff_id)
    select s.id from staff s where s.active and s.role <> 'admin' on conflict do nothing;
  return query
    select s.id, s.full_name, p.token, p.dates, p.no_date, p.answered_at
      from party_poll p join staff s on s.id = p.staff_id
     where s.active order by s.full_name;
end $$;

revoke all on function public.party_poll_get(text) from public;
revoke all on function public.party_poll_save(text, date[], boolean) from public;
revoke all on function public.party_poll_admin() from public;
grant execute on function public.party_poll_get(text) to anon, authenticated;
grant execute on function public.party_poll_save(text, date[], boolean) to anon, authenticated;
grant execute on function public.party_poll_admin() to authenticated;

insert into public.party_poll (staff_id) select id from public.staff where active and role <> 'admin' on conflict do nothing;

select 'RESULT 148 ok · party poll links: ' || (select count(*) from party_poll) as result;
