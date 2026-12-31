-- =====================================================================
-- Torino Club MP — app partite: PASSO 2 di 2
-- Da lanciare SOLO dopo aver approvato la pull request e controllato che
-- app e quadro società funzionino. Si può rieseguire senza danni.
--
-- Da qui in poi le pagine leggono solo tramite le funzioni partite_*.
-- Chi ha ancora aperta la versione vecchia deve chiudere e riaprire la pagina.
--
-- Per tornare indietro:  grant select on public.stato to anon, authenticated;
-- =====================================================================

begin;
do $$
begin
  if to_regprocedure('public.partite_leggi(text,text)') is null then
    raise exception 'Mi fermo: prima va lanciato sql/supabase-partite.sql. Non è cambiato nulla.';
  end if;
  if exists (select 1 from pg_catalog.pg_proc f join pg_catalog.pg_namespace n on n.oid = f.pronamespace
             where n.nspname = 'public' and not f.prosecdef
               and f.proname in ('salva_stato', 'crea_squadra', 'cambia_codice_gara')) then
    raise exception 'Mi fermo: una funzione di scrittura usa i permessi del telefono e smetterebbe di funzionare. Non è cambiato nulla.';
  end if;
end $$;
revoke all on public.stato from public, anon, authenticated;
revoke all on public.chiavi from public, anon, authenticated;
commit;

select 'Passo 2 completato' as esito;
