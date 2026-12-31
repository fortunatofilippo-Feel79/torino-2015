// Telefono simulato collegato al database finto dell'app partite.
import fs from 'fs';
import { chiama, comeAnon } from './db-partite.mjs';
const SHOTS = new URL('./shots/', import.meta.url).pathname; fs.mkdirSync(SHOTS, { recursive: true });
export async function apriTelefono(contesto, db, memoria = {}, opzioni = {}) {
  const { ctx, page } = await contesto(opzioni);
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
