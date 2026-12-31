// Database finto dell'app partite, con una squadra inventata. salva_stato qui è una
// ricostruzione: quella vera vive su Supabase e non è in questo repository.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const leggi = f => fs.readFileSync(new URL('../sql/' + f, import.meta.url), 'utf8').replace(/^notify .*$/m, '');
export const PASSO1 = leggi('supabase-partite.sql'), PASSO2 = leggi('supabase-partite-chiusura.sql'), PASSO3 = leggi('supabase-allenamenti.sql');
export const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
export const DATI = {
  version: 4, rosterMod: 1, deleted: {}, impostazioni: { mostraCampo: true, mod: 1 },
  roster: [{ id: 'r1', name: 'Prova Uno', bd: '03-14', ruolo: 'P' }, { id: 'r2', name: 'Prova Due', bd: '07-02', ruolo: 'D' }, { id: 'r3', name: 'Prova Tre' }],
  matches: [
    { id: 'm1', mod: 10, date: '2026-10-03', opponent: 'Finti FC', home: true, address: '', meetTime: '', kickoffTime: '', notes: '', type: 'campionato', tournament: '',
      status: 'done', squad: ['r1', 'r2', 'r3'], periods: 3, durata: 15, cur: 3, closedAt: 5, lineup: { r1: [1, 2, 3], r2: [1], r3: [2] },
      stints: [{ pid: 'r1', p: 1, from: 0, to: 900 }, { pid: 'r2', p: 1, from: 0, to: 300 }], clocks: { 1: { el: 900, st: null } },
      goals: [{ id: 'g1', team: 'us', playerId: 'r2', period: 1 }, { id: 'g2', team: 'them', playerId: null, period: 2 }],
      subs: [{ id: 'c1', in: 'r3', out: 'r2', p: 1, sec: 300 }], relazione: { dirigente: 'Dirigente Finto', infortuni: 'SEGRETO-INFORTUNIO' }, campoNuovo: 'SEGRETO-FUTURO' },
    { id: 'm2', mod: 11, date: oggi, opponent: 'Inventati', home: true, address: '', meetTime: '', kickoffTime: '15:00', notes: 'Borraccia', type: 'amichevole', tournament: '',
      status: 'live', squad: ['r1', 'r2'], periods: 3, durata: 15, cur: 1, lineup: { r1: [1], r2: [1] },
      stints: [{ pid: 'r1', p: 1, from: 17, to: null }, { pid: 'r2', p: 1, from: 0, to: 200 }], clocks: { 1: { el: 300, st: null } },
      goals: [{ id: 'g3', team: 'us', playerId: 'r1', period: 1 }], subs: [] },
  ],
  tornei: [{ id: 't1', mod: 5, nome: 'Torneo Finto', date: '2027-01-10', home: false, address: '', meetTime: '09:00', notes: '', regole: '', squad: ['r1', 'r3'], status: 'aperto', creato: 1, relazione: { infortuni: 'SEGRETO-TORNEO' } }],
};
export async function dbPartite({ passo1 = true, passo3 = false } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create table public.stato (id text primary key, dati jsonb, aggiornato timestamptz default now());
    create table public.chiavi (id text primary key, chiave text, chiave_gara text);
    grant select on public.stato to anon;
    insert into public.chiavi values ('2015','pwd-dirigente','cod-aiutante'), ('2016','pwd-nuova',null);
    insert into public.stato values ('2016','{}'::jsonb);
    create function public.salva_stato(p_id text, p_chiave text, p_dati jsonb) returns void
    language plpgsql security definer set search_path = '' as $$
    begin
      if not exists (select 1 from public.chiavi c where c.id = p_id and (c.chiave = p_chiave or c.chiave_gara = p_chiave)) then
        raise exception 'chiave non valida'; end if;
      update public.stato set dati = p_dati, aggiornato = now() where id = p_id;
    end $$;`);
  await db.query('insert into public.stato values ($1, $2)', ['2015', JSON.stringify(DATI)]);
  if (passo1) await db.exec(PASSO1);
  if (passo3) { await db.exec(PASSO2); await db.exec(PASSO3); }
  return db;
}
// ogni chiamata gira con i permessi dei telefoni (ruolo anon), come su Supabase
export const comeAnon = (db, sql, p = []) => db.transaction(async tx => { await tx.exec('set local role anon'); return (await tx.query(sql, p)).rows; });
export const chiama = async (db, fn, args) => {
  const k = Object.keys(args);
  return (await comeAnon(db, `select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(',')}) as r`, k.map(x => args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])))[0].r;
};
export const archivio = async db => (await db.query(`select dati from public.stato where id = '2015'`)).rows[0].dati;
