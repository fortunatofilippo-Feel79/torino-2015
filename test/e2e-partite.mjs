// Collaudo dell'app partite e del quadro società su telefono simulato, con una squadra inventata.
import fs from 'fs';
import { avvia, BASE } from './browser.mjs';
import { dbPartite, chiama, comeAnon, archivio, PASSO1, PASSO2 } from './db-partite.mjs';
const SHOTS = new URL('./shots/', import.meta.url).pathname; fs.mkdirSync(SHOTS, { recursive: true });
const ok = (c, m) => { if (!c) { console.error('FALLITO:', m); process.exitCode = 1; } else console.log('ok -', m); };
const attendi = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise(r => setTimeout(r, 150)); } return false; };
const { browser, contesto, errori } = await avvia(null);
async function telefono(db, memoria = {}) {
  const { ctx, page } = await contesto();
  const corpi = [];
  await ctx.route('https://wsedwqqqagmfuciuxiix.supabase.co/**', async r => {
    const u = new URL(r.request().url()); const fn = (u.pathname.match(/\/rpc\/(\w+)/) || [])[1];
    const json = (status, x) => { const body = JSON.stringify(x ?? null); corpi.push(body); return r.fulfill({ status, contentType: 'application/json', body }); };
    try {
      if (fn) return json(200, await chiama(db, fn, JSON.parse(r.request().postData() || '{}')));
      if (u.pathname.endsWith('/stato')) {
        const id = (u.searchParams.get('id') || '').replace('eq.', '');
        return json(200, await comeAnon(db, 'select id, dati, aggiornato from public.stato' + (id ? ' where id = $1' : ' order by id desc'), id ? [id] : []));
      }
      return json(404, {});
    } catch (e) { return json(/does not exist/.test(e.message) ? 404 : /permission/.test(e.message) ? 401 : 400, { message: e.message }); }
  });
  for (const h of ['api.open-meteo.com', 'geocoding-api.open-meteo.com']) await ctx.route(`https://${h}/**`, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.addInitScript(m => { if (!localStorage.getItem('prova')) { localStorage.setItem('prova', '1'); for (const k in m) localStorage.setItem(k, m[k]); } }, memoria);
  const testo = () => page.evaluate(() => document.body.innerText);
  const locale = () => page.evaluate(() => localStorage.getItem('torinoMP:db:2015') || '');
  return { ctx, page, corpi, testo, locale, foto: n => page.screenshot({ path: SHOTS + 'partite-' + n + '.png', fullPage: true }) };
}
const APP = BASE + '?squadra=2015', DIR = { 'torinoMP:chiave:2015': 'pwd-dirigente' };
const riservato = x => /SEGRETO|"bd"|"relazione"|playerId/.test(x);

for (const chiuso of [false, true]) {
  const db = await dbPartite(); if (chiuso) await db.exec(PASSO2);
  const q = chiuso ? ' [passo 2]' : ' [passo 1]';
  { // genitore, con la copia completa salvata dalla versione precedente
    const vecchia = JSON.stringify(await archivio(db));
    const g = await telefono(db, { 'torinoMP:db:2015': vecchia });
    await g.page.goto(APP); await g.page.getByText('In campo ora', { exact: false }).first().waitFor();
    let t = await g.testo(); if (!chiuso) await g.foto('genitore-diretta');
    ok(/Prova Uno/.test(t) && !/non assegnato/.test(t) && !/Statistiche/.test(t), 'genitore: diretta con chi è in campo, senza marcatori e senza Statistiche' + q);
    await g.page.getByRole('button', { name: 'Storico', exact: true }).click(); t = await g.testo(); if (!chiuso) await g.foto('genitore-storico');
    ok(/Finti FC/.test(t) && !/Gol:/.test(t) && !/Prova Due/.test(t), 'genitore: storico con risultato, senza marcatori' + q);
    ok(!g.corpi.some(riservato), 'genitore: al telefono non arriva nulla di riservato' + q);
    ok(!riservato(await g.locale()) && (await g.locale()).includes('"pubblica"'), 'genitore: la vecchia copia completa sul telefono viene sostituita' + q);
    await g.ctx.close();
  }
  { // dirigente
    const d = await telefono(db, DIR);
    await d.page.goto(APP); await d.page.getByText('Gol segnati').waitFor();
    ok(/Noi Prova Uno/.test((await d.testo()).replace(/\s+/g, ' ')), 'dirigente: vede il marcatore' + q);
    await d.page.getByRole('button', { name: 'Statistiche', exact: true }).click(); if (!chiuso) await d.foto('dirigente-statistiche');
    ok(/Prova Due/.test(await d.testo()), 'dirigente: Statistiche complete' + q);
    await d.page.getByRole('button', { name: 'Storico', exact: true }).click();
    ok(/Gol: Prova Due/.test(await d.testo()) && /Relazione fine gara ✓/.test(await d.testo()), 'dirigente: marcatori e relazione nello storico' + q);
    await d.ctx.close();
  }
  { // genitore che riceve la password: prima sbagliata, poi giusta; poi la toglie
    const d = await telefono(db);
    await d.page.goto(APP); await d.page.getByText('In campo ora', { exact: false }).first().waitFor();
    await d.page.getByRole('button', { name: 'Squadra', exact: true }).click(); await d.page.getByText('Impostazioni', { exact: true }).click();
    const campo = d.page.getByPlaceholder('la chiave ricevuta dalla società');
    await campo.fill('sbagliata'); await d.page.getByRole('button', { name: 'Attiva la modifica' }).click(); await d.page.getByText('chiave di scrittura non valida', { exact: false }).waitFor();
    ok(!/Statistiche/.test(await d.testo()) && !riservato(await d.locale()), 'password sbagliata: resta la vista pubblica' + q);
    await campo.fill('pwd-dirigente'); await d.page.getByRole('button', { name: 'Attiva la modifica' }).click(); await d.page.getByText('Modifica attiva', { exact: false }).waitFor();
    ok(/Statistiche/.test(await d.testo()) && riservato(await d.locale()), 'password giusta: dati completi' + q);
    let a = await archivio(db); ok(a.matches[0].relazione.infortuni === 'SEGRETO-INFORTUNIO' && a.roster[0].bd === '03-14' && a.matches[0].goals[0].playerId === 'r2' && !a.vista, 'entrare con la password non toglie nulla dall\'archivio' + q);
    await campo.fill(''); await d.page.getByRole('button', { name: 'Aggiorna chiave' }).click();
    ok(await attendi(async () => !riservato(await d.locale())) && !/Statistiche/.test(await d.testo()), 'tolta la password: si torna alla vista pubblica' + q);
    await d.ctx.close();
  }
  { // aiutante
    const a = await telefono(db);
    await a.page.goto(APP + '&aiutante=1&codice=sbagliato'); await a.page.getByText('non funziona più', { exact: false }).waitFor(); ok(true, 'aiutante: codice sbagliato rifiutato' + q);
    await a.page.goto(APP + '&aiutante=1&codice=cod-aiutante'); await a.page.getByText('Gol segnati').waitFor(); if (!chiuso) await a.foto('aiutante-diretta');
    const prima = (await archivio(db)).matches[1].goals.length;
    await a.page.getByText(/gol/i).filter({ hasText: /Inventati|loro/i }).first().click().catch(() => {});
    ok(await attendi(async () => (await archivio(db)).matches[1].goals.length === prima + 1), 'aiutante: il gol arriva sul server' + q);
    const x = await archivio(db);
    ok(x.matches[0].relazione.infortuni === 'SEGRETO-INFORTUNIO' && x.tornei[0].relazione && x.roster[0].bd === '03-14' && !x.vista, 'aiutante: relazioni e compleanni restano sul server' + q);
    ok(!a.corpi.some(b => /SEGRETO-(INF|TOR)|"bd"|"relazione"/.test(b)), 'aiutante: non riceve relazioni e compleanni' + q);
    await a.ctx.close();
  }
  { // annata appena creata, archivio vuoto
    const n = await telefono(db);
    await n.page.goto(BASE + '?squadra=2016'); await n.page.getByRole('button', { name: 'Squadra', exact: true }).click(); await n.page.getByText('Impostazioni', { exact: true }).click();
    await n.page.getByPlaceholder('la chiave ricevuta dalla società').fill('pwd-nuova'); await n.page.getByRole('button', { name: 'Attiva la modifica' }).click();
    await n.page.getByText('Modifica attiva', { exact: false }).waitFor(); await n.page.getByText('Rosa', { exact: true }).click();
    await n.page.getByPlaceholder('Nome del ragazzo').fill('Prova Nuovo'); await n.page.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    ok(await attendi(async () => /Prova Nuovo/.test(JSON.stringify((await db.query(`select dati from public.stato where id='2016'`)).rows[0]))), 'annata nuova: il dirigente entra e aggiunge un ragazzo' + q);
    await n.ctx.close();
  }
  { // società ed elenco annate
    const s = await telefono(db); await s.page.goto(BASE + 'societa.html'); await s.page.getByText('Bilanci per annata').waitFor(); const t = await s.testo(); if (!chiuso) await s.foto('societa');
    ok(/Finti FC|Inventati/.test(t) && /2 conv\./.test(t) && !/Impiego|Prova/.test(t) && !s.corpi.some(b => /Prova/.test(b)), 'società: risultati e convocati, nessun nome' + q);
    await s.page.goto(BASE); await s.page.getByText('2016').first().waitFor(); ok(true, 'elenco annate' + q); await s.ctx.close();
  }
}
{ // app nuova con il database ancora vecchio: deve funzionare lo stesso
  const db = await dbPartite({ passo1: false }), q = ' [database di prima]';
  const g = await telefono(db); await g.page.goto(APP); await g.page.getByText('In campo ora', { exact: false }).first().waitFor();
  ok(!riservato(await g.locale()) && !/Statistiche/.test(await g.testo()), 'genitore: vista ridotta' + q); await g.ctx.close();
  const a = await telefono(db); await a.page.goto(APP + '&aiutante=1&codice=cod-aiutante'); await a.page.getByText('Gol segnati').waitFor();
  ok((await archivio(db)).matches[0].relazione && !(await archivio(db)).vista, 'aiutante: entra senza perdere le relazioni' + q);
  await db.exec(PASSO1); const prima = (await archivio(db)).matches[1].goals.length;
  await a.page.getByText(/gol/i).filter({ hasText: /Inventati|loro/i }).first().click().catch(() => {});
  ok(await attendi(async () => (await archivio(db)).matches[1].goals.length === prima + 1) && (await archivio(db)).matches[0].relazione, 'passo 1 lanciato a partita in corso: si continua a segnare'); await a.ctx.close();
  const s = await telefono(await dbPartite({ passo1: false })); await s.page.goto(BASE + 'societa.html'); await s.page.getByText('Bilanci per annata').waitFor(); ok(!/Prova/.test(await s.testo()), 'società' + q); await s.ctx.close();
}
const veri = errori.filter(e => !/Failed to load resource/.test(e)); ok(!veri.length, 'nessun errore in pagina ' + veri.slice(0, 5).join(' | '));
await browser.close();
