// The installable app (dist/app, published at /two-pictures/): served from a local server it has a manifest with
// working icons, home-screen tags, a service worker that takes over, and it opens and trains offline after one visit.
// The single-file page (dist/two-pictures.html) has none of that and registers no service worker.
// Run from the project root after node scripts/build.js.
const http = require('http'), fs = require('fs'), path = require('path'), puppeteer = require('puppeteer');
const root = path.resolve('dist/app'), T = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.txt': 'text/plain', '.md': 'text/plain' };
const sl = ms => new Promise(r => setTimeout(r, ms));
const srv = http.createServer((q, s) => { let u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith('/two-pictures/')) { s.writeHead(404); return s.end(); }
  const f = path.join(root, u.slice(14) || 'index.html'); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
srv.listen(0, async () => {
  const base = `http://localhost:${srv.address().port}/two-pictures/`, errs = [];
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage(); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.setViewport({ width: 390, height: 844 });
  await p.goto(base); await p.evaluate(() => navigator.serviceWorker.ready); await sl(500);
  const man = JSON.parse(await p.evaluate(u => fetch(u).then(r => r.text()), base + 'manifest.webmanifest'));
  if (man.display !== 'standalone' || man.scope !== './' || !man.icons.some(i => i.purpose === 'maskable')) errs.push('manifest ' + JSON.stringify(man));
  for (const i of [...man.icons.map(x => x.src), 'icons/apple-touch-icon.png', 'licenses/stockfish-COPYING.txt', 'licenses/cburnett-COPYING-GPLv2.txt'])
    if (await p.evaluate(u => fetch(u).then(r => r.status), base + i) !== 200) errs.push('missing ' + i);
  const head = await p.evaluate(() => [!!document.querySelector('link[rel=manifest]'), !!document.querySelector('link[rel=apple-touch-icon]'), !!document.querySelector('meta[name=apple-mobile-web-app-capable]')]);
  if (head.includes(false)) errs.push('home-screen tags ' + head);
  await p.reload(); await sl(300); if (!(await p.evaluate(() => !!navigator.serviceWorker.controller))) errs.push('service worker did not take over');
  // offline: the page, a drill and the map still work
  await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));
  await p.setOfflineMode(true); await p.reload(); await sl(400);
  if (!(await p.$('#v-home .three a[href="#study"]'))) errs.push('offline home');
  await p.evaluate(() => { location.hash = 'study'; }); await sl(200);
  if ((await p.$eval('#v-study h1', e => e.textContent)) !== 'what matters most here?' || (await p.$$('#tlist li')).length !== 5) errs.push('offline study');
  await p.evaluate(() => { location.hash = 'fin-all'; }); await sl(200); if ((await p.$$('#fb .sq .pc')).length < 3) errs.push('offline drill');
  await p.evaluate(() => { location.hash = 'map-0'; }); await sl(200); if (!(await p.$eval('#v-mapd', e => e.classList.contains('on')))) errs.push('offline map');
  await p.setOfflineMode(false);
  // the single file stays a plain page
  const one = fs.readFileSync('dist/two-pictures.html', 'utf8'); if (/serviceWorker\.register|rel="manifest"|<!--PWA-->/.test(one)) errs.push('single file has PWA parts');
  const sw = fs.readFileSync('dist/app/sw.js', 'utf8'); if (/\/\*VERSION\*\//.test(sw)) errs.push('service worker version not filled');
  console.log(errs.join('\n') || 'no errors (installable app: manifest, icons, service worker, offline)'); await b.close(); srv.close(); if (errs.length) process.exitCode = 1;
});
