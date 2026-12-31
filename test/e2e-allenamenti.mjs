// Collaudo di allenamenti, presenze e codici su telefono simulato, con una squadra inventata.
import { avvia, BASE } from './browser.mjs';
import { dbPartite, oggi } from './db-partite.mjs';
import { apriTelefono } from './telefono-partite.mjs';
const ok = (c, m) => { if (!c) { console.error('FALLITO:', m); process.exitCode = 1; } else console.log('ok -', m); };
const { browser, contesto, errori } = await avvia(null);
const db = await dbPartite({ passo3: true });
const APP = BASE + '?squadra=2015', DIR = { 'torinoMP:chiave:2015': 'pwd-dirigente' };
const W = Number(process.argv[2] || 390), tel = m => apriTelefono(contesto, db, m, { viewport: { width: W, height: 844 }, deviceScaleFactor: 1 });
const foto = async (t, n) => { await t.page.waitForTimeout(250); const l = await t.page.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(l <= 0, `${n}: non sborda a ${W} px`); await t.foto('all-' + W + '-' + n); };
const tab = (t, id) => t.page.locator(`[data-tab="${id}"]`).click(), bot = (t, n) => t.page.getByRole('button', { name: n, exact: true });
const entra = async (t, p) => { await t.page.getByLabel('Password', { exact: true }).fill(p); await bot(t, 'Entra').click(); };
const righe = async q => (await db.query(q)).rows;
const giorno = new Date(oggi + 'T12:00:00Z').getUTCDay() || 7;

const d = await tel(DIR); await d.page.goto(APP); await d.page.getByText('Gol segnati').waitFor();
await tab(d, 'calendario'); await bot(d, 'Aggiungi gli allenamenti').click(); await bot(d, 'Aggiungi un giorno').click();
await d.page.getByLabel('Giorno della settimana').selectOption(String(giorno));
await d.page.getByLabel('Inizio').fill('17:30'); await d.page.getByLabel('Fine', { exact: true }).fill('19:00');
await d.page.getByLabel('Campo o palestra').fill('Campo Inventato'); await d.page.getByLabel('Indirizzo (per la mappa)').fill('Via Esempio 1, Gallarate'); await foto(d, 'dirigente-nuovo-giorno');
await bot(d, 'Salva').click(); await d.page.getByText('17:30–19:00 · Campo Inventato').waitFor(); ok((await righe('select * from public.partite_piano')).length === 1, 'dirigente: il piano arriva sul server');
await bot(d, 'Crea la password').last().click(); await d.page.getByText('Password creata', { exact: false }).waitFor();
const g0 = await tel(); await g0.page.goto(APP); await g0.page.getByText('In campo ora', { exact: false }).first().waitFor(); ok(!/Benvenuto/.test(await g0.testo()), 'finché non c\'è il codice dei genitori, i genitori entrano come prima');
await tab(g0, 'calendario'); ok(!/Allenamento/.test(await g0.testo()), 'e non vedono allenamenti');
await bot(d, 'Crea la password').click(); await bot(d, 'Sì, crea la password').click(); await d.page.getByText('Fatto: ora', { exact: false }).waitFor(); await foto(d, 'dirigente-piano');
const { genitori: GEN, mister: MIS } = (await righe('select * from public.partite_accessi'))[0];
ok(/^[a-z0-9]{8}$/.test(GEN) && /^[a-z0-9]{12}$/.test(MIS) && GEN !== MIS, 'dirigente: crea i due codici');

const g = await tel(); await g.page.goto(APP); await g.page.getByText('Benvenuto').waitFor(); await foto(g, 'ingresso');
await bot(g, 'Vedi solo i risultati').click(); await g.page.getByText('Finti FC').first().waitFor(); let t = await g.testo();
ok(!/Prova|Calendario|Squadra/.test(t) && !g.corpi.some(b => /Prova|Borraccia|"r1"/.test(b)), 'senza codice: solo i risultati, nessun nome'); await foto(g, 'solo-risultati');
await bot(g, 'Hai la password? Entra').click(); await entra(g, 'sbagliato1'); await g.page.getByText('Password non valida', { exact: false }).waitFor(); ok(true, 'codice sbagliato: lo dice');
await entra(g, ' ' + GEN.toUpperCase() + ' '); await g.page.getByText('Gol segnati').waitFor(); await tab(g, 'gare'); ok(true, 'genitore: entra anche con maiuscole e spazi');
await g.page.getByText('17:30–19:00', { exact: false }).first().waitFor(); await foto(g, 'genitore-oggi');
await tab(g, 'calendario'); t = await g.testo(); ok(/Questa settimana/.test(t) && /Campo Inventato/.test(t) && /Inventati/.test(t) && !/Presenze|Sposta|Piano/.test(t), 'genitore: allenamenti e gare insieme, senza comandi'); await foto(g, 'genitore-calendario');
ok(/dates=\d{8}T173000%2F\d{8}T190000/.test(await g.page.getByText('Aggiungi al calendario').first().getAttribute('href')), 'genitore: allenamento da aggiungere al calendario');
await g.page.reload(); await g.page.locator('[data-tab="calendario"]').waitFor(); ok(!/Benvenuto/.test(await g.testo()), 'genitore: il telefono ricorda il codice');

const m = await tel(); await m.page.goto(BASE); await entra(m, MIS); await m.page.locator('[data-tab="stats"]').waitFor(); ok(!m.page.url().includes(MIS), 'mister: dal link unico alla sua annata, password mai nell\'indirizzo');
await tab(m, 'gare'); t = await m.testo(); ok(/Nuova convocazione/.test(t) && /Nuovo torneo/.test(t), 'mister: stessi comandi del dirigente'); await tab(m, 'calendario'); await foto(m, 'mister-calendario');
await bot(m, 'Segna presenze').first().click(); await m.page.getByText('3 presenti su 3').waitFor(); await m.page.getByRole('button', { name: /Prova Due/ }).click(); await m.page.getByText('2 presenti su 3').waitFor(); await foto(m, 'mister-presenze');
await bot(m, 'Salva presenze').click(); await m.page.getByText('Presenti 2 su 3').waitFor(); let p = (await righe('select * from public.partite_presenze'))[0]; ok(p.assenti.join() === 'r2' && p.autore === 'mister', 'mister: presenze salvate');
await m.ctx.setOffline(true); await m.ctx.route('**/rpc/**', r => r.abort()); await bot(m, 'Rivedi presenze').click(); await m.page.getByRole('button', { name: /Prova Due/ }).click(); await bot(m, 'Salva presenze').click(); await m.page.getByText('Presenti 3 su 3').waitFor();
ok((await righe('select * from public.partite_presenze'))[0].assenti.length === 1, 'senza rete: le presenze restano sul telefono');
await m.ctx.unroute('**/rpc/**'); await m.ctx.setOffline(false); await m.page.reload(); await m.page.locator('[data-tab="calendario"]').waitFor(); await m.page.waitForTimeout(700);
ok((await righe('select * from public.partite_presenze'))[0].assenti.length === 0, 'tornata la rete: partono da sole');
await tab(m, 'calendario'); await bot(m, 'Sposta o annulla').nth(1).click(); await m.page.getByPlaceholder('per esempio: campo non disponibile').fill('Campo allagato'); await foto(m, 'mister-annulla'); await bot(m, 'Annulla l\'allenamento').click(); await m.page.getByText('Annullato', { exact: true }).waitFor();
await bot(m, 'Sposta o annulla').nth(2).click(); await bot(m, 'Sposta o cambia campo').click(); await m.page.getByLabel('Campo o palestra').fill('Palestra Fantasia'); await bot(m, 'Salva lo spostamento').click(); await m.page.getByText('Cambio campo').waitFor(); await foto(m, 'mister-dopo');
await bot(m, 'Presenze').click(); t = await m.testo(); ok(/Prova Due\s+1 su 1/.test(t) && t.indexOf('Prova Due') < t.indexOf('Prova Uno'), 'mister: riepilogo in ordine alfabetico'); await foto(m, 'riepilogo');
ok(!m.corpi.some(b => /pwd-dirigente/.test(b)), 'mister: non riceve la password del dirigente');
await tab(m, 'storico'); await bot(m, 'Relazione fine gara ✓').click(); await m.page.getByText('Invia la relazione').waitFor(); ok(true, 'mister: apre e compila la relazione');
await tab(m, 'squadra'); await m.page.getByPlaceholder('Nome del ragazzo').fill('Prova Quattro'); await bot(m, 'Aggiungi').click(); await m.page.waitForTimeout(1500); ok(/Prova Quattro/.test(JSON.stringify(await righe('select dati from public.stato'))), 'mister: modifica la rosa');
await tab(m, 'calendario'); await bot(m, 'Piano e password').click(); ok(!(await m.testo()).includes('La password in uso non si può leggere'), 'mister: non rinnova la password del dirigente'); await bot(m, 'Password nuova').last().click(); await bot(m, 'Sì, password nuova').click(); await m.page.getByText('Fatto: ora', { exact: false }).waitFor(); await m.page.reload(); await m.page.locator('[data-tab="stats"]').waitFor(); await m.page.waitForTimeout(600); ok(/Statistiche/.test(await m.testo()) && (await righe('select mister from public.partite_accessi'))[0].mister !== MIS, 'mister: rinnova il proprio codice e resta dentro');
{ // società
  const SOC = (await righe('select public.partite_societa_password() as p'))[0].p, c = await tel();
  await c.page.goto(BASE); await entra(c, 'sbagliata'); await c.page.getByText('Password non valida.', { exact: false }).waitFor(); await foto(c, 'ingresso-errore');
  await entra(c, SOC); await c.page.getByText('Sei entrato come società').waitFor(); await foto(c, 'societa-annate'); ok(!(await c.page.evaluate(() => JSON.stringify({ ...localStorage }))).includes(SOC), 'società: senza «Ricorda» la password non resta sul telefono');
  { // calendario di tutte le annate
    const piu = n => new Date(Date.parse(oggi) + n * 864e5).toISOString().slice(0, 10), prima = (await righe(`select dati from public.stato where id='2016'`))[0].dati;
    await db.query(`update public.stato set dati = $1 where id = '2016'`, [JSON.stringify({ version: 4, roster: [], tornei: [], matches: [{ id: 'x1', mod: 1, date: oggi, opponent: 'Sedici Rivali', home: false, address: 'Via Altrove 2', meetTime: '14:00', kickoffTime: '15:00', type: 'campionato', status: 'planned', squad: [] }, { id: 'x2', mod: 1, date: piu(40), opponent: 'Mese Prossimo FC', home: true, kickoffTime: '10:00', type: 'amichevole', status: 'planned', squad: [] }] })]);
    await bot(c, 'Calendario di tutte le annate').click(); await c.page.getByText('Sedici Rivali').waitFor(); let z = await c.testo(); ok(/Campo Inventato/.test(z) && /ritrovo 14:00/.test(z) && await c.page.locator('[data-impegno="2015"]').count() > 0 && await c.page.locator('[data-impegno="2016"]').count() === 1, 'tutte le annate: impegni di 2015 e 2016 insieme'); await foto(c, 'societa-calendario');
    await c.page.getByLabel('Annata', { exact: true }).selectOption('2016'); ok(!/Campo Inventato/.test(await c.testo()), 'tutte le annate: filtro per annata'); await c.page.getByLabel('Annata', { exact: true }).selectOption('');
    await bot(c, 'Allenamenti').click(); ok(!/Sedici Rivali/.test(await c.testo()), 'tutte le annate: filtro per tipo'); await bot(c, 'Tutto').click();
    for (let i = 0; i < 3 && !await c.page.locator(`[data-giorno="${piu(40)}"]`).count(); i++) await bot(c, 'Mese successivo').click(); await c.page.locator(`[data-giorno="${piu(40)}"]`).click(); await c.page.getByText('Mese Prossimo FC').waitFor(); ok(true, 'tutte le annate: cambia mese e giorno');
    ok(!/Sedici Rivali|Prova Uno/.test(await c.page.evaluate(() => JSON.stringify({ ...localStorage }))), 'tutte le annate: non lascia copie sul telefono');
    await bot(c, 'Indietro').click(); await db.query(`update public.stato set dati = $1 where id = '2016'`, [JSON.stringify(prima)]);
  }
  await bot(c, '2015').click(); await c.page.locator('[data-tab="stats"]').waitFor(); await tab(c, 'calendario'); await bot(c, 'Vedi tutte le annate').click(); await c.page.getByText('Gara o torneo').waitFor(); await bot(c, 'Indietro').click(); ok(!await m.page.getByText('Vedi tutte le annate').count(), 'tutte le annate: si apre anche dal Calendario, solo per la società'); await bot(c, 'Presenze').click(); await c.page.getByText('Prova Due').waitFor(); ok(true, 'società: apre il 2015 con le presenze');
  await tab(c, 'calendario'); await bot(c, 'Piano e password').click(); await bot(c, 'Password nuova').last().click(); await bot(c, 'Sì, password nuova').click(); await c.page.getByText('Fatto: ora', { exact: false }).waitFor(); const np = (await righe(`select chiave from public.chiavi where id='2015'`))[0].chiave; ok(np.length === 12 && (await c.testo()).includes(np), 'società: rinnova la password del dirigente'); await foto(c, 'societa-accessi');
  await d.page.reload(); await d.page.getByText('Benvenuto').waitFor(); ok(true, 'dirigente con la password vecchia: resta fuori'); await entra(d, np); await d.page.locator('[data-tab="stats"]').waitFor(); ok(true, 'dirigente: rientra con quella nuova');
  await tab(c, 'squadra'); await c.page.getByText('Impostazioni', { exact: true }).click(); await c.page.getByText('Sei entrato come società').waitFor(); await bot(c, 'Cambia annata').click(); await bot(c, '2016').click(); await c.page.locator('[data-tab="stats"]').waitFor(); ok(true, 'società: passa al 2016');
  await tab(c, 'squadra'); await c.page.getByPlaceholder('Nome del ragazzo').fill('Prova Sedici'); await bot(c, 'Aggiungi').click(); await c.page.waitForTimeout(1500); ok(/Prova Sedici/.test(JSON.stringify(await righe(`select dati from public.stato where id='2016'`))) && !/Prova Sedici/.test(JSON.stringify(await righe(`select dati from public.stato where id='2015'`))), 'società: modifica solo l\'annata aperta');
  { // app chiusa e riaperta: stesso telefono, sessione nuova
    const p2 = await c.ctx.newPage(); await p2.goto(BASE + '?squadra=2016'); await p2.waitForTimeout(1200); const resto = await p2.evaluate(() => JSON.stringify({ ...localStorage })); ok(!/Prova (Uno|Due)|db:2015|allenamenti:2015/.test(resto) && /pubblica/.test(resto) && !(await p2.locator('body').innerText()).includes('Statistiche'), 'società: riaprendo l\'app l\'accesso è scaduto e le copie sono sparite'); await p2.close();
  }
  await c.page.reload(); await c.page.locator('[data-tab="squadra"]').waitFor(); await tab(c, 'squadra');
  await c.page.getByText('Impostazioni', { exact: true }).click(); await bot(c, 'Esci').click(); await c.page.waitForTimeout(900); ok(!/Statistiche/.test(await c.testo()) && !/Prova (Uno|Due)/.test(await c.page.evaluate(() => JSON.stringify({ ...localStorage }))), 'società: uscendo spariscono accesso e copie sul telefono');
}
await tab(g, 'calendario'); await g.page.reload(); await tab(g, 'calendario'); await g.page.getByText('Campo allagato', { exact: false }).waitFor(); ok(/Palestra Fantasia(?!, Via Esempio)/.test(await g.testo()) && !g.corpi.some(b => /presenti|assenti/.test(b)), 'genitore: vede annullamento e cambio campo, mai le presenze'); await foto(g, 'genitore-dopo');

await db.query(`update public.partite_accessi set genitori = 'nuovocod1'`); await g.page.reload(); await g.page.getByText('Benvenuto').waitFor(); ok(!/Prova|Campo Inventato/.test(JSON.stringify(await g.page.evaluate(() => ({ ...localStorage })))), 'codice cambiato: il telefono torna fuori e la copia salvata si svuota');
const s = await tel(); await s.page.goto(BASE + 'societa.html'); await s.page.getByText('Bilanci per annata').waitFor(); ok(!/ritrovo/.test(await s.testo()), 'società: niente ritrovo');
const vecchio = await dbPartite(); await vecchio.exec('revoke select on public.stato from anon'); const v = await apriTelefono(contesto, vecchio, DIR, { viewport: { width: W, height: 844 } }); await v.page.goto(APP); await v.page.getByText('Gol segnati').waitFor(); await tab(v, 'calendario'); ok(/non sono ancora attivi/.test(await v.testo()), 'script non ancora lanciato: l\'app funziona e lo dice');
{ // un solo link: aiutante, chi non ha password, due annate sullo stesso telefono, troppi tentativi
  await db.query(`update public.partite_accessi set genitori = 'famiglie15' where annata = '2015'`); await db.query(`insert into public.partite_accessi (annata, genitori) values ('2016', 'famiglie16') on conflict (annata) do update set genitori = 'famiglie16'`);
  const a = await tel(); await a.page.goto(BASE); await foto(a, 'ingresso-unico'); await entra(a, (await righe(`select chiave_gara from public.chiavi where id = '2015'`))[0].chiave_gara); await a.page.getByText('Gol segnati').waitFor(); ok(!/Statistiche/.test(await a.testo()), 'aiutante: dal link unico alla diretta');
  const n = await tel(); await n.page.goto(BASE); await bot(n, 'Non ho la password').click(); await bot(n, '2015').click(); await n.page.getByText('Finti FC').first().waitFor(); ok(!/Prova|Benvenuto|Campo Inventato/.test(await n.testo()), 'senza password: dal link unico ai soli risultati');
  const f = await tel(); await f.page.goto(BASE); await entra(f, 'famiglie15'); await f.page.locator('[data-tab="calendario"]').waitFor(); await tab(f, 'squadra'); await f.page.getByText('Impostazioni', { exact: true }).click(); await bot(f, 'Cambia o aggiungi').click(); await f.page.getByText('Già aperte su questo telefono').waitFor(); await entra(f, 'famiglie16'); await f.page.waitForURL(/squadra=2016/); await f.page.locator('[data-tab="calendario"]').waitFor(); await f.page.goto(BASE + '?squadra=2015'); await f.page.locator('[data-tab="calendario"]').waitFor(); ok(!/Benvenuto/.test(await f.testo()), 'famiglia con due figli: tiene entrambe le annate');
  await db.exec(`insert into public.partite_tentativi select 'finta' || i, 'x' from generate_series(1, 500) i`); const b = await tel(); await b.page.goto(BASE); await entra(b, 'famiglie15'); await b.page.getByText('Troppi tentativi', { exact: false }).waitFor(); await f.page.reload(); await f.page.locator('[data-tab="calendario"]').waitFor(); ok(!/Benvenuto/.test(await f.testo()), 'troppi tentativi: blocca i nuovi ingressi, non chi è già dentro');
}
const veri = errori.filter(e => !/Failed to load resource/.test(e)); ok(!veri.length, 'nessun errore in pagina ' + veri.slice(0, 4).join(' | '));
await browser.close();
