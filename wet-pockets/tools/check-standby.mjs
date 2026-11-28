// When app.js or show.json never arrives, the page must not look empty: the set shows the station card with
// "PLEASE STAND BY. Reload the page." from the HTML itself. When both arrive, the card goes and PLAY plays.
//   PW=<a folder with playwright-core> node wet-pockets/tools/check-standby.mjs <page url>
import { createRequire } from 'module';
const { chromium, devices } = createRequire(process.env.PW + '/package.json')('playwright-core');
const URL = process.argv[2], SHOTS = process.env.SHOTS;
const LINE = 'PLEASE STAND BY. Reload the page.';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--mute-audio'] });
const views = { phone: { ...devices['Pixel 7'], viewport: { width: 412, height: 915 } }, desk: { viewport: { width: 1440, height: 900 } } };
const faults = {
  'app.js blocked': ['**/wet-pockets/app.js*', (r) => r.abort()],
  'app.js 404': ['**/wet-pockets/app.js*', (r) => r.fulfill({ status: 404, contentType: 'text/html', body: 'not found' })],
  'show.json 404': ['**/wet-pockets/show.json*', (r) => r.fulfill({ status: 404, contentType: 'text/html', body: 'not found' })],
  'show.json never answers': ['**/wet-pockets/show.json*', () => {}],
  'show.json not a show': ['**/wet-pockets/show.json*', (r) => r.fulfill({ json: {} })],
};
let bad = 0;
const log = (n, ok, d) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, d ?? ''); };
for (const [v, opt] of Object.entries(views)) {
  for (const [name, [glob, act]] of Object.entries(faults)) {
    const c = await b.newContext(opt), p = await c.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    let hit = 0;
    await p.route(glob, (r) => { hit++; return act(r); });
    await p.goto(URL, { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(4000);
    const s = await p.evaluate((line) => {
      const t = document.getElementById('sbt'), sb = document.getElementById('standby'), r = t.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { text: t.textContent.trim(), same: t.textContent.trim() === line, seen: r.width > 0 && getComputedStyle(t).visibility === 'visible' && (top === t || t.contains(top)),
        card: getComputedStyle(sb).display !== 'none' && /channel55_ident/.test(getComputedStyle(sb).backgroundImage), play: document.getElementById('big').getBoundingClientRect().width > 0,
        fits: document.documentElement.scrollWidth <= innerWidth };
    }, LINE);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/standby-${v}-${name.replace(/[^a-z0-9]+/g, '-')}.png` });
    // whatever is pressed, the card and its line stay and nothing throws
    await p.evaluate(() => { for (const id of ['pp', 'back', 'fwd', 'full']) document.getElementById(id).click(); const k = document.getElementById('seek'); k.value = 50; k.dispatchEvent(new Event('change')); });
    await p.waitForTimeout(300);
    const after = await p.evaluate(() => document.getElementById('sbt').textContent.trim());
    log(`${v}, ${name}: the card and the line`, hit > 0 && s.same && s.seen && s.card && !s.play && s.fits && after === LINE && !errs.length, JSON.stringify({ hit, ...s, after, errs }));
    await c.close();
  }
  { const c = await b.newContext(opt), p = await c.newPage();
    await p.goto(URL, { waitUntil: 'load' });
    const gone = await p.waitForFunction((l) => getComputedStyle(document.getElementById('standby')).display === 'none' && document.getElementById('sbt').textContent !== l && document.querySelectorAll('#list .row').length > 0, LINE, { timeout: 15000 }).then(() => true, () => false);
    await (v === 'phone' ? p.locator('#big').tap() : p.locator('#big').click());
    const plays = await p.waitForFunction(() => { const x = document.getElementById('vid'); return !x.paused && x.currentTime > 0.4; }, null, { timeout: 20000 }).then(() => true, () => false);
    log(`${v}, all arrives: the card goes and the first tap plays`, gone && plays, JSON.stringify({ gone, plays })); await c.close(); }
}
await b.close();
console.log(bad, 'failed');
process.exit(bad ? 1 : 0);
