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
const righe = async q => (await db.query(q)).rows;
const giorno = new Date(oggi + 'T12:00:00Z').getUTCDay() || 7;

const d = await tel(DIR); await d.page.goto(APP); await d.page.getByText('Gol segnati').waitFor();
await tab(d, 'calendario'); await bot(d, 'Aggiungi gli allenamenti').click(); await bot(d, 'Aggiungi un giorno').click();
await d.page.getByLabel('Giorno della settimana').selectOption(String(giorno));
await d.page.getByLabel('Inizio').fill('17:30'); await d.page.getByLabel('Fine', { exact: true }).fill('19:00');
await d.page.getByLabel('Campo o palestra').fill('Campo Inventato'); await d.page.getByLabel('Indirizzo (per la mappa)').fill('Via Esempio 1, Gallarate'); await foto(d, 'dirigente-nuovo-giorno');
await bot(d, 'Salva').click(); await d.page.getByText('17:30–19:00 · Campo Inventato').waitFor(); ok((await righe('select * from public.partite_piano')).length === 1, 'dirigente: il piano arriva sul server');
await bot(d, 'Crea il codice').last().click(); await d.page.getByText('Codice creato', { exact: false }).waitFor();
const g0 = await tel(); await g0.page.goto(APP); await g0.page.getByText('In campo ora', { exact: false }).first().waitFor(); ok(!/Benvenuto/.test(await g0.testo()), 'finché non c\'è il codice dei genitori, i genitori entrano come prima');
await tab(g0, 'calendario'); ok(!/Allenamento/.test(await g0.testo()), 'e non vedono allenamenti');
await bot(d, 'Crea il codice').click(); await bot(d, 'Sì, crea il codice').click(); await d.page.getByText('Codice creato', { exact: false }).waitFor(); await foto(d, 'dirigente-piano');
const { genitori: GEN, mister: MIS } = (await righe('select * from public.partite_accessi'))[0];
ok(/^[a-z0-9]{8}$/.test(GEN) && /^[a-z0-9]{8}$/.test(MIS) && GEN !== MIS, 'dirigente: crea i due codici');
await d.page.goto(APP + '&entra=' + GEN); await d.page.getByText('Gol segnati').waitFor(); await d.page.waitForTimeout(500); ok(/Statistiche/.test(await d.testo()), 'dirigente: può provare il link dei genitori senza perdere il suo accesso');

const g = await tel(); await g.page.goto(APP); await g.page.getByText('Benvenuto').waitFor(); await foto(g, 'ingresso');
await bot(g, 'Vedi solo i risultati').click(); await g.page.getByText('Finti FC').first().waitFor(); let t = await g.testo();
ok(!/Prova|Calendario|Squadra/.test(t) && !g.corpi.some(b => /Prova|Borraccia|"r1"/.test(b)), 'senza codice: solo i risultati, nessun nome'); await foto(g, 'solo-risultati');
await bot(g, 'Hai il codice? Entra').click(); await g.page.getByLabel('Codice della squadra').fill('sbagliato1'); await bot(g, 'Entra').click(); await g.page.getByText('Codice non valido', { exact: false }).waitFor(); ok(true, 'codice sbagliato: lo dice');
await g.page.getByLabel('Codice della squadra').fill(' ' + GEN.toUpperCase() + ' '); await bot(g, 'Entra').click(); await g.page.getByText('In corso', { exact: true }).waitFor(); ok(true, 'genitore: entra anche con maiuscole e spazi');
await g.page.getByText('17:30–19:00', { exact: false }).first().waitFor(); await foto(g, 'genitore-oggi');
await tab(g, 'calendario'); t = await g.testo(); ok(/Questa settimana/.test(t) && /Campo Inventato/.test(t) && /Inventati/.test(t) && !/Presenze|Sposta|Piano/.test(t), 'genitore: allenamenti e gare insieme, senza comandi'); await foto(g, 'genitore-calendario');
ok(/dates=\d{8}T173000%2F\d{8}T190000/.test(await g.page.getByText('Aggiungi al calendario').first().getAttribute('href')), 'genitore: allenamento da aggiungere al calendario');
await g.page.reload(); await g.page.locator('[data-tab="calendario"]').waitFor(); ok(!/Benvenuto/.test(await g.testo()), 'genitore: il telefono ricorda il codice');

const m = await tel(); await m.page.goto(APP + '&entra=' + MIS); await m.page.locator('[data-tab="stats"]').waitFor(); await m.page.waitForFunction(() => !/entra=/.test(location.href));
ok(true, 'mister: entra dal link e il codice sparisce dall\'indirizzo'); await tab(m, 'calendario'); await foto(m, 'mister-calendario');
await bot(m, 'Segna presenze').first().click(); await m.page.getByText('3 presenti su 3').waitFor(); await m.page.getByRole('button', { name: /Prova Due/ }).click(); await m.page.getByText('2 presenti su 3').waitFor(); await foto(m, 'mister-presenze');
await bot(m, 'Salva presenze').click(); await m.page.getByText('Presenti 2 su 3').waitFor(); let p = (await righe('select * from public.partite_presenze'))[0]; ok(p.assenti.join() === 'r2' && p.autore === 'mister', 'mister: presenze salvate');
await m.ctx.setOffline(true); await m.ctx.route('**/rpc/**', r => r.abort()); await bot(m, 'Rivedi presenze').click(); await m.page.getByRole('button', { name: /Prova Due/ }).click(); await bot(m, 'Salva presenze').click(); await m.page.getByText('Presenti 3 su 3').waitFor();
ok((await righe('select * from public.partite_presenze'))[0].assenti.length === 1, 'senza rete: le presenze restano sul telefono');
await m.ctx.unroute('**/rpc/**'); await m.ctx.setOffline(false); await m.page.reload(); await m.page.locator('[data-tab="calendario"]').waitFor(); await m.page.waitForTimeout(700);
ok((await righe('select * from public.partite_presenze'))[0].assenti.length === 0, 'tornata la rete: partono da sole');
await tab(m, 'calendario'); await bot(m, 'Sposta o annulla').nth(1).click(); await m.page.getByPlaceholder('per esempio: campo non disponibile').fill('Campo allagato'); await foto(m, 'mister-annulla'); await bot(m, 'Annulla l\'allenamento').click(); await m.page.getByText('Annullato', { exact: true }).waitFor();
await bot(m, 'Sposta o annulla').nth(2).click(); await bot(m, 'Sposta o cambia campo').click(); await m.page.getByLabel('Campo o palestra').fill('Palestra Fantasia'); await bot(m, 'Salva lo spostamento').click(); await m.page.getByText('Cambio campo').waitFor(); await foto(m, 'mister-dopo');
await bot(m, 'Presenze').click(); t = await m.testo(); ok(/Prova Due\s+1 su 1/.test(t) && t.indexOf('Prova Due') < t.indexOf('Prova Uno'), 'mister: riepilogo in ordine alfabetico'); await foto(m, 'riepilogo');
ok(!m.corpi.some(b => /"bd"|"accessi"/.test(b)), 'mister: non riceve compleanni e codici');
await tab(g, 'calendario'); await g.page.reload(); await tab(g, 'calendario'); await g.page.getByText('Campo allagato', { exact: false }).waitFor(); ok(/Palestra Fantasia(?!, Via Esempio)/.test(await g.testo()) && !g.corpi.some(b => /presenti|assenti/.test(b)), 'genitore: vede annullamento e cambio campo, mai le presenze'); await foto(g, 'genitore-dopo');

await db.query(`update public.partite_accessi set genitori = 'nuovocod1'`); await g.page.reload(); await g.page.getByText('Benvenuto').waitFor(); ok(!/Prova|Campo Inventato/.test(JSON.stringify(await g.page.evaluate(() => ({ ...localStorage })))), 'codice cambiato: il telefono torna fuori e la copia salvata si svuota');
const s = await tel(); await s.page.goto(BASE + 'societa.html'); await s.page.getByText('Bilanci per annata').waitFor(); ok(!/ritrovo/.test(await s.testo()), 'società: niente ritrovo');
const vecchio = await dbPartite(); await vecchio.exec('revoke select on public.stato from anon'); const v = await apriTelefono(contesto, vecchio, DIR, { viewport: { width: W, height: 844 } }); await v.page.goto(APP); await v.page.getByText('Gol segnati').waitFor(); await tab(v, 'calendario'); ok(/non sono ancora attivi/.test(await v.testo()), 'script non ancora lanciato: l\'app funziona e lo dice');
const veri = errori.filter(e => !/Failed to load resource/.test(e)); ok(!veri.length, 'nessun errore in pagina ' + veri.slice(0, 4).join(' | '));
await browser.close();
