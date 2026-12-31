// Fotografa le schermate dell'app partite con una squadra inventata.
// Uso: node anteprima-partite.mjs [cartella] [larghezza]
import fs from 'fs';
import { avvia, BASE } from './browser.mjs';
import { dbPartite, oggi } from './db-partite.mjs';
import { apriTelefono } from './telefono-partite.mjs';
const OUT = new URL('./shots/' + (process.argv[2] || 'partite') + '/', import.meta.url).pathname, W = Number(process.argv[3] || 390);
fs.mkdirSync(OUT, { recursive: true });
const nomi = ['Andrea P.', 'Diego M.', 'Elia R.', 'Gabriele N.', 'Jacopo V.', 'Leonardo C.', 'Luca F.', 'Matteo S.', 'Niccolò D.', 'Pietro A.', 'Simone B.', 'Tommaso B.'];
const roster = nomi.map((name, i) => ({ id: 'p' + i, name, bd: i === 2 ? oggi.slice(5) : undefined, ruolo: ['A', 'A', 'C', 'P', 'D', 'C', 'A', 'A', 'D', 'C', 'C', 'D'][i] }));
const ids = roster.map(p => p.id), giorno = n => new Date(Date.parse(oggi) + n * 864e5).toISOString().slice(0, 10);
const gara = (id, n, opponent, x = {}) => ({ id, mod: 1, date: giorno(n), opponent, home: true, address: 'Via Inventata 1, Gallarate', meetTime: '09:45', kickoffTime: '10:30', notes: 'Borraccia', type: 'campionato', tournament: '', status: 'convocata', squad: ids.slice(0, 11), periods: 3, durata: 15, cur: 1, lineup: {}, stints: [], clocks: {}, goals: [], subs: [], ...x });
const finita = (id, n, opp, noi, loro, x = {}) => gara(id, n, opp, { status: 'done', closedAt: 1, cur: 3,
  lineup: Object.fromEntries(ids.map((p, i) => [p, [1, 2, 3].filter(t => (i + t + n) % 3 !== 0)])),
  goals: [...Array(noi)].map((_, i) => ({ id: id + 'g' + i, team: 'us', playerId: ids[i % 4], period: 1 + i % 3 })).concat([...Array(loro)].map((_, i) => ({ id: id + 'l' + i, team: 'them', playerId: null, period: 1 + i % 3 }))), ...x });
const campo = ids.slice(0, 9), inizio = Date.now();
const base = { version: 4, rosterMod: 1, deleted: {}, impostazioni: { mostraCampo: true, mod: 1 }, roster,
  matches: [gara('g1', 2, 'Aurora Blu'), gara('g2', 9, 'Polisportiva Fantasia', { home: false }), finita('f1', -5, 'Virtus Esempio', 4, 2, { relazione: { dirigente: 'Dirigente Finto' } }), finita('f2', -12, 'Real Prova', 1, 1), finita('f3', -19, 'Sporting Immaginario', 0, 2, { home: false, type: 'amichevole' })],
  tornei: [{ id: 't1', mod: 1, nome: 'Torneo di Fantasia', date: giorno(16), home: false, address: '', meetTime: '08:30', notes: '', regole: '', squad: ids, status: 'aperto', creato: 1, periodi: 2, durata: 10 }] };
const live = { ...base, matches: [...base.matches, gara('L', 0, 'Aurora Blu', { status: 'live', cur: 2, lineup: Object.fromEntries(ids.slice(0, 11).map((p, i) => [p, i < 9 ? [1, 2] : [1]])),
  stints: ids.slice(0, 11).map(pid => ({ pid, p: 1, from: 0, to: 900 })).concat(campo.map(pid => ({ pid, p: 2, from: 0, to: null }))), clocks: { 1: { el: 900, st: null }, 2: { el: 312, st: null } },
  goals: [{ id: 'a', team: 'us', playerId: 'p6', period: 1 }, { id: 'b', team: 'them', playerId: null, period: 1 }, { id: 'c', team: 'us', playerId: 'p7', period: 2 }] })] };
const { browser, contesto, errori } = await avvia(null);
const DIR = { 'torinoMP:chiave:2015': 'pwd-dirigente' }, APP = BASE + '?squadra=2015';
async function giro(nome, dati, memoria, passi) {
  const db = await dbPartite(); await db.query(`update public.stato set dati = $1 where id = '2015'`, [JSON.stringify(dati)]);
  const t = await apriTelefono(contesto, db, memoria, { viewport: { width: W, height: 844 }, deviceScaleFactor: 1 }); await passi(t.page, async n => {
    await t.page.waitForTimeout(350);
    const largo = await t.page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (largo > 0) { console.log('SBORDA', nome, n, largo); process.exitCode = 1; }
    await t.page.screenshot({ path: OUT + nome + '-' + n + '.png', fullPage: true }); });
  await t.ctx.close();
}
const tab = async (p, i) => { const l = p.locator('[data-tab]:not([data-tab="calendario"])'); await (await l.count() ? l.nth(i) : p.locator('.noprint').last().locator('button').nth(i)).click(); };
await Promise.all([
  giro('dirigente', base, DIR, async (p, f) => {
    await p.goto(APP); await p.getByText('Aurora Blu').first().waitFor(); await f('1-gare');
    await p.getByText('Aurora Blu').first().click(); await f('2-convocazione');
    await tab(p, 0); await p.getByText(/Nuova convocazione|Nuova gara/).first().click(); await f('3-nuova');
    await tab(p, 1); await f('4-storico'); await tab(p, 2); await f('5-statistiche'); await tab(p, 3); await f('6-squadra');
    await p.getByText('Impostazioni', { exact: true }).click(); await f('7-impostazioni');
  }),
  giro('dirigente-live', live, DIR, async (p, f) => { await p.goto(APP); await p.getByText('Gol segnati').waitFor(); await f('diretta'); }),
  giro('genitore', live, {}, async (p, f) => { await p.goto(APP); await p.getByText('Gol segnati').waitFor(); await f('1-diretta'); await tab(p, 0); await f('2-gare'); await tab(p, 1); await f('3-storico'); await tab(p, 2); await f('4-squadra'); }),
  giro('aiutante', live, {}, async (p, f) => { await p.goto(APP + '&aiutante=1&codice=cod-aiutante'); await p.getByText('Gol segnati').waitFor(); await f('diretta'); }),
  giro('altro', live, {}, async (p, f) => { await p.goto(BASE + 'societa.html'); await p.getByText('Bilanci per annata').waitFor(); await f('societa'); }),
]);
await browser.close();
console.log(errori.filter(e => !/Failed to load resource/.test(e)).join('\n') || 'nessun errore in pagina', '·', fs.readdirSync(OUT).length, 'immagini');
