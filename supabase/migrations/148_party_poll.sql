-- 148 · Staff party poll (Dec 16). Which Thursdays in January 2027 can each person make it?
-- One private link per staff member: /party/<token>. No login: the token says who answers.
-- The invite list decides who's in (inactive app accounts included).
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
  where p.token = p_token;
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
   where p.token = p_token;
  return found;
end $$;

-- Admin: the invite list (rows in party_poll) with answers.
create or replace function public.party_poll_admin() returns table (
  staff_id uuid, full_name text, token text, dates date[], no_date boolean, answered_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return query
    select s.id, s.full_name, p.token, p.dates, p.no_date, p.answered_at
      from party_poll p join staff s on s.id = p.staff_id order by s.full_name;
end $$;

revoke all on function public.party_poll_get(text) from public;
revoke all on function public.party_poll_save(text, date[], boolean) from public;
revoke all on function public.party_poll_admin() from public;
grant execute on function public.party_poll_get(text) to anon, authenticated;
grant execute on function public.party_poll_save(text, date[], boolean) to anon, authenticated;
grant execute on function public.party_poll_admin() to authenticated;

-- Ronnie's invite list (Dec 16): the 207 who worked Jun 15 to Dec 15, minus the 48 he crossed off = 159.
-- To invite someone later: insert into party_poll (staff_id) select id from staff where full_name = '…';
create temp table if not exists party_invite (name text);
truncate party_invite;
insert into party_invite (name) values
  ('Aberkane Nordine'),
  ('Adele Ledoux'),
  ('Alex Maffia'),
  ('Alexandra Larivee Lefort'),
  ('Alicia Gonthier'),
  ('Ammar Al Zib'),
  ('Anais Turcotte'),
  ('Anastasia Archontopoulos'),
  ('Andreea Nicolaev'),
  ('Andrew Omalley'),
  ('Angelica Bala'),
  ('Anna Zatokova'),
  ('Arthur Brunel'),
  ('Aurora Dyck'),
  ('Baudouin Dragon'),
  ('Beatrice Ferron'),
  ('Beatrice Langlois'),
  ('Benjamin Outre'),
  ('Brian Helou'),
  ('Cameron Cohen'),
  ('Cameron Levitt'),
  ('Cameron Qayoom-Taylor'),
  ('Cassandra Koppe'),
  ('Cassandra Timotheatos'),
  ('Cassidy Debargis'),
  ('Celestin Noury'),
  ('Charlene Yang'),
  ('Charlotte Ellis Olander'),
  ('Chelsea Banago'),
  ('Christian Buitrago Gutierrez'),
  ('Clara Finnen'),
  ('Colombe Broudehoux'),
  ('Daniel Al Sokhn'),
  ('Daniel Tomov'),
  ('David Astefanoaiei'),
  ('Dimitrios Danassis'),
  ('Elika Khabibullina'),
  ('Eliot Axel Thomas'),
  ('Elliot Debargis'),
  ('Emilio Bautista'),
  ('Emiliya Khabibullina'),
  ('Emily Magee'),
  ('Emma Bilodeau-Cohen'),
  ('Erika Sara Fagnani'),
  ('Eva-Michele-Marcy Schneiderlin'),
  ('Farzad Faeli'),
  ('Fotis Archakis'),
  ('Frederique Therrien'),
  ('Gabrielle Alexa Vendette'),
  ('Gabrielle Dionne Legendre'),
  ('Gabrielle Kelly'),
  ('Gaelle Joseph'),
  ('Grace Brigid Ohara'),
  ('Haley Ross'),
  ('Heidi Aurora Filici-Arenas'),
  ('Ines Amedjout'),
  ('Isaac Brouse-Lillini'),
  ('Isabella Olson'),
  ('Isidora Victoria Cabrera'),
  ('Ivan Lister'),
  ('Jacob Danassis'),
  ('Jade Gagne Lavoie'),
  ('James Tilley'),
  ('Jane Liagre'),
  ('Jasmine Zohra Rappelin'),
  ('Jonathan De Sousa'),
  ('Jose Alberto Gonzalez Frau'),
  ('Joshua Liebman'),
  ('Julian Tayarah'),
  ('Julie Besnos'),
  ('Juliette Brunel'),
  ('Juliette Gillet'),
  ('Kamena Stoeva'),
  ('Karen Betancourt'),
  ('Karl Alvarado'),
  ('Katia Keuylian'),
  ('Kayden Mikkel Bermudez'),
  ('Kayla-Anne Maiorana'),
  ('Khalid Shogar'),
  ('Kiara Petit-Erskine'),
  ('Laura Arcari Boudinet'),
  ('Laura Ferrarelli'),
  ('Lena Yun'),
  ('Liam James Burton'),
  ('Lindsay Muir'),
  ('Linnea Ernedal'),
  ('Livia Rivera'),
  ('Liza Charbonnier'),
  ('Louise Marie Annie Roze'),
  ('Lucciano Zamora-Lavanderos'),
  ('Lucie Marie Avarello'),
  ('Lucy Huart'),
  ('Ludmila Martin'),
  ('Lyes Heulers'),
  ('Mahaut Irion-Dewavrin'),
  ('Mahaut Nieuviarts'),
  ('Manuela Flores Denti'),
  ('Maraya Rodriguez'),
  ('Marc Olivier Gelibet'),
  ('Marcel Mardini'),
  ('Margarita Encarnacion Figuereo'),
  ('Massil Nordine'),
  ('Matthew Liebman'),
  ('Maxence Mauplat'),
  ('Maxime De Castelbajac'),
  ('Maya Ashley Zucker'),
  ('Megan Zucker'),
  ('Melanie Jobin'),
  ('Meliha Molla'),
  ('Michael Brown'),
  ('Mila Georgieva'),
  ('Mitchell Vineberg'),
  ('Mouna Chabchoub'),
  ('Mylene Aubry Moor'),
  ('Naima Vanina Sigouin-Melasco'),
  ('Nairi Tachdjian'),
  ('Nathan Amar'),
  ('Nia Pietrobruno'),
  ('Nicholas Boismenu'),
  ('Nicholas Lamonica'),
  ('Nicolas Papillon'),
  ('Nina Berdzenishvili'),
  ('Noah Anzarut'),
  ('Noah Liebman'),
  ('Nolam Chenevet'),
  ('Paul-Mickael Mardini'),
  ('Philipp Rodionov'),
  ('Pia-Marie Ladores'),
  ('Rachel Bouhdana'),
  ('Raphael Bedart-Lamon'),
  ('Robert-Jun Corpus'),
  ('Roman Stikhin'),
  ('Ryan Scully'),
  ('Salim Ouachem'),
  ('Samantha Van Wingen'),
  ('Sarah Jourdain'),
  ('Sarah Romero'),
  ('Savanna Carpenter'),
  ('Sean Van Frank'),
  ('Shamim Rahman'),
  ('Sofya Kovalenko'),
  ('Sophia Lianova'),
  ('Sophie Anna Maillard'),
  ('Stefannie Taylor Georgoulis'),
  ('Sunny Dimitrova Todorova'),
  ('Sydney Jane Ross'),
  ('Tess Isabel Crombeen'),
  ('Theodora Tanasiciuc'),
  ('Tiesha Caballero'),
  ('Trisha Banago'),
  ('Tyler Van Frank'),
  ('Valentin Marsal'),
  ('Viktoriia Motlokhova'),
  ('Virginie Jobin'),
  ('Yan Turcotte'),
  ('Yanis Heulers'),
  ('Zachary James Lecker'),
  ('Zine Eddine Bouzebra'),
  ('Zoe Brouse-Lillini');

insert into public.party_poll (staff_id)
  select s.id from public.staff s join party_invite i on lower(trim(s.full_name)) = lower(trim(i.name))
  on conflict do nothing;
-- Same people, spelled with accents / differently in the app (run Dec 16):
insert into public.party_poll (staff_id) select id from public.staff
  where full_name ilike any (array['Erika Fagnani','Sunny Todorova','%Noury%','%Therrien%','%Petit%Erskine%','%Aubry Moor%','%Zine Eddine Bouza%'])
  on conflict do nothing;
-- Not in the app on Dec 16: Mitchell Vineberg, Sean Van Frank.

select 'RESULT 148 ok · party poll links: ' || (select count(*) from party_poll)
  || ' · not found in the app: ' || coalesce((select string_agg(i.name, ', ') from party_invite i
       where not exists (select 1 from staff s where lower(trim(s.full_name)) = lower(trim(i.name)))), 'none') as result;
