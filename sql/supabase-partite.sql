-- =====================================================================
-- Torino Club MP — app partite: lettura per ruoli (dicembre 2026)
-- PASSO 1 di 2. Supabase › SQL Editor › New query: incolla tutto e premi Run.
-- Si può rieseguire senza danni: aggiunge funzioni, non tocca i dati salvati
-- e non cambia nulla per chi usa la versione attuale dell'app.
-- Nessuna password o codice va scritto qui dentro.
--
-- Chi vede cosa:
--   dirigente (password dell'annata) → tutto
--   aiutante  (codice della gara)    → quello che serve a segnare la partita;
--                                      niente relazioni e compleanni
--   tutti gli altri                  → gare, risultati e convocati; niente
--                                      minuti e marcatori, relazioni e compleanni
-- Il passo 2 (sql/supabase-partite-chiusura.sql) si fa dopo, ad app aggiornata.
-- =====================================================================

begin;

-- Controllo iniziale: se il database non è come previsto si ferma qui, senza cambiare nulla.
do $$
begin
  -- rilanciare questo dopo gli allenamenti riaprirebbe i dati a chi non ha il codice
  if to_regclass('public.partite_accessi') is not null then
    raise exception 'Mi fermo: qui c''è già la versione con allenamenti e codici. Usa sql/supabase-allenamenti.sql. Non è cambiato nulla.';
  end if;
  if to_regprocedure('public.salva_stato(text,text,jsonb)') is null then
    raise exception 'Mi fermo: salva_stato(text, text, jsonb) non esiste in questa forma. Non è cambiato nulla.';
  end if;
  if (select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'chiavi'
        and column_name in ('id', 'chiave', 'chiave_gara')) <> 3 then
    raise exception 'Mi fermo: la tabella chiavi non ha le colonne id, chiave, chiave_gara. Non è cambiato nulla.';
  end if;
  if (select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'stato' and data_type = 'jsonb'
        and column_name = 'dati') <> 1 then
    raise exception 'Mi fermo: la colonna dati della tabella stato non è jsonb. Non è cambiato nulla.';
  end if;
end $$;

-- Dall'oggetto p tiene solo i campi elencati.
create or replace function public.partite_solo(p jsonb, p_campi text[])
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
  where e.key = any (p_campi)
$$;

-- Un elenco, oppure un elenco vuoto se il campo manca.
create or replace function public.partite_elenco(p jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end
$$;

create or replace function public.partite_ruolo(p_id text, p_chiave text)
returns text language sql stable set search_path = '' as $$
  select case
    when coalesce(p_chiave, '') = '' then 'pubblico'
    when exists (select 1 from public.chiavi c where c.id = p_id and c.chiave = p_chiave) then 'dirigente'
    when exists (select 1 from public.chiavi c where c.id = p_id and c.chiave_gara = p_chiave) then 'aiutante'
    else 'pubblico' end
$$;

-- Una gara per il pubblico. I campi sono elencati uno a uno: un campo nuovo resta
-- riservato finché non lo si aggiunge qui (e in CAMPI_GARA dentro index.html).
create or replace function public.partite_gara_pubblica(m jsonb, p_campo boolean)
returns jsonb language sql immutable set search_path = '' as $$
  select public.partite_solo(m, array['id','mod','date','opponent','home','address','meetTime',
           'kickoffTime','type','tournament','torneoId','fase','status','squad','periods','durata',
           'cur','clocks','closedAt','notes','rigori'])
    || jsonb_build_object(
      'lineup', '{}'::jsonb,
      'subs', '[]'::jsonb,
      'goals', coalesce((select jsonb_agg(public.partite_solo(g.value, array['id','team','period']) order by g.ordinality)
                         from jsonb_array_elements(public.partite_elenco(m->'goals')) with ordinality g), '[]'::jsonb),
      -- solo chi è in campo adesso, senza orari, e solo se il dirigente mostra il campo ai genitori
      'stints', case when p_campo and m->>'status' = 'live' then
          coalesce((select jsonb_agg(jsonb_build_object('pid', s.value->'pid', 'p', s.value->'p', 'from', 0, 'to', null) order by s.ordinality)
                    from jsonb_array_elements(public.partite_elenco(m->'stints')) with ordinality s
                    where coalesce(s.value->'to', 'null'::jsonb) = 'null'::jsonb
                      and s.value->'p' = coalesce(m->'cur', '1'::jsonb)), '[]'::jsonb)
        else '[]'::jsonb end)
$$;

create or replace function public.partite_torneo_pubblico(t jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select public.partite_solo(t, array['id','mod','nome','date','home','address','meetTime','notes',
           'regole','squad','status','periodi','durata','posizione','nota','closedAt','creato'])
$$;

-- L'archivio di un'annata, ridotto secondo il ruolo.
create or replace function public.partite_vista(d jsonb, p_ruolo text)
returns jsonb language sql immutable set search_path = '' as $$
  select case p_ruolo
    when 'dirigente' then d - 'vista'
    when 'aiutante' then d || jsonb_build_object(
      'vista', 'aiutante',
      'roster', coalesce((select jsonb_agg(x.value - 'bd' order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'roster')) with ordinality x), '[]'::jsonb),
      'matches', coalesce((select jsonb_agg(x.value - 'relazione' order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'matches')) with ordinality x), '[]'::jsonb),
      'tornei', coalesce((select jsonb_agg(x.value - 'relazione' order by x.ordinality)
                 from jsonb_array_elements(public.partite_elenco(d->'tornei')) with ordinality x), '[]'::jsonb))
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

-- Rimette nelle gare (o nei tornei) in arrivo le relazioni che il server ha già.
create or replace function public.partite_rimetti_relazioni(p_nuovi jsonb, p_salvati jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg((n.value - 'relazione') || coalesce(
           (select jsonb_build_object('relazione', v.value->'relazione')
            from jsonb_array_elements(public.partite_elenco(p_salvati)) v
            where v.value->>'id' = n.value->>'id' and v.value ? 'relazione' limit 1), '{}'::jsonb)
         order by n.ordinality), '[]'::jsonb)
  from jsonb_array_elements(public.partite_elenco(p_nuovi)) with ordinality n
$$;

-- ---------------------------------------------------------------------
-- Le quattro funzioni che usano le pagine
-- ---------------------------------------------------------------------

-- Lettura di un'annata. Senza chiave, o con una chiave sbagliata, risponde con la vista pubblica.
create or replace function public.partite_leggi(p_id text, p_chiave text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('ruolo', r.ruolo, 'aggiornato', s.aggiornato,
                               'dati', public.partite_vista(coalesce(s.dati, '{}'::jsonb), r.ruolo))
     from public.stato s where s.id = p_id),
    jsonb_build_object('ruolo', r.ruolo, 'aggiornato', null, 'dati', null))
  from (select public.partite_ruolo(p_id, p_chiave) as ruolo) r
$$;

-- Salvataggio: passa sempre da salva_stato, che continua a controllare la chiave.
-- L'aiutante non riceve relazioni e compleanni: qui si rimettono quelli del server,
-- così il suo telefono non può cancellarli.
create or replace function public.partite_salva(p_id text, p_chiave text, p_dati jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ruolo text := public.partite_ruolo(p_id, p_chiave);
  v_ora jsonb;
  v_dati jsonb := p_dati;
begin
  if v_ruolo = 'pubblico' then raise exception 'chiave non valida'; end if;
  if v_ruolo = 'dirigente' then
    -- una copia ridotta non può prendere il posto dell'archivio completo
    if p_dati ? 'vista' then raise exception 'copia ridotta: ricaricare i dati'; end if;
  else
    select s.dati into v_ora from public.stato s where s.id = p_id for update;
    v_ora := coalesce(v_ora, '{}'::jsonb);
    v_dati := (p_dati - array['vista', 'roster', 'rosterMod', 'impostazioni'])
      || public.partite_solo(v_ora, array['roster', 'rosterMod', 'impostazioni'])
      || jsonb_build_object(
        'matches', public.partite_rimetti_relazioni(p_dati->'matches', v_ora->'matches'),
        'tornei', public.partite_rimetti_relazioni(p_dati->'tornei', v_ora->'tornei'));
  end if;
  perform public.salva_stato(p_id, p_chiave, v_dati);
  return jsonb_build_object('ok', true, 'ruolo', v_ruolo);
end
$$;

-- Elenco delle annate, per la prima schermata.
create or replace function public.partite_annate()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(s.id order by s.id), '[]'::jsonb) from public.stato s
$$;

-- Quadro società: gare e risultati di tutte le annate, senza nomi dei ragazzi.
create or replace function public.partite_societa()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'aggiornato', s.aggiornato,
      'dati', jsonb_build_object(
        'rosa', jsonb_array_length(public.partite_elenco(s.dati->'roster')),
        'matches', coalesce((select jsonb_agg((public.partite_gara_pubblica(m.value, false) - 'squad')
                      || jsonb_build_object('convocati', jsonb_array_length(public.partite_elenco(m.value->'squad'))) order by m.ordinality)
                    from jsonb_array_elements(public.partite_elenco(s.dati->'matches')) with ordinality m), '[]'::jsonb),
        'tornei', coalesce((select jsonb_agg((public.partite_torneo_pubblico(t.value) - 'squad' - 'nota')
                      || jsonb_build_object('convocati', jsonb_array_length(public.partite_elenco(t.value->'squad'))) order by t.ordinality)
                    from jsonb_array_elements(public.partite_elenco(s.dati->'tornei')) with ordinality t), '[]'::jsonb)))
    order by s.id desc), '[]'::jsonb)
  from public.stato s
$$;

-- Permessi: dalle pagine si chiamano solo le quattro funzioni qui sopra.
revoke all on function public.partite_solo(jsonb, text[]), public.partite_elenco(jsonb),
  public.partite_ruolo(text, text), public.partite_gara_pubblica(jsonb, boolean),
  public.partite_torneo_pubblico(jsonb), public.partite_vista(jsonb, text),
  public.partite_rimetti_relazioni(jsonb, jsonb), public.partite_leggi(text, text),
  public.partite_salva(text, text, jsonb), public.partite_annate(), public.partite_societa()
  from public, anon, authenticated;
grant execute on function public.partite_leggi(text, text), public.partite_salva(text, text, jsonb),
  public.partite_annate(), public.partite_societa() to anon, authenticated;

commit;

notify pgrst, 'reload schema';
select 'Passo 1 completato' as esito;
