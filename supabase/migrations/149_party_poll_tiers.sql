-- 149 · Staff party poll by tier (Dec 16). Ronnie sends the links in waves by tier (A, then B, then C).
-- party_poll_admin also returns each person's tier and ranking so /admin/party can filter and copy one tier's links.
drop function if exists public.party_poll_admin();
create function public.party_poll_admin() returns table (
  staff_id uuid, full_name text, token text, dates date[], no_date boolean, answered_at timestamptz, tier text, ranking int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return query
    select s.id, s.full_name, p.token, p.dates, p.no_date, p.answered_at, sp.tier, sp.ranking
      from party_poll p join staff s on s.id = p.staff_id
      left join staff_private sp on sp.staff_id = s.id
     order by s.full_name;
end $$;
revoke all on function public.party_poll_admin() from public;
grant execute on function public.party_poll_admin() to authenticated;

select 'RESULT 149 ok · by tier: ' || (select string_agg(coalesce(sp.tier, 'none') || ' ' || n, ', ' order by sp.tier nulls last)
  from (select sp.tier, count(*) n from party_poll p left join staff_private sp on sp.staff_id = p.staff_id group by sp.tier) sp) as result;
