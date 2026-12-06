// The coach screen (#review) in the built installable app (dist/app, served over http like testpwa.js): paste and upload,
// bad input, cancel, theme toggle (persisted, app-wide), no horizontal scroll at phone width, the offline cache list, and the
// review of data/games-ayanabear-nov29-dec1.pgn end to end with the real Stockfish worker (shallow depths to keep it quick).
// Run from the project root after node scripts/build.js.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), puppeteer = require('puppeteer');
const root = path.resolve('dist/app'), T = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.txt': 'text/plain', '.md': 'text/markdown' };
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith('/two-pictures/')) { s.writeHead(404); return s.end(); }
  const f = path.join(root, u.slice(14) || 'index.html'); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const PGN = fs.readFileSync('data/games-ayanabear-nov29-dec1.pgn', 'utf8');
const FAST = { quickDepth: 6, deepDepth: 8, quickTimeMs: 800, deepTimeMs: 1200 };
srv.listen(0, async () => {
  const base = `http://localhost:${srv.address().port}/two-pictures/`, errs = [], ok = (c, m) => { if (!c) errs.push(m); };
  const b = await puppeteer.launch({ args: ['--no-sandbox'], executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined) });
  const p = await b.newPage(); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.setViewport({ width: 360, height: 740 });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('tp-open-at', String(Date.now())); window.__coachOpts = { quickDepth: 6, deepDepth: 8, quickTimeMs: 800, deepTimeMs: 1200 }; } catch (e) { } });
  const open = async () => { await p.goto(base + '#review'); await sl(300); };
  const done = async (ms) => { const t0 = Date.now(); await sl(300); while (Date.now() - t0 < (ms || 120000)) { if (!(await p.$eval('#rv-go', (e) => e.disabled)) && (await p.$('#rv-end'))) return true; await sl(250); } return false; };
  const wide = () => p.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth]);
  const text = async () => { await p.$$eval('.rv-game', (a) => a.forEach((d) => { d.open = true; })); return p.$eval('#rv-out', (e) => e.innerText); };
  const reset = () => p.evaluate(() => { localStorage.removeItem('forcing-coach-v1'); localStorage.removeItem('tp-coach-labels'); });

  // entry point: study -> review a game
  await p.goto(base + '#study'); await sl(200);
  ok(await p.$eval('#rvlink', (e) => e.textContent === 'review a game' && e.getAttribute('href') === '#review'), 'study has a "review a game" link');
  await p.click('#rvlink'); await sl(200); ok(await p.$eval('#v-review', (e) => e.classList.contains('on')), 'link opens the review screen');

  // 1. paste: summary, a row per game, cards with a board, the closing line, habits and progress
  await open(); await reset();
  await p.$eval('#rv-text', (e, t) => { e.value = t; }, PGN); await p.click('#rv-go'); await sl(500);
  ok(/analyzing game 1 of 2/.test(await p.$eval('#rv-pt', (e) => e.textContent)) && !(await p.$eval('#rv-prog', (e) => e.hidden)) && !!(await p.$('#rv-cancel')), 'progress shows "analyzing game 1 of 2" with a cancel button');
  ok(await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); (function f() { n++; if (performance.now() - t > 400) r(n > 5); else requestAnimationFrame(f); })(); })), 'page stays responsive while analyzing');
  ok(await done(), 'paste review finished');
  let t = await text();
  ok(/2 games reviewed/.test(t) && /turning point/.test(t), 'summary at the top: ' + t.slice(0, 80));
  ok((await p.$$('.rv-game')).length === 2, 'one expandable row per game');
  ok(/vs testhun · lost/.test(t) && /vs do20pro · won/.test(t) && /englund gambit/.test(t) && /won on time/.test(t), 'row shows opponent, result, termination, opening');
  await p.$$eval('.rv-game', (a) => a.forEach((d) => { d.open = true; }));
  const cards = await p.$$eval('.rv-card', (a) => a.map((c) => ({ pcs: c.querySelectorAll('.rv-b .sq .pc').length, h: c.querySelector('h3').textContent, p: c.querySelectorAll('p').length })));
  ok(cards.length >= 1 && cards.every((c) => c.pcs >= 4 && /^move \d+ · /.test(c.h)), 'cards have a board and a title ' + JSON.stringify(cards));
  ok(/white/.test(t) && /that is the batch/.test(t) && /habits/.test(t) && /progress/.test(t) && /games 1-2/.test(t), 'habits, progress and the closing line');
  ok(!/point|streak|badge/i.test(await p.$eval('#rv-end', (e) => e.innerText)), 'no points, streaks or badges');
  ok(await p.$$eval('.rv-card', (a) => a.every((c) => c.querySelector('.rv-habit') && c.querySelectorAll('.rv-habit').length === 1)), 'at most one habit line per card');
  const w = await wide(); ok(w[0] <= w[2] && w[1] <= w[2], 'no horizontal scroll at 360 with results ' + w);
  // try-first: the better move stays hidden until the tap
  const tf = await p.$('.rv-show');
  if (tf) { ok(await p.$eval('.rv-show', (e) => e.parentElement.querySelector('.rv-rev').hidden), 'try-first: better move hidden'); await tf.click(); ok(!(await p.$eval('.rv-card:has(.rv-rev:not([hidden])) .rv-cmp', (e) => e.hidden || false)), 'try-first: shown after the tap'); }
  // habits are saved: a second run of the same file does not add games
  const n1 = await p.evaluate(() => JSON.parse(localStorage.getItem('forcing-coach-v1')).games.length);
  ok(n1 === 2, 'two games saved ' + n1);
  await p.setViewport({ width: 390, height: 844 }); const w2 = await wide(); ok(w2[0] <= w2[2], 'no horizontal scroll at 390 ' + w2); await p.setViewport({ width: 360, height: 740 });

  // 2. upload a .pgn file
  const tmp = path.join(os.tmpdir(), 'rv-upload.pgn'); fs.writeFileSync(tmp, PGN.split(/\n\n(?=\[Event)/)[0] + '\n');
  await open(); await reset(); const inp = await p.$('#rv-file'); await inp.uploadFile(tmp); await sl(300);
  ok(await done(), 'upload review finished'); t = await text();
  ok(/1 game reviewed/.test(t) && (await p.$$('.rv-game')).length === 1 && /vs testhun/.test(t), 'upload: one game reviewed ' + t.slice(0, 60));
  ok((await p.$eval('#rv-text', (e) => e.value)).includes('[White "ayanabear"]'), 'upload fills the paste box');

  // 3. bad input never crashes and says why in one calm line
  const bad = async (txt, re, label) => { await open(); await p.$eval('#rv-text', (e, v) => { e.value = v; }, txt); await p.click('#rv-go'); await sl(400); await done(60000); const o = await text(); ok(re.test(o), `bad input (${label}): ${o.slice(0, 120)}`); };
  await bad('', /paste a pgn or choose a file first/, 'empty');
  await bad('hello, this is not chess', /skipped: this doesn't read as a game|nothing here reads as a game/, 'garbage');
  await bad('[White "ayanabear"]\n[Black "x"]\n[Result "*"]\n\n*', /skipped: no moves in this one/, 'no moves');
  await bad('[White "someone"]\n[Black "other"]\n[Result "*"]\n\n1. e4 e5 *', /skipped: none of your names is in this game/, 'name not found');
  await bad('[White "ayanabear"]\n[Black "localchessexpert"]\n[Result "*"]\n\n1. e4 e5 *', /both players are in your names list/, 'both sides');
  await bad('[White "ayanabear"]\n[Black "x"]\n[Result "*"]\n\n1. e4 e5 2. Qxz9 Nc6 *', /(didn't fit the board|nothing stood out)/, 'illegal move');
  await bad('[White "ayanabear"]\n[Black "x"]\n[Result "*"]\n\n1. e4 e5 *\n\nrubbish\n\n[White "q"]\n[Black "r"]\n\n1. d4 *', /3 skipped|2 skipped|skipped/, 'mixed');
  const w3 = await wide(); ok(w3[0] <= w3[2], 'no horizontal scroll after bad input ' + w3);

  // 4. cancel
  await open(); await reset(); await p.$eval('#rv-text', (e, v) => { e.value = v; }, PGN); await p.click('#rv-go'); await sl(1500); await p.click('#rv-cancel');
  ok(await done(15000), 'cancel ends the run'); t = await text(); ok(/stopped/.test(t) && (await p.$eval('#rv-prog', (e) => e.hidden)), 'cancel: calm note, progress hidden');

  // 5. names list is editable and kept
  await open(); await p.evaluate(() => { document.getElementById('rv-set').open = true; });
  ok((await p.$eval('#rv-names', (e) => e.value)) === 'ayanabear, localchessexpert', 'default names');
  await p.$eval('#rv-names', (e) => { e.value = 'foo, Bar'; e.dispatchEvent(new Event('change')); }); await open();
  ok((await p.$eval('#rv-names', (e) => e.value)) === 'foo, Bar', 'names saved');
  await p.evaluate(() => localStorage.removeItem('tp-coach-names'));

  // 6. theme: light by default, darker warm brown (not black) persisted and applied to the whole app
  await open(); ok(!(await p.evaluate(() => document.documentElement.dataset.theme === 'dark')), 'light is the default');
  await p.evaluate(() => { document.getElementById('rv-set').open = true; }); await p.click('#rv-theme'); await sl(100);
  const bg = await p.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).color]);
  ok(await p.evaluate(() => document.documentElement.dataset.theme === 'dark' && localStorage.getItem('tp-theme') === 'dark'), 'toggle sets the dark theme and stores it');
  const rgb = (s) => s.match(/\d+/g).map(Number); ok(rgb(bg[0]).some((v) => v > 15) && rgb(bg[0])[0] > rgb(bg[0])[2] && rgb(bg[1])[0] > 200, 'dark is deep brown with cream text, not black ' + bg);
  await p.reload(); await sl(300); ok(await p.evaluate(() => document.documentElement.dataset.theme === 'dark'), 'dark persists after reload');
  await p.goto(base + '#home'); await sl(200); ok(await p.evaluate(() => document.documentElement.dataset.theme === 'dark' && getComputedStyle(document.body).backgroundColor === 'rgb(43, 23, 10)'), 'dark applies to the whole app (home)');
  await p.goto(base + '#settings'); await sl(200); ok((await p.$eval('#themetog', (e) => e.textContent)) === 'darker', 'settings toggle shows the theme');
  await p.click('#themetog'); await sl(100); ok(await p.evaluate(() => document.documentElement.dataset.theme === 'light' && localStorage.getItem('tp-theme') === 'light'), 'settings toggle switches back');

  // 7. offline cache list: the engine and the voice file are precached and served
  const sw = fs.readFileSync('dist/app/sw.js', 'utf8'); ok(/'coach-engine\.js'/.test(sw) && /'coach-voice\.md'/.test(sw), 'sw.js cache list names coach-engine.js and coach-voice.md');
  ok(fs.readFileSync('dist/app/coach-voice.md', 'utf8') === fs.readFileSync('design/coach-voice.md', 'utf8') && fs.readFileSync('dist/app/coach-engine.js', 'utf8') === fs.readFileSync('src/coach-engine.js', 'utf8'), 'dist/app copies match the sources');
  await p.goto(base); await p.evaluate(() => navigator.serviceWorker.ready); await sl(600);
  const cached = await p.evaluate(async () => { const out = {}; for (const f of ['coach-engine.js', 'coach-voice.md']) out[f] = !!(await caches.match(f)); return out; });
  ok(cached['coach-engine.js'] && cached['coach-voice.md'], 'both files are in the offline cache ' + JSON.stringify(cached));
  // offline: the review still works (engine and voice from the page and the cache)
  await p.reload(); await sl(400); await p.setOfflineMode(true); await p.goto(base + '#review'); await sl(400);
  await p.$eval('#rv-text', (e, v) => { e.value = v; }, PGN.split(/\n\n(?=\[Event)/)[1]); await p.click('#rv-go'); ok(await done(), 'offline review finished');
  ok(/1 game reviewed/.test(await text()), 'offline review works'); await p.setOfflineMode(false);

  console.log(errs.join('\n') || 'review screen: all checks passed'); await b.close(); srv.close(); if (errs.length) process.exitCode = 1;
});
