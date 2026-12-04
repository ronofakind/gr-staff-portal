-- 147 · MD list (Dec 3). Staff on the MD list get the manager team page on any event they work,
-- whatever position they're booked in, and only for that event. Same powers as a co-manager.
alter table public.staff add column if not exists md_access boolean not null default false;

create or replace function public.manages(ev uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from events where id = ev and (manager_id = public.me() or public.me() = any(coalesce(co_manager_ids, '{}'))))
      or exists (select 1 from shifts s where s.event_id = ev and s.staff_id = public.me() and s.status <> 'declined'
                   and coalesce(s.attendance, '') <> 'cancelled'
                   and (s.position_code in ('MD', 'BM') or exists (select 1 from staff st where st.id = s.staff_id and st.md_access)));
$$;

-- Everyone active who is an MD with G&R (MD in their positions): Benjamin, Isaac, Nicholas, Marcel,
-- Maxence, Maxime, Georges, Pepe (not Philipp, Ronnie Dec 3).
update public.staff set md_access = true where active and 'MD' = any(coalesce(positions, '{}')) and full_name <> 'Philipp Rodionov';

select 'RESULT 147 ok · md list: ' || (select string_agg(full_name, ', ') from staff where md_access) as result;
