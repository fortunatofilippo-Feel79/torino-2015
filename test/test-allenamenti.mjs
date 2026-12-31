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
const mis = await leggi(MIS); ok(mis.ruolo === 'mister' && uguale(mis.dati, DATI), 'mister: archivio completo, come il dirigente');
r = await all(MIS); ok(Array.isArray(r.presenze) && r.accessi.genitori === GEN && !JSON.stringify(r).includes(DIR), 'mister: presenze e codici sì, password del dirigente mai');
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
await rifiuta(() => fai(MIS, 'codice', { chi: 'dirigente', codice: 'presa12345' }), 'mister: non cambia la password del dirigente');
await rifiuta(() => fai(DIR, 'codice', { chi: 'dirigente', codice: 'presa12345' }), 'dirigente: la password la rinnova la società');
for (const k of [GEN, 'cod-aiutante', null, 'x']) await rifiuta(() => fai(k, 'presenze', { piano: 'a', data: '2027-01-12' }), 'non segna presenze: ' + k);
await rifiuta(() => fai(MIS, 'presenze', { piano: 'inventato', data: '2027-01-12' }), 'allenamento inesistente');

// il mister salva come il dirigente
const m = structuredClone(mis.dati); m.matches[0].relazione.andamento = 'Scritta dal mister'; m.roster.push({ id: 'r4', name: 'Prova Quattro' }); m.matches.push({ id: 'm9', mod: 1, status: 'convocata', squad: ['r1'], goals: [] });
await salva(MIS, m); let a = await archivio(db); ok(uguale(a, m), 'mister: rosa, relazioni e convocazioni salvate');
await rifiuta(() => salva(MIS, gen.dati), 'mister: una copia ridotta non sostituisce l\'archivio');
r = await fai(MIS, 'codice', { chi: 'mister', codice: 'mister33' }); ok(r.accessi.mister === 'mister33' && (await leggi(MIS)).ruolo === 'ospite', 'mister: rinnova il proprio codice e resta dentro'); await fai(DIR, 'codice', { chi: 'mister', codice: MIS });

// società: una password per tutte le annate
await rifiuta(() => comeAnon(db, 'select public.partite_societa_password()'), 'le pagine non possono creare la password della società');
const nuovaPwd = async () => (await db.query('select public.partite_societa_password() as p')).rows[0].p, vecchia = await nuovaPwd(), SOC = await nuovaPwd();
ok(/^[0-9a-f]{24}$/.test(SOC) && SOC !== vecchia && (await leggi(vecchia)).ruolo === 'ospite' && (await db.query('select * from public.partite_amministra')).rows.length === 1, 'società: la password nuova spegne la precedente');
ok(!JSON.stringify((await db.query('select * from public.partite_amministra')).rows).includes(SOC), 'società: sul server resta solo l\'impronta');
for (const id of ['2015', '2016']) { const x = await leggi(SOC, id); ok(x.ruolo === 'dirigente' && x.societa === true, 'società: entra nel ' + id); }
ok(uguale((await leggi(SOC)).dati, a) && !(await leggi(DIR)).societa && (await leggi(DIR, '2016')).ruolo === 'pubblico' && (await leggi(MIS, '2016')).ruolo === 'pubblico', 'società: vede tutto; dirigente e mister solo la loro annata');
ok((await salva(SOC, a)).ok && uguale(await archivio(db), a), 'società: salva');
r = await fai(SOC, 'presenze', { piano: 'a', data: '2027-01-26', presenti: ['r1'], assenti: [] }); ok(r.societa && r.presenze.some(x => x.autore === 'societa'), 'società: presenze');
await fai(SOC, 'codice', { chi: 'dirigente', codice: 'dirigente9' }); ok((await leggi(DIR)).ruolo === 'ospite' && (await leggi('dirigente9')).ruolo === 'dirigente' && (await salva('dirigente9', a)).ok, 'società: rinnova la password del dirigente'); await db.exec(`update public.chiavi set chiave='pwd-dirigente' where id='2015'`);
await fai(DIR, 'codice', { chi: 'aiutante', codice: 'aiutante7' }); ok((await leggi('aiutante7')).ruolo === 'aiutante', 'codice aiutante rinnovato'); await db.exec(`update public.chiavi set chiave_gara='cod-aiutante' where id='2015'`);
await rifiuta(() => chiama(db, 'partite_salva', { p_id: 'x', p_chiave: SOC, p_dati: {} }), 'società: annata inesistente');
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
ok((await leggi(SOC)).societa, 'rilanciare lo script non cambia la password della società');
await fai(DIR, 'codice', { chi: 'mister', codice: null }); ok((await leggi(MIS)).ruolo === 'ospite', 'codice del mister tolto: non entra più');
for (const t of ['accessi', 'amministra', 'piano', 'pause', 'date', 'presenze']) await rifiuta(() => comeAnon(db, 'select * from public.partite_' + t), 'tabella chiusa: ' + t);
await rifiuta(() => comeAnon(db, `select public.partite_ruolo('2015','x')`), 'funzioni interne chiuse');

{ // schermata iniziale: una password, annata e ruolo
  const x = await dbPartite({ passo3: true }), entra = p => chiama(x, 'partite_entra', { p_password: p }), soc = (await x.query('select public.partite_societa_password() as p')).rows[0].p;
  await x.query(`insert into public.partite_accessi values ('2015', 'famiglie1', 'mister123456'), ('2016', 'famiglie2', null)`);
  const chi = async p => { const r = await entra(p); return r.societa ? 'societa' : r.accessi.map(a => a.annata + ':' + a.ruolo).join(); };
  ok(await chi('pwd-dirigente') === '2015:dirigente' && await chi('mister123456') === '2015:mister' && await chi('cod-aiutante') === '2015:aiutante' && await chi('famiglie1') === '2015:genitore' && await chi(' Famiglie2 ') === '2016:genitore' && await chi(soc) === 'societa', 'ingresso: ogni password apre la sua annata e il suo ruolo');
  for (let i = 0; i < 25; i++) await entra('stessa-sbagliata');
  ok(await chi('famiglie1') === '2015:genitore', 'ingresso: la stessa password sbagliata ripetuta non blocca');
  for (let i = 0; i < 19; i++) await entra('prova' + i);
  ok((await entra('famiglie1')).bloccato && (await entra(soc)).bloccato, 'ingresso: dopo 20 password diverse sbagliate si aspetta, anche con quella giusta');
  ok((await chiama(x, 'partite_leggi', { p_id: '2015', p_chiave: 'famiglie1' })).ruolo === 'genitore', 'ingresso bloccato: chi è già entrato continua');
  ok(!/prova1|stessa/.test(JSON.stringify((await x.query('select * from public.partite_tentativi')).rows)), 'le password sbagliate non si conservano in chiaro');
  await x.exec(`update public.partite_tentativi set quando = now() - interval '16 minutes'`); ok(await chi('famiglie1') === '2015:genitore', 'ingresso: dopo un quarto d\'ora si riprova');
  await rifiuta(() => comeAnon(x, 'select * from public.partite_tentativi'), 'tentativi: non si leggono dalle pagine');
  await x.exec(PASSO3); ok(await chi('famiglie1') === '2015:genitore', 'script rilanciato: le password restano');
}
