// Collaudo di sql/supabase-partite.sql: chi legge cosa, e chi non può cancellare cosa.
import { dbPartite, chiama, comeAnon, archivio, DATI, PASSO1, PASSO2 } from './db-partite.mjs';
const ok = (c, m) => { if (!c) { console.error('FALLITO:', m); process.exitCode = 1; } else console.log('ok -', m); };
const rifiuta = async (f, m) => { try { await f(); ok(false, m); } catch (e) { ok(true, m + ' (' + e.message + ')'); } };
const uguale = (a, b) => { const o = x => x && typeof x === 'object' ? Array.isArray(x) ? x.map(o) : Object.fromEntries(Object.keys(x).sort().map(k => [k, o(x[k])])) : x; return JSON.stringify(o(a)) === JSON.stringify(o(b)); };
const db = await dbPartite();
const leggi = k => chiama(db, 'partite_leggi', { p_id: '2015', p_chiave: k });
const salva = (k, d) => chiama(db, 'partite_salva', { p_id: '2015', p_chiave: k, p_dati: d });
await db.exec(PASSO1); ok(uguale(await archivio(db), DATI), 'il passo 1 si riesegue e non tocca i dati');

const pub = await leggi(null), t = JSON.stringify(pub);
ok(pub.ruolo === 'pubblico' && pub.dati.vista === 'pubblica', 'senza chiave: vista pubblica');
ok(!/SEGRETO|relazione|"bd"|playerId|campoNuovo|Dirigente Finto/.test(t), 'pubblico: niente relazioni, compleanni, marcatori e campi non elencati');
ok(pub.dati.matches.every(m => uguale(m.lineup, {}) && uguale(m.subs, [])) && pub.dati.matches[0].stints.length === 0, 'pubblico: niente minuti e cambi');
ok(uguale(pub.dati.matches[1].stints, [{ pid: 'r1', p: 1, from: 0, to: null }]), 'pubblico: in diretta solo chi è in campo ora, senza orari');
ok(pub.dati.matches[0].goals.length === 2 && pub.dati.matches[0].squad.length === 3 && pub.dati.roster[0].name === 'Prova Uno' && pub.dati.tornei[0].nome === 'Torneo Finto', 'pubblico: restano risultati, convocati e tornei');
ok((await leggi('sbagliata')).ruolo === 'pubblico' && (await leggi('')).ruolo === 'pubblico', 'chiave sbagliata o vuota: vista pubblica');
await db.query(`update public.stato set dati = jsonb_set(dati, '{impostazioni,mostraCampo}', 'false') where id='2015'`);
ok((await leggi(null)).dati.matches[1].stints.length === 0, 'campo nascosto ai genitori: nemmeno chi è in campo');
await db.query(`update public.stato set dati = jsonb_set(dati, '{impostazioni,mostraCampo}', 'true') where id='2015'`);

const dir = await leggi('pwd-dirigente'); ok(dir.ruolo === 'dirigente' && uguale(dir.dati, DATI), 'dirigente: archivio completo e identico');
const aiu = await leggi('cod-aiutante');
ok(aiu.ruolo === 'aiutante' && !/SEGRETO-(INF|TOR)|relazione|"bd"/.test(JSON.stringify(aiu.dati)) && aiu.dati.matches[0].stints.length === 2, 'aiutante: minuti sì, relazioni e compleanni no');

const mod = structuredClone(aiu.dati);
mod.matches[1].goals.push({ id: 'g9', team: 'us', playerId: 'r2', period: 1 }); mod.matches[1].mod = 99;
mod.matches.push({ id: 'm3', mod: 1, torneoId: 't1', status: 'convocata', squad: ['r1'], goals: [], lineup: {} }); mod.roster = []; mod.impostazioni = {};
await salva('cod-aiutante', mod); let a = await archivio(db);
ok(a.matches[1].goals.length === 2 && a.matches.length === 3, 'aiutante: gol e partita nuova salvati');
ok(uguale(a.matches[0], DATI.matches[0]) && uguale(a.tornei, DATI.tornei) && uguale(a.roster, DATI.roster) && uguale(a.impostazioni, DATI.impostazioni) && !('vista' in a), 'aiutante: relazioni, compleanni, rosa e impostazioni restano intatti');
const d2 = (await leggi('pwd-dirigente')).dati; delete d2.matches[0].relazione; delete d2.roster[0].bd; await salva('pwd-dirigente', d2); a = await archivio(db);
ok(!a.matches[0].relazione && !a.roster[0].bd, 'dirigente: può togliere relazione e compleanno');
await rifiuta(() => salva('pwd-dirigente', pub.dati), 'una copia ridotta non sostituisce l\'archivio');
await rifiuta(() => salva('sbagliata', DATI), 'chiave sbagliata: non salva');
await rifiuta(() => salva('', DATI), 'senza chiave: non salva');

const soc = await chiama(db, 'partite_societa', {});
ok(soc.length === 2 && soc[0].id === '2016' && soc[1].dati.rosa === 3 && soc[1].dati.matches[0].convocati === 3 && !/Prova|SEGRETO|playerId|"squad"|"r1"/.test(JSON.stringify(soc)), 'società: conteggi e risultati, nessun ragazzo');
ok(uguale(await chiama(db, 'partite_annate', {}), ['2015', '2016']), 'elenco delle annate');
ok((await chiama(db, 'partite_leggi', { p_id: 'x', p_chiave: null })).dati === null, 'annata inesistente: vuota');
await rifiuta(() => comeAnon(db, `select public.partite_vista('{}','dirigente')`), 'funzioni interne chiuse');
ok((await comeAnon(db, 'select 1 from public.stato')).length === 2, 'dopo il passo 1 la versione vecchia legge ancora');
await db.exec(PASSO2);
await rifiuta(() => comeAnon(db, 'select dati from public.stato'), 'dopo il passo 2 la tabella non si legge più direttamente');
ok((await leggi(null)).dati.matches.length === 3 && (await salva('cod-aiutante', (await leggi('cod-aiutante')).dati)).ok, 'dopo il passo 2 lettura e salvataggio funzionano');
await db.exec(PASSO2); ok(true, 'il passo 2 si riesegue');
const strano = await dbPartite({ passo1: false }); await strano.exec('drop function public.salva_stato(text,text,jsonb)');
await rifiuta(() => strano.exec(PASSO1), 'database diverso dal previsto: si ferma');
