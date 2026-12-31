// Collaudo di sql/supabase-allenamenti.sql: ruoli, codici, piano, spostamenti e presenze.
import { dbPartite, chiama, comeAnon, archivio, DATI, PASSO1, PASSO2, PASSO3 } from './db-partite.mjs';
const ok = (c, m) => { if (!c) { console.error('FALLITO:', m); process.exitCode = 1; } else console.log('ok -', m); };
const rifiuta = async (f, m) => { try { await f(); ok(false, m); } catch (e) { ok(true, m + ' (' + e.message + ')'); } };
const ordina = x => x && typeof x === 'object' ? Array.isArray(x) ? x.map(ordina) : Object.fromEntries(Object.keys(x).sort().map(k => [k, ordina(x[k])])) : x;
const uguale = (a, b) => JSON.stringify(ordina(a)) === JSON.stringify(ordina(b));
const DIR = 'pwd-dirigente', GEN = 'genitor1', MIS = 'mister22';
const vergine = await dbPartite({ passo1: false }); await rifiuta(() => vergine.exec(PASSO3), 'senza il passo 1 si ferma');
const db = await dbPartite();
const leggi = (k, id = '2015') => chiama(db, 'partite_leggi', { p_id: id, p_chiave: k });
const salva = (k, d) => chiama(db, 'partite_salva', { p_id: '2015', p_chiave: k, p_dati: d });
const all = k => chiama(db, 'partite_allenamenti', { p_id: '2015', p_chiave: k });
const fai = (k, a, d) => chiama(db, 'partite_allenamenti_salva', { p_id: '2015', p_chiave: k, p_azione: a, p_dati: d });
const primaPub = await leggi(null), primaSoc = await chiama(db, 'partite_societa', {});
await rifiuta(() => db.exec(PASSO3), 'senza il passo 2 si ferma'); await db.exec('rollback'); await db.exec(PASSO2);
await db.exec(PASSO3);
ok(uguale(await archivio(db), DATI) && uguale(await leggi(null), primaPub) && uguale(await chiama(db, 'partite_societa', {}), primaSoc), 'appena lanciato non cambia nulla per nessuno');
ok(uguale(await all(null), { ruolo: 'pubblico' }) && uguale(await all('cod-aiutante'), { ruolo: 'aiutante' }), 'senza codice, e per l\'aiutante, nessun allenamento');

// piano
await fai(DIR, 'piano', { id: 'a', giorno: 2, inizio: '17:30', fine: '19:00', luogo: 'Campo Inventato', indirizzo: 'Via Esempio 1' });
await fai(DIR, 'piano', { id: 'b', giorno: 4, inizio: '17:30', luogo: 'Campo Inventato' });
let r = await fai(DIR, 'pausa', { id: 'p', dal: '2026-12-23', al: '2027-01-06', testo: 'Feste' });
ok(r.piano.length === 2 && r.pause[0].testo === 'Feste' && r.accessi.genitori === null, 'dirigente: piano e pausa salvati');
await rifiuta(() => fai(DIR, 'piano', { id: 'c', giorno: 9, inizio: '17:30' }), 'giorno impossibile');
await rifiuta(() => fai(DIR, 'piano', { id: 'c', giorno: 1, inizio: '25:00' }), 'orario impossibile');
await rifiuta(() => fai(DIR, 'pausa', { id: 'q', dal: '2027-02-02', al: '2027-01-01' }), 'pausa al contrario');

// codici
await rifiuta(() => fai(DIR, 'codice', { chi: 'genitori', codice: 'corto' }), 'codice troppo corto');
await fai(DIR, 'codice', { chi: 'mister', codice: MIS });
ok((await leggi(null)).ruolo === 'pubblico', 'creare il codice del mister non chiude l\'app ai genitori');
r = await fai(DIR, 'codice', { chi: 'genitori', codice: GEN });
ok(uguale(r.accessi, { genitori: GEN, mister: MIS }), 'dirigente: rilegge i codici');
await rifiuta(() => fai(DIR, 'codice', { chi: 'genitori', codice: MIS }), 'due accessi non possono avere lo stesso codice');

// chi vede cosa
const osp = await leggi(null), to = JSON.stringify(osp);
ok(osp.ruolo === 'ospite' && osp.dati.vista === 'ospite' && osp.dati.matches.length === 1 && osp.dati.matches[0].goals.length === 2, 'senza codice: solo i risultati delle gare finite');
ok(!/Prova|"r1"|address|meetTime|kickoffTime|notes|clocks|SEGRETO|playerId|Torneo Finto/.test(to), 'senza codice: niente nomi, luoghi, orari e note');
ok((await leggi('sbagliato')).ruolo === 'ospite' && uguale(await all('sbagliato'), { ruolo: 'ospite' }), 'codice sbagliato: come senza codice');
const gen = await leggi(GEN); ok(gen.ruolo === 'genitore' && uguale(gen.dati, primaPub.dati), 'genitore con il codice: vede quello che vedeva prima');
r = await all(GEN); ok(r.piano.length === 2 && !('presenze' in r) && !('accessi' in r), 'genitore: calendario sì, presenze e codici no');
const mis = await leggi(MIS); ok(mis.ruolo === 'mister' && mis.dati.vista === 'mister' && !/"bd"/.test(JSON.stringify(mis.dati)) && mis.dati.matches[0].relazione.infortuni && mis.dati.matches[0].stints.length === 2, 'mister: minuti e relazioni sì, compleanni no');
r = await all(MIS); ok(Array.isArray(r.presenze) && !('accessi' in r), 'mister: presenze sì, codici no');
ok((await leggi(null, '2016')).ruolo === 'pubblico' && (await leggi(GEN, '2016')).ruolo === 'pubblico', 'le altre annate restano come prima');
const soc = await chiama(db, 'partite_societa', {});
ok(soc[1].dati.matches.length === 2 && !/address|meetTime|kickoffTime|notes|regole/.test(JSON.stringify(soc[1])), 'società: niente ritrovo, orari e indirizzi per l\'annata con il codice');

// presenze e spostamenti
r = await fai(MIS, 'presenze', { piano: 'a', data: '2027-01-12', presenti: ['r1', 'r2'], assenti: ['r3'], motivo: 'SEGRETO' });
ok(uguale(r.presenze[0].assenti, ['r3']) && r.presenze[0].autore === 'mister' && !/SEGRETO|motivo/.test(JSON.stringify(r)), 'mister: presenze salvate, il motivo non esiste');
r = await fai(DIR, 'presenze', { piano: 'a', data: '2027-01-12', presenti: ['r1', 'r2', 'r3'], assenti: [] });
ok(r.presenze.length === 1 && r.presenze[0].assenti.length === 0, 'dirigente: corregge le presenze');
await fai(MIS, 'data', { piano: 'b', data: '2027-01-14', annullato: true, nota: 'Campo non disponibile' });
r = await fai(MIS, 'data', { piano: 'a', data: '2027-01-19', nuova_data: '2027-01-20', luogo: 'Palestra Fantasia' });
ok(r.date.length === 2 && (await all(GEN)).date[0].annullato, 'mister: annulla e sposta, i genitori lo vedono');
ok((await fai(MIS, 'ripristina', { piano: 'b', data: '2027-01-14' })).date.length === 1, 'mister: rimette l\'allenamento come da piano');
for (const [a, d] of [['piano', { id: 'z', giorno: 1, inizio: '10:00' }], ['togli_piano', { id: 'a' }], ['pausa', { id: 'z', dal: '2027-01-01', al: '2027-01-02' }], ['codice', { chi: 'genitori', codice: 'nuovocodice' }]]) await rifiuta(() => fai(MIS, a, d), 'mister: non può «' + a + '»');
for (const k of [GEN, 'cod-aiutante', null, 'x']) await rifiuta(() => fai(k, 'presenze', { piano: 'a', data: '2027-01-12' }), 'non segna presenze: ' + k);
await rifiuta(() => fai(MIS, 'presenze', { piano: 'inventato', data: '2027-01-12' }), 'allenamento inesistente');

// il mister salva le gare ma non cancella e non tocca rosa e relazioni
const m = structuredClone(mis.dati);
m.matches = m.matches.slice(1); m.tornei = []; m.deleted = { m1: 9e15 }; m.roster = []; m.impostazioni = {};
m.matches.push({ id: 'm9', mod: 1, date: '2027-01-16', opponent: 'Nuovi', status: 'convocata', squad: ['r1'], goals: [], relazione: { infortuni: 'INVENTATA' } });
await salva(MIS, m); let a = await archivio(db);
ok(a.matches.some(x => x.id === 'm9' && !x.relazione) && a.matches.some(x => x.id === 'm1' && x.relazione.infortuni === 'SEGRETO-INFORTUNIO'), 'mister: aggiunge una convocazione; gara tolta e relazione restano');
ok(uguale(a.tornei, DATI.tornei) && uguale(a.roster, DATI.roster) && uguale(a.impostazioni, DATI.impostazioni) && uguale(a.deleted, {}) && !a.vista, 'mister: tornei, rosa, compleanni e impostazioni intatti');
await rifiuta(() => salva(GEN, gen.dati), 'genitore: non salva'); await rifiuta(() => salva(null, osp.dati), 'senza codice: non salva');
const aiu = (await leggi('cod-aiutante')); ok(aiu.ruolo === 'aiutante' && (await salva('cod-aiutante', aiu.dati)).ok, 'aiutante: come prima');

// cambio del giorno e rimozione non cancellano il passato
await db.exec(`insert into public.partite_presenze values ('2015','b',current_date - 30,'{r1}','{}','mister',now())`);
r = await fai(DIR, 'piano', { id: 'b', giorno: 5, inizio: '18:00' });
ok(r.piano.length === 3 && r.piano.some(x => x.id === 'b' && x.giorno === 4 && x.al) && r.piano.some(x => x.giorno === 5 && x.dal), 'cambiare giorno chiude il vecchio e ne apre uno nuovo');
r = await fai(DIR, 'togli_piano', { id: 'b' }); ok(r.piano.some(x => x.id === 'b'), 'togliere un giorno con presenze conserva il passato');

// ripetibilità, vecchi codici, tabelle chiuse
const prima = await all(DIR); await db.exec(PASSO3); ok(uguale(await all(DIR), prima) && uguale(await archivio(db), a), 'lo script si riesegue senza perdere nulla');
await rifiuta(() => db.exec(PASSO1), 'il vecchio passo 1 non può più riaprire i dati'); await db.exec('rollback');
await fai(DIR, 'codice', { chi: 'genitori', codice: 'genitor2' });
ok((await leggi(GEN)).ruolo === 'ospite' && (await leggi('genitor2')).ruolo === 'genitore', 'codice nuovo: quello vecchio smette di funzionare');
await fai(DIR, 'codice', { chi: 'mister', codice: null }); ok((await leggi(MIS)).ruolo === 'ospite', 'codice del mister tolto: non entra più');
for (const t of ['accessi', 'piano', 'pause', 'date', 'presenze']) await rifiuta(() => comeAnon(db, 'select * from public.partite_' + t), 'tabella chiusa: ' + t);
await rifiuta(() => comeAnon(db, `select public.partite_ruolo('2015','x')`), 'funzioni interne chiuse');
