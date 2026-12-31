-- =====================================================================
-- Torino Club MP — app partite: allenamenti, presenze e accessi (gennaio 2027)
-- Supabase › SQL Editor › New query: incolla tutto e premi Run.
-- Va lanciato dopo i due passi di dicembre e PRIMA di approvare la pull request.
-- Si può rieseguire senza perdere nulla: non tocca gare, rosa, piano, presenze e codici.
-- Finché il dirigente non crea il codice dei genitori, i genitori vedono l'app come prima.
-- Nessuna password o codice va scritto qui dentro.
--
-- DOPO, una volta sola, in una query nuova:   select public.partite_societa_password();
-- Risponde con la password della società: apre i dati di tutte le annate. Si vede solo
-- in quel momento, quindi va messa subito nel gestore delle password. Rilanciare quella riga ne
-- crea un'altra e spegne la precedente.
--
-- Chi vede cosa, in più rispetto a prima:
--   società   (password unica)  → tutto, in ogni annata; rinnova anche la password dei dirigenti
--   dirigente (password)        → tutto nella sua annata: piano, presenze, codici
--   mister    (codice suo)      → come il dirigente, nella sua annata
--   genitori  (codice squadra)  → calendario, luoghi e convocati; mai le presenze
--   chi non ha il codice        → solo i risultati (da quando il codice esiste)
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.partite_leggi(text,text)') is null
     or to_regprocedure('public.partite_rimetti_relazioni(jsonb,jsonb)') is null then
    raise exception 'Mi fermo: prima va lanciato sql/supabase-partite.sql. Non è cambiato nulla.';
  end if;
  -- senza il passo 2 i dati si leggerebbero anche senza codice
  if has_table_privilege('anon', 'public.stato', 'select') then
    raise exception 'Mi fermo: prima va lanciato sql/supabase-partite-chiusura.sql. Non è cambiato nulla.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Tabelle. Nessuna si legge con la chiave pubblica: solo tramite le funzioni.
-- ---------------------------------------------------------------------
create table if not exists public.partite_accessi (
  annata   text primary key,
  genitori text,
  mister   text
);
-- Della password della società si conserva solo l'impronta: da qui non si può rileggere.
create table if not exists public.partite_amministra (
  unica boolean primary key default true check (unica),
  impronta text not null, creata timestamptz not null default now()
);
-- Un giorno fisso della settimana. Con dal = al è un allenamento singolo.
create table if not exists public.partite_piano (
  annata text not null, id text not null,
  giorno int not null check (giorno between 1 and 7),       -- 1 = lunedì
  inizio text not null, fine text not null default '',
  luogo text not null default '', indirizzo text not null default '',
  dal date, al date,
  primary key (annata, id)
);
create table if not exists public.partite_pause (
  annata text not null, id text not null,
  dal date not null, al date not null, testo text not null default '',
  primary key (annata, id)
);
-- Quello che cambia in una sola data: annullato, spostato, altro campo.
create table if not exists public.partite_date (
  annata text not null, piano text not null, data date not null,
  annullato boolean not null default false, nuova_data date,
  inizio text not null default '', fine text not null default '',
  luogo text not null default '', indirizzo text not null default '', nota text not null default '',
  primary key (annata, piano, data)
);
-- Solo chi c'era e chi mancava. Il motivo dell'assenza non esiste di proposito.
create table if not exists public.partite_presenze (
  annata text not null, piano text not null, data date not null,
  presenti text[] not null default '{}', assenti text[] not null default '{}',
  autore text not null, aggiornato timestamptz not null default now(),
  primary key (annata, piano, data)
);
-- Password sbagliate nella schermata iniziale: solo impronte accorciate, si svuota da sola.
create table if not exists public.partite_tentativi (
  origine text not null, prova text not null, quando timestamptz not null default now(),
  primary key (origine, prova)
);
alter table public.partite_tentativi enable row level security;
alter table public.partite_accessi  enable row level security;
alter table public.partite_amministra enable row level security;
alter table public.partite_piano    enable row level security;
alter table public.partite_pause    enable row level security;
alter table public.partite_date     enable row level security;
alter table public.partite_presenze enable row level security;
revoke all on public.partite_accessi, public.partite_amministra, public.partite_piano, public.partite_pause,
  public.partite_date, public.partite_presenze, public.partite_tentativi from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Ruoli
-- ---------------------------------------------------------------------
create or replace function public.partite_impronta(p text)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to('torino-club:' || p, 'UTF8')), 'hex')
$$;
create or replace function public.partite_e_societa(p_chiave text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_chiave, '') <> '' and exists (
    select 1 from public.partite_amministra a where a.impronta = public.partite_impronta(p_chiave))
$$;
-- Si lancia solo da Supabase: le pagine non possono chiamarla.
create or replace function public.partite_societa_password()
returns text language plpgsql set search_path = '' as $$
declare v text;
begin
  -- 24 caratteri casuali: non si indovinano per tentativi
  v := left(encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'), 24);
  insert into public.partite_amministra (unica, impronta) values (true, public.partite_impronta(v))
  on conflict (unica) do update set impronta = excluded.impronta, creata = now();
  return v;
end
$$;

-- La società ha in ogni annata il ruolo del dirigente.
create or replace function public.partite_ruolo(p_id text, p_chiave text)
returns text language sql stable set search_path = '' as $$
  select case
    when coalesce(p_chiave, '') <> '' and exists (select 1 from public.chiavi c where c.id = p_id and c.chiave = p_chiave) then 'dirigente'
    when public.partite_e_societa(p_chiave) then 'dirigente'
    when coalesce(p_chiave, '') <> '' and exists (select 1 from public.partite_accessi a where a.annata = p_id and a.mister = p_chiave) then 'mister'
    when coalesce(p_chiave, '') <> '' and exists (select 1 from public.chiavi c where c.id = p_id and c.chiave_gara = p_chiave) then 'aiutante'
    when coalesce(p_chiave, '') <> '' and exists (select 1 from public.partite_accessi a where a.annata = p_id and a.genitori = p_chiave) then 'genitore'
    -- da quando esiste il codice dei genitori, chi non lo ha vede solo i risultati
    when exists (select 1 from public.partite_accessi a where a.annata = p_id and a.genitori is not null) then 'ospite'
    else 'pubblico' end
$$;

-- La schermata iniziale: una password sola, e da quella si capiscono annata e ruolo.
-- Dopo 20 password diverse sbagliate in 15 minuti dalla stessa rete (500 in tutto) si aspetta.
-- Chi è già entrato non passa da qui: il blocco non lo tocca.
create or replace function public.partite_entra(p_password text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v text := btrim(coalesce(p_password, '')); v_prova text; esito jsonb; testate jsonb; da text;
begin
  if v = '' or length(v) > 200 then return '{"accessi":[]}'::jsonb; end if;
  begin testate := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then testate := null; end;
  da := left(public.partite_impronta(coalesce(testate->>'cf-connecting-ip', split_part(testate->>'x-forwarded-for', ',', 1), '')), 16);
  delete from public.partite_tentativi where quando < now() - interval '15 minutes';
  if (select count(*) from public.partite_tentativi where origine = da) >= 20
     or (select count(*) from public.partite_tentativi) >= 500 then
    return '{"accessi":[],"bloccato":true}'::jsonb;
  end if;
  -- la tastiera del telefono può mettere la maiuscola iniziale
  foreach v_prova in array array[v, lower(v)] loop
    if public.partite_e_societa(v_prova) then return jsonb_build_object('societa', true, 'password', v_prova, 'accessi', '[]'::jsonb); end if;
    select jsonb_agg(jsonb_build_object('annata', s.id, 'ruolo', r.ruolo) order by s.id) into esito
      from public.stato s cross join lateral (select public.partite_ruolo(s.id, v_prova) as ruolo) r
      where r.ruolo in ('dirigente', 'mister', 'aiutante', 'genitore');
    if esito is not null then return jsonb_build_object('password', v_prova, 'accessi', esito); end if;
  end loop;
  insert into public.partite_tentativi (origine, prova) values (da, left(public.partite_impronta(da || v), 16))
    on conflict (origine, prova) do nothing;
  return '{"accessi":[]}'::jsonb;
end
$$;

create or replace function public.partite_vista(d jsonb, p_ruolo text)
returns jsonb language sql immutable set search_path = '' as $$
  select case p_ruolo
    when 'dirigente' then d - 'vista'
    when 'mister' then d - 'vista'
    when 'aiutante' then d || jsonb_build_object(
      'vista', 'aiutante',
      'roster', coalesce((select jsonb_agg(x.value - 'bd' order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'roster')) with ordinality x), '[]'::jsonb),
      'matches', coalesce((select jsonb_agg(x.value - 'relazione' order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'matches')) with ordinality x), '[]'::jsonb),
      'tornei', coalesce((select jsonb_agg(x.value - 'relazione' order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'tornei')) with ordinality x), '[]'::jsonb))
    -- senza codice: gare finite e risultati; niente nomi, luoghi, orari e testi liberi
    when 'ospite' then public.partite_solo(d, array['version']) || jsonb_build_object(
      'vista', 'ospite', 'roster', '[]'::jsonb,
      'matches', coalesce((select jsonb_agg(public.partite_gara_pubblica(x.value, false)
                     - array['address','meetTime','kickoffTime','notes','clocks'] || '{"squad":[]}'::jsonb order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'matches')) with ordinality x
                 where x.value->>'status' = 'done'), '[]'::jsonb),
      'tornei', coalesce((select jsonb_agg(public.partite_torneo_pubblico(x.value)
                     - array['address','meetTime','notes','regole','nota'] || '{"squad":[]}'::jsonb order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'tornei')) with ordinality x
                 where x.value->>'status' = 'chiuso'), '[]'::jsonb))
    else public.partite_solo(d, array['version','rosterMod','impostazioni']) || jsonb_build_object(
      'vista', 'pubblica',
      'roster', coalesce((select jsonb_agg(public.partite_solo(x.value, array['id','name','ruolo']) order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'roster')) with ordinality x), '[]'::jsonb),
      'matches', coalesce((select jsonb_agg(public.partite_gara_pubblica(x.value,
                   coalesce(d->'impostazioni'->'mostraCampo' = 'true'::jsonb, false)) order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'matches')) with ordinality x), '[]'::jsonb),
      'tornei', coalesce((select jsonb_agg(public.partite_torneo_pubblico(x.value) order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'tornei')) with ordinality x), '[]'::jsonb))
    end
$$;

create or replace function public.partite_leggi(p_id text, p_chiave text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('ruolo', r.ruolo, 'aggiornato', s.aggiornato,
                               'dati', public.partite_vista(coalesce(s.dati, '{}'::jsonb), r.ruolo))
     from public.stato s where s.id = p_id),
    jsonb_build_object('ruolo', r.ruolo, 'aggiornato', null, 'dati', null))
    || case when public.partite_e_societa(p_chiave) then '{"societa":true}'::jsonb else '{}'::jsonb end
  from (select public.partite_ruolo(p_id, p_chiave) as ruolo) r
$$;

-- Salvataggio di gare e rosa: passa sempre da salva_stato.
create or replace function public.partite_salva(p_id text, p_chiave text, p_dati jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ruolo text := public.partite_ruolo(p_id, p_chiave);
  v_chiave text := p_chiave;
  v_ora jsonb;
  v_dati jsonb := p_dati;
begin
  if v_ruolo not in ('dirigente', 'mister', 'aiutante') then raise exception 'chiave non valida'; end if;
  if v_ruolo in ('dirigente', 'mister') then
    -- una copia ridotta non può prendere il posto dell'archivio completo
    if p_dati ? 'vista' then raise exception 'copia ridotta: ricaricare i dati'; end if;
    -- salva_stato conosce solo la password dell'annata: mister e società passano da qui
    select c.chiave into v_chiave from public.chiavi c where c.id = p_id;
    if v_chiave is null then raise exception 'annata inesistente'; end if;
  else
    select s.dati into v_ora from public.stato s where s.id = p_id for update;
    v_ora := coalesce(v_ora, '{}'::jsonb);
    v_dati := (p_dati - array['vista', 'roster', 'rosterMod', 'impostazioni'])
      || public.partite_solo(v_ora, array['roster', 'rosterMod', 'impostazioni'])
      || jsonb_build_object(
        'matches', public.partite_rimetti_relazioni(p_dati->'matches', v_ora->'matches'),
        'tornei', public.partite_rimetti_relazioni(p_dati->'tornei', v_ora->'tornei'));
  end if;
  perform public.salva_stato(p_id, v_chiave, v_dati);
  return jsonb_build_object('ok', true, 'ruolo', v_ruolo);
end
$$;

-- Quadro società: dove esiste il codice dei genitori spariscono ritrovo, orario, indirizzo e note.
create or replace function public.partite_societa()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'aggiornato', s.aggiornato,
      'dati', jsonb_build_object(
        'rosa', jsonb_array_length(public.partite_elenco(s.dati->'roster')),
        'matches', coalesce((select jsonb_agg((public.partite_gara_pubblica(m.value, false) - 'squad' - r.via)
                      || jsonb_build_object('convocati', jsonb_array_length(public.partite_elenco(m.value->'squad'))) order by m.ordinality)
                    from jsonb_array_elements(public.partite_elenco(s.dati->'matches')) with ordinality m), '[]'::jsonb),
        'tornei', coalesce((select jsonb_agg((public.partite_torneo_pubblico(t.value) - 'squad' - 'nota' - r.via)
                      || jsonb_build_object('convocati', jsonb_array_length(public.partite_elenco(t.value->'squad'))) order by t.ordinality)
                    from jsonb_array_elements(public.partite_elenco(s.dati->'tornei')) with ordinality t), '[]'::jsonb)))
    order by s.id desc), '[]'::jsonb)
  from public.stato s
  cross join lateral (select case when exists (select 1 from public.partite_accessi a where a.annata = s.id and a.genitori is not null)
    then array['address','meetTime','kickoffTime','notes','regole'] else array[]::text[] end as via) r
$$;

-- ---------------------------------------------------------------------
-- Allenamenti
-- ---------------------------------------------------------------------
-- Tutto quello che il ruolo può vedere. Senza codice non risponde nulla di utile.
create or replace function public.partite_allenamenti(p_id text, p_chiave text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ruolo text := public.partite_ruolo(p_id, p_chiave);
  v jsonb := jsonb_build_object('ruolo', v_ruolo);
begin
  if v_ruolo not in ('dirigente', 'mister', 'genitore') then return v; end if;
  v := v || jsonb_build_object(
    'piano', coalesce((select jsonb_agg(to_jsonb(p) - 'annata' order by p.giorno, p.inizio, p.id) from public.partite_piano p where p.annata = p_id), '[]'::jsonb),
    'pause', coalesce((select jsonb_agg(to_jsonb(p) - 'annata' order by p.dal, p.id) from public.partite_pause p where p.annata = p_id), '[]'::jsonb),
    'date',  coalesce((select jsonb_agg(to_jsonb(p) - 'annata' order by p.data, p.piano) from public.partite_date p where p.annata = p_id), '[]'::jsonb));
  if v_ruolo in ('dirigente', 'mister') then
    v := v || jsonb_build_object('presenze', coalesce((
      select jsonb_agg(to_jsonb(p) - 'annata' order by p.data, p.piano) from public.partite_presenze p where p.annata = p_id), '[]'::jsonb),
      'societa', public.partite_e_societa(p_chiave),
      'accessi', coalesce((
      select jsonb_build_object('genitori', a.genitori, 'mister', a.mister) from public.partite_accessi a where a.annata = p_id),
      '{"genitori":null,"mister":null}'::jsonb));
  end if;
  return v;
end
$$;

create or replace function public.partite_ora(p text, p_obbligatoria boolean default false)
returns text language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(p, '') = '' then
    if p_obbligatoria then raise exception 'manca l''orario di inizio'; end if;
    return '';
  end if;
  if p !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'orario non valido'; end if;
  return p;
end
$$;

create or replace function public.partite_allenamenti_salva(p_id text, p_chiave text, p_azione text, p_dati jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ruolo text := public.partite_ruolo(p_id, p_chiave);
  v_oggi date := (now() at time zone 'Europe/Rome')::date;
  v_id text := nullif(left(coalesce(p_dati->>'id', ''), 40), '');
  v_piano text := left(coalesce(p_dati->>'piano', ''), 40);
  v_data date := nullif(p_dati->>'data', '')::date;
  v_dal date := nullif(p_dati->>'dal', '')::date;
  v_al date := nullif(p_dati->>'al', '')::date;
  v_codice text;
  v_riga public.partite_piano;
begin
  if v_ruolo not in ('dirigente', 'mister') then raise exception 'chiave non valida'; end if;
  if not exists (select 1 from public.chiavi where id = p_id) then raise exception 'annata inesistente'; end if;
  if v_dal > v_al then raise exception 'la data di fine viene prima di quella di inizio'; end if;

  if p_azione = 'piano' then
    if v_id is null then raise exception 'manca il riferimento'; end if;
    select * into v_riga from public.partite_piano where annata = p_id and id = v_id;
    -- cambiare giorno della settimana non deve spostare gli allenamenti già fatti
    if found and v_riga.giorno <> (p_dati->>'giorno')::int and (v_riga.dal is null or v_riga.dal < v_oggi) then
      update public.partite_piano set al = v_oggi - 1 where annata = p_id and id = v_id;
      delete from public.partite_date where annata = p_id and piano = v_id and data >= v_oggi;
      v_id := left(v_id, 30) || '-' || to_char(now(), 'YYMMDDHH24MI');
      v_dal := greatest(v_dal, v_oggi);
    end if;
    insert into public.partite_piano (annata, id, giorno, inizio, fine, luogo, indirizzo, dal, al)
    values (p_id, v_id, (p_dati->>'giorno')::int, public.partite_ora(p_dati->>'inizio', true), public.partite_ora(p_dati->>'fine'),
            left(coalesce(p_dati->>'luogo', ''), 80), left(coalesce(p_dati->>'indirizzo', ''), 160), v_dal, v_al)
    on conflict (annata, id) do update set giorno = excluded.giorno, inizio = excluded.inizio, fine = excluded.fine,
      luogo = excluded.luogo, indirizzo = excluded.indirizzo, dal = excluded.dal, al = excluded.al;

  elsif p_azione = 'togli_piano' then
    -- se ci sono presenze il passato resta: il giorno finisce ieri
    if exists (select 1 from public.partite_presenze where annata = p_id and piano = v_id) then
      update public.partite_piano set al = least(al, v_oggi - 1) where annata = p_id and id = v_id;
      delete from public.partite_date where annata = p_id and piano = v_id and data >= v_oggi;
    else
      delete from public.partite_date where annata = p_id and piano = v_id;
      delete from public.partite_piano where annata = p_id and id = v_id;
    end if;

  elsif p_azione = 'pausa' then
    if v_id is null or v_dal is null or v_al is null then raise exception 'servono le due date della pausa'; end if;
    insert into public.partite_pause (annata, id, dal, al, testo)
    values (p_id, v_id, v_dal, v_al, left(coalesce(p_dati->>'testo', ''), 80))
    on conflict (annata, id) do update set dal = excluded.dal, al = excluded.al, testo = excluded.testo;

  elsif p_azione = 'togli_pausa' then
    delete from public.partite_pause where annata = p_id and id = v_id;

  elsif p_azione in ('data', 'ripristina', 'presenze') then
    if v_data is null or not exists (select 1 from public.partite_piano where annata = p_id and id = v_piano) then
      raise exception 'allenamento non trovato'; end if;
    if p_azione = 'ripristina' then
      delete from public.partite_date where annata = p_id and piano = v_piano and data = v_data;
    elsif p_azione = 'data' then
      insert into public.partite_date (annata, piano, data, annullato, nuova_data, inizio, fine, luogo, indirizzo, nota)
      values (p_id, v_piano, v_data, coalesce((p_dati->>'annullato')::boolean, false), nullif(p_dati->>'nuova_data', '')::date,
              public.partite_ora(p_dati->>'inizio'), public.partite_ora(p_dati->>'fine'),
              left(coalesce(p_dati->>'luogo', ''), 80), left(coalesce(p_dati->>'indirizzo', ''), 160), left(coalesce(p_dati->>'nota', ''), 120))
      on conflict (annata, piano, data) do update set annullato = excluded.annullato, nuova_data = excluded.nuova_data,
        inizio = excluded.inizio, fine = excluded.fine, luogo = excluded.luogo, indirizzo = excluded.indirizzo, nota = excluded.nota;
    else
      insert into public.partite_presenze (annata, piano, data, presenti, assenti, autore, aggiornato)
      select p_id, v_piano, v_data,
        coalesce((select array_agg(left(x, 40)) from jsonb_array_elements_text(public.partite_elenco(p_dati->'presenti')) x), '{}'),
        coalesce((select array_agg(left(x, 40)) from jsonb_array_elements_text(public.partite_elenco(p_dati->'assenti')) x), '{}'),
        case when public.partite_e_societa(p_chiave) then 'societa' else v_ruolo end, now()
      on conflict (annata, piano, data) do update set presenti = excluded.presenti, assenti = excluded.assenti,
        autore = excluded.autore, aggiornato = excluded.aggiornato;
    end if;

  elsif p_azione = 'codice' then
    v_codice := nullif(lower(trim(coalesce(p_dati->>'codice', ''))), '');
    if v_codice is not null and v_codice !~ '^[a-z0-9]{8,20}$' then raise exception 'codice troppo corto o con caratteri non ammessi'; end if;
    if v_codice is not null and (public.partite_e_societa(v_codice) or exists (select 1 from public.chiavi c where c.id = p_id and v_codice in (c.chiave, c.chiave_gara))
       or exists (select 1 from public.partite_accessi a where a.annata = p_id and v_codice in (a.genitori, a.mister))) then
      raise exception 'codice già usato'; end if;
    insert into public.partite_accessi (annata) values (p_id) on conflict (annata) do nothing;
    if p_dati->>'chi' = 'genitori' then update public.partite_accessi set genitori = v_codice where annata = p_id;
    elsif p_dati->>'chi' = 'mister' then update public.partite_accessi set mister = v_codice where annata = p_id;
    elsif p_dati->>'chi' = 'aiutante' then update public.chiavi set chiave_gara = v_codice where id = p_id;
    elsif p_dati->>'chi' = 'dirigente' then
      if not public.partite_e_societa(p_chiave) then raise exception 'la password del dirigente la rinnova solo la società'; end if;
      if v_codice is null then raise exception 'la password del dirigente non si può togliere'; end if;
      update public.chiavi set chiave = v_codice where id = p_id;
    else raise exception 'accesso sconosciuto'; end if;
    -- il mister che rinnova il proprio codice continua con quello nuovo
    if v_ruolo = 'mister' and p_dati->>'chi' = 'mister' then return public.partite_allenamenti(p_id, v_codice); end if;

  else raise exception 'azione sconosciuta'; end if;
  return public.partite_allenamenti(p_id, p_chiave);
end
$$;

-- Permessi: dalle pagine si chiamano solo queste funzioni.
revoke all on function public.partite_ruolo(text, text), public.partite_vista(jsonb, text),
  public.partite_impronta(text), public.partite_e_societa(text), public.partite_societa_password(),
  public.partite_entra(text), public.partite_leggi(text, text), public.partite_ora(text, boolean),
  public.partite_salva(text, text, jsonb), public.partite_societa(),
  public.partite_allenamenti(text, text), public.partite_allenamenti_salva(text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.partite_entra(text), public.partite_leggi(text, text), public.partite_salva(text, text, jsonb), public.partite_societa(),
  public.partite_allenamenti(text, text), public.partite_allenamenti_salva(text, text, text, jsonb)
  to anon, authenticated;

commit;

notify pgrst, 'reload schema';
select 'Allenamenti e accessi: completato' as esito;
