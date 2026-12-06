// The Play screen (#play, in dist/app, served over http like testpwa.js): a short scripted game against a stubbed Maia
// (window.__playOpts: engine, delay, scale, fen) checks setup defaults, tap-to-move with legal-move highlights, the history passed
// to Maia, the clocks (each side's starts after its first move, increment), a loss on time, checkmate, playing as Black (Maia
// moves first, board flipped), resign (two taps), abort (only before the first move pair), repetition, stalemate, insufficient
// material, the fifty-move rule, promotion, a model that will not load, Maia failing mid-game, the PGN and its headers saved in
// the coach's store with a "vs maia" label, "review this game" opening the coach with that game and a one-line summary on top,
// no horizontal scroll at 360 and 390, and one game against the real Maia 1900 with the server down (offline).
// Run from the project root after node scripts/build.js (tests/shots/ is created if missing).
const http = require('http'), fs = require('fs'), path = require('path'), puppeteer = require('puppeteer');
const root = path.resolve('dist/app'), T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.txt': 'text/plain', '.md': 'text/markdown' };
const sl = ms => new Promise(r => setTimeout(r, ms));
let down = false; // "offline": the server drops every connection (page.setOfflineMode alone does not stop the service worker's own fetches)
const srv = http.createServer((q, s) => { if (down) return q.socket.destroy(); const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith('/two-pictures/')) { s.writeHead(404); return s.end(); }
  const f = path.join(root, u.slice(14) || 'index.html'); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });

srv.listen(0, async () => {
  const base = `http://localhost:${srv.address().port}/two-pictures/`, errs = [], ok = (c, m) => { if (!c) errs.push(m); };
  fs.mkdirSync('tests/shots', { recursive: true });
  const b = await puppeteer.launch({ args: ['--no-sandbox'], executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined) });
  const p = await b.newPage(); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.setViewport({ width: 360, height: 740 });
  // the stub: a queue of Maia's moves (UCI); records every call (fen and the history it was given); can fail to load a rating or fail to move.
  // sessionStorage "real" switches the stub off (section 9: the real Maia).
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('tp-open-at', String(Date.now()));
    window.__coachOpts = { quickDepth: 6, deepDepth: 8, quickTimeMs: 800, deepTimeMs: 1200 };
    window.__playOpts = { delay: [0, 0], scale: 1, queue: [], calls: [], failLoad: [], failMove: 0,
      engine: { load: async r => { if (window.__playOpts.failLoad.includes(+r)) throw new Error('no model'); },
        move: async (fen, o) => { const q = window.__playOpts; q.calls.push({ fen, history: o.history }); if (q.failMove > 0) { q.failMove--; throw new Error('boom'); } return q.queue.shift() || null; } } };
    if (sessionStorage.getItem('real')) delete window.__playOpts; } catch (e) { } });
  const tap = sq => p.click(`#vs-b .sq[aria-label^="${sq}"]`);
  const mv = async (a, c) => { await tap(a); await tap(c); await sl(120); };
  const say = () => p.$eval('#vs-say', e => e.textContent);
  const secs = async id => { const t = await p.$eval(id, e => e.textContent); const m = t.match(/^(\d+):(\d\d)$/); return m ? +m[1] * 60 + +m[2] : parseFloat(t); };
  const wide = () => p.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth]);
  const noScroll = async what => { const w = await wide(); ok(w[0] <= w[2] && w[1] <= w[2], `no horizontal scroll at ${w[2]}: ${what} ${w}`); };
  const both = async what => { await noScroll(what); await p.setViewport({ width: 390, height: 844 }); await noScroll(what); await p.setViewport({ width: 360, height: 740 }); };
  const lastPgn = () => p.evaluate(() => localStorage.getItem('tp-play-last'));
  const hdr = (pgn, k) => (pgn.match(new RegExp('\\[' + k + ' "([^"]*)"\\]')) || [])[1];
  const queue = (...m) => p.evaluate(m => { window.__playOpts.queue = m; window.__playOpts.calls = []; }, m);
  const fresh = () => p.evaluate(() => { for (const k of ['forcing-coach-v1', 'tp-coach-labels', 'tp-play-last', 'tp-play-setup']) localStorage.removeItem(k); });
  const setup = async (col, tc) => { await p.goto('about:blank'); await p.goto(base + '#play'); await sl(300); await fresh(); await p.reload(); await sl(300); await p.click(`#vs-col button[data-v=${col}]`); if (tc) await p.click(`#vs-tc button[data-v="${tc}"]`); };
  const start = async () => { await p.click('#vs-start'); await sl(200); };
  const end = async () => { for (let i = 0; i < 80; i++) { if (!(await p.$eval('#vs-end', e => e.hidden))) return true; await sl(100); } return false; };
  const done = async ms => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 120000)) { if (!(await p.$eval('#rv-go', e => e.disabled)) && (await p.$('#rv-end'))) return true; await sl(250); } return false; };

  // ---- the entry on the home, and the setup screen
  await p.goto(base + '#home'); await sl(300); await fresh();
  ok(await p.$eval('#v-home .three a[href="#play"]', e => /play/.test(e.textContent) && !/soon/.test(e.textContent)), 'home: the play entry is there and is no longer "soon"');
  await p.click('#v-home .three a[href="#play"]'); await sl(300);
  ok(await p.$eval('#v-vs', e => e.classList.contains('on')) && !(await p.$eval('#vs-setup', e => e.hidden)), 'play opens the setup screen');
  ok((await p.$eval('#vs-rate', e => e.value)) === '1900', 'rating defaults to 1900');
  ok((await p.$$eval('#vs-rate option', a => a.map(o => o.value).join())) === '1100,1200,1300,1400,1500,1600,1700,1800,1900', 'ratings 1100 to 1900');
  ok((await p.$eval('#vs-tc button.on', e => e.textContent)) === '3+2' && (await p.$$eval('#vs-tc button', a => a.map(e => e.textContent).join())) === '3+2,5+0,10+0', 'time control defaults to 3+2, also 5+0 and 10+0');
  ok((await p.$$eval('#vs-col button', a => a.map(e => e.textContent).join())) === 'white,black,random' && (await p.$eval('#vs-col button.on', e => e.textContent)) === 'random', 'colour: white, black, random (default random)');
  await both('setup');
  ok(await p.$eval('#v-vs', e => getComputedStyle(e).fontFamily.includes('Montserrat')), 'Montserrat');
  await p.screenshot({ path: 'tests/shots/play-setup.png' });

  // ---- 1. as White: legal moves, the history given to Maia, the clocks (fool's mate, lost)
  await setup('w', '3+2'); await queue('e7e5', 'd8h4'); await start();
  ok(!(await p.$eval('#vs-game', e => e.hidden)) && (await p.$eval('#vs-setup', e => e.hidden)), 'start shows the game');
  ok((await p.$eval('#vs-b .sq:first-child', e => e.getAttribute('aria-label'))).startsWith('a8'), 'as White the board has a8 top left');
  ok((await p.$eval('#vs-ck-m', e => e.textContent)) === '3:00' && (await p.$eval('#vs-ck-o', e => e.textContent)) === '3:00', 'both clocks show 3:00');
  await sl(1300); ok((await secs('#vs-ck-m')) === 180 && (await secs('#vs-ck-o')) === 180, 'no clock runs before the first move');
  ok((await say()) === 'your move.', 'status: your move');
  await tap('e2'); let tg = await p.$$eval('#vs-b .sq.tg', a => a.map(e => e.getAttribute('aria-label').slice(0, 2)).sort().join());
  ok(tg === 'e3,e4', 'e2 pawn: legal targets e3,e4 only (' + tg + ')');
  await tap('e5'); ok((await p.$$('#vs-b .sq.sel')).length === 0, 'a tap that is not a move or a piece clears the selection');
  await tap('g1'); tg = await p.$$eval('#vs-b .sq.tg', a => a.map(e => e.getAttribute('aria-label').slice(0, 2)).sort().join()); ok(tg === 'f3,h3', 'knight g1: f3,h3 (' + tg + ')');
  await tap('a1'); ok((await p.$$('#vs-b .sq.tg')).length === 0 && (await p.$$('#vs-b .sq.sel')).length === 1, 'a rook with no moves shows no targets');
  await tap('e7'); ok((await p.$$('#vs-b .sq.sel')).length === 0, 'cannot select the other side\'s piece');
  await tap('f2'); await tap('f3'); await sl(300);
  ok((await p.$$eval('#vs-b .sq.last', a => a.length)) === 2, 'the last move is highlighted');
  const c1 = await p.evaluate(() => window.__playOpts.calls.map(c => [c.fen.split(' ').slice(0, 2).join(' '), c.history.length]));
  ok(JSON.stringify(c1) === JSON.stringify([['rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b', 1]]), 'Maia was given the history (1 earlier position): ' + JSON.stringify(c1));
  ok((await p.evaluate(() => window.__playOpts.calls[0].history[0])).startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'), 'the history ends with the position before Maia\'s');
  await sl(1300); const run1 = await secs('#vs-ck-m'); ok(run1 <= 179 && run1 >= 176, 'my clock runs after my first move and Maia\'s reply: ' + run1);
  ok((await secs('#vs-ck-o')) === 180, 'Maia\'s clock stands still while it is my move: ' + await secs('#vs-ck-o'));
  await tap('g2'); await tap('g4'); await sl(300);
  ok((await secs('#vs-ck-m')) > 180, 'increment: my clock is back above 3:00 after my move (' + await secs('#vs-ck-m') + ')');
  const c2 = await p.evaluate(() => window.__playOpts.calls.map(c => c.history.length)); ok(JSON.stringify(c2) === '[1,3]', 'the history grows with the game: ' + c2);
  ok(await end(), 'the game ends'); ok((await say()) === 'checkmate. maia won.', 'checkmate line: ' + await say());
  ok((await p.$$eval('#vs-b .sq.tg', a => a.length)) === 0, 'no targets after the game');
  ok(await p.$eval('#vs-ctl', e => e.hidden), 'resign and abort are gone after the game');
  let pgn = await lastPgn(); ok(!!pgn, 'a PGN was kept'); pgn = pgn || '';
  const H = { Event: 'Game vs Maia 1900', Site: 'Two Pictures', White: 'ayanabear', Black: 'Maia 1900', Result: '0-1', TimeControl: '180+2', Termination: 'Maia 1900 won by checkmate' };
  for (const k of Object.keys(H)) ok(hdr(pgn, k) === H[k], `PGN header ${k}: ${hdr(pgn, k)}`);
  ok(/^\d{4}\.\d\d\.\d\d$/.test(hdr(pgn, 'Date') || ''), 'PGN Date ' + hdr(pgn, 'Date'));
  ok(/1\. f3 \{\[%clk 0:03:00\]\} e5 \{\[%clk 0:03:00\]\} 2\. g4 \{\[%clk 0:03:0\d\]\} Qh4# \{\[%clk 0:03:0\d\]\} 0-1\s*$/.test(pgn), 'PGN moves with clocks: ' + pgn.split('\n').pop());
  let st = await p.evaluate(() => JSON.parse(localStorage.getItem('forcing-coach-v1'))); ok(st.games.length === 1 && st.games[0].side === 'white', 'saved in the coach\'s store: ' + JSON.stringify(st.games));
  ok(/vs maia 1900/.test(await p.evaluate(() => localStorage.getItem('tp-coach-labels'))), 'a "vs maia" label is kept for it');
  ok(/vs maia 1900/.test(await p.$eval('#vs-endnote', e => e.textContent)), 'the end screen carries a small "vs maia" note');
  await both('game over'); await p.screenshot({ path: 'tests/shots/play-end.png' });

  // ---- 2. review this game opens the coach with that game, and runs it
  await p.click('#vs-review'); await sl(400);
  ok((await p.evaluate(() => location.hash)) === '#review' && (await p.$eval('#v-review', e => e.classList.contains('on'))), 'review this game opens the coach screen');
  ok((await p.$eval('#rv-text', e => e.value)) === pgn, 'the coach has this game\'s PGN');
  ok(/analyzing game 1 of 1/.test(await p.$eval('#rv-pt', e => e.textContent)) || !!(await p.$('#rv-end')), 'the coach review started');
  ok(await done(), 'the review finished');
  const top0 = await p.$eval('#rv-top', e => e.textContent);
  ok(/^you lost as white against maia 1900\. /.test(top0), 'summary line on top: ' + top0 + ' | ' + (await p.$eval('#rv-out', e => e.innerText)).slice(0, 300));
  ok(!/streak|badge|score/i.test(top0), 'no scores, streaks or badges in the summary line');
  await noScroll('review');
  await p.evaluate(() => { location.hash = '#play'; }); await sl(300);
  ok(!(await p.$eval('#vs-end', e => e.hidden)), 'back on play the finished game is still shown');
  await p.click('#vs-again'); await sl(200); ok(!(await p.$eval('#vs-setup', e => e.hidden)), 'play again returns to the setup');

  // ---- 3. as Black: Maia moves first, the board is flipped, and I mate her
  await setup('b', '5+0'); await queue('f2f3', 'g2g4'); await start(); await sl(300);
  ok((await p.$eval('#vs-b .sq:first-child', e => e.getAttribute('aria-label'))).startsWith('h1'), 'as Black the board is flipped (h1 top left)');
  ok((await p.$$eval('#vs-b .sq.last', a => a.length)) === 2, 'Maia (White) has moved first');
  ok((await p.evaluate(() => window.__playOpts.calls.length)) === 1 && (await p.evaluate(() => window.__playOpts.calls[0].history.length)) === 0, 'Maia\'s first move came with an empty history');
  ok((await secs('#vs-ck-m')) === 300 && (await secs('#vs-ck-o')) === 300, '5+0: both clocks 5:00');
  await tap('e1'); ok((await p.$$('#vs-b .sq.sel')).length === 0, 'as Black I cannot select a White piece');
  ok(await p.$eval('#vs-abort', e => !e.hidden), 'abort is there before the first move pair is done');
  await mv('e7', 'e5'); ok(await p.$eval('#vs-abort', e => e.hidden), 'abort is gone once both sides have moved');
  await mv('d8', 'h4'); ok(await end(), 'the game ends'); ok((await say()) === 'checkmate. you won.', 'I won by checkmate: ' + await say());
  pgn = (await lastPgn()) || ''; ok(hdr(pgn, 'White') === 'Maia 1900' && hdr(pgn, 'Black') === 'ayanabear' && hdr(pgn, 'Result') === '0-1' && hdr(pgn, 'TimeControl') === '300+0' && hdr(pgn, 'Termination') === 'ayanabear won by checkmate', 'PGN as Black: ' + pgn.split('\n').slice(0, 11).join(' '));
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('forcing-coach-v1')).games[0].side)) === 'black', 'stored as a Black game');

  // ---- 4. loss on time (clock 400x faster: 3 minutes in about 0.45 s)
  await setup('w', '3+2'); await queue('e7e5'); await p.evaluate(() => { window.__playOpts.scale = 400; }); await start();
  await mv('e2', 'e4'); ok((await p.evaluate(() => window.__playOpts.calls.length)) === 1, 'Maia answered');
  ok(await end(), 'my flag falls'); ok((await say()) === 'you lost on time.', 'loss on time: ' + await say());
  pgn = (await lastPgn()) || ''; ok(hdr(pgn, 'Result') === '0-1' && hdr(pgn, 'Termination') === 'Maia 1900 won on time', 'PGN time loss: ' + hdr(pgn, 'Termination') + ' ' + hdr(pgn, 'Result'));
  ok((await secs('#vs-ck-m')) === 0, 'my clock shows zero');

  // ---- 5. resign takes two taps; the review of that game has a turning point (a hung queen) and one soft habit
  await setup('w', '3+2'); await queue('e7e5', 'b8c6', 'c6e5'); await start();
  await mv('e2', 'e4'); await mv('d1', 'h5'); await mv('h5', 'e5'); await sl(300);
  await p.click('#vs-resign'); ok((await p.$eval('#vs-resign', e => e.textContent)) === 'tap again to resign' && (await p.$eval('#vs-end', e => e.hidden)), 'resign asks for a second tap');
  await p.click('#vs-resign'); ok(await end(), 'the second tap resigns'); ok((await say()) === 'you resigned.', 'resign line');
  pgn = (await lastPgn()) || ''; ok(hdr(pgn, 'Result') === '0-1' && hdr(pgn, 'Termination') === 'Maia 1900 won by resignation', 'PGN resign: ' + hdr(pgn, 'Termination'));
  ok(hdr(pgn, 'Opening') === "King's Pawn Game", 'opening in the PGN: ' + hdr(pgn, 'Opening'));
  await p.click('#vs-review'); await sl(400); ok(await done(), 'second review finished');
  const top = await p.$eval('#rv-top', e => e.textContent);
  ok(/^you lost as white against maia 1900\. the turning point was move 3, Qxe5\+?\. /.test(top) && /habit|forget the last move|simplify|grim defense/.test(top), 'summary: result, turning point, one soft habit: ' + top);
  ok(/king's pawn game/.test(await p.$eval('#rv-out', e => { e.querySelectorAll('.rv-game').forEach(d => { d.open = true; }); return e.innerText.toLowerCase(); })), 'the coach shows the opening');
  await p.screenshot({ path: 'tests/shots/play-review.png' });
  st = await p.evaluate(() => JSON.parse(localStorage.getItem('forcing-coach-v1'))); ok(st.games.length === 1 && st.games[0].tags.length >= 1, 'the review replaced the saved record with its tags (still one game): ' + JSON.stringify(st.games));

  // ---- 6. abort before the first move pair: nothing is saved
  await setup('w'); await queue('e7e5'); await p.evaluate(() => { window.__playOpts.delay = [4000, 4000]; }); await start(); await mv('e2', 'e4');
  ok(await p.$eval('#vs-abort', e => !e.hidden), 'abort shows while Maia is still to answer my first move');
  await p.click('#vs-abort'); await sl(200);
  ok(!(await p.$eval('#vs-setup', e => e.hidden)) && !(await lastPgn()) && !(await p.evaluate(() => localStorage.getItem('forcing-coach-v1'))), 'abort returns to setup and saves nothing');

  // ---- 7. endings from a start position (test hook): stalemate, insufficient material, fifty-move rule, promotion, repetition
  const from = async (fen, ...moves) => { await setup('w'); await p.evaluate(f => { window.__playOpts.fen = f; }, fen); await queue(); await start(); for (const [a, c] of moves) await mv(a, c); };
  await from('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', ['f1', 'f7']); ok((await end()) && (await say()) === 'draw by stalemate.', 'stalemate: ' + await say());
  pgn = (await lastPgn()) || ''; ok(hdr(pgn, 'Result') === '1/2-1/2' && hdr(pgn, 'Termination') === 'Game drawn by stalemate' && hdr(pgn, 'FEN') === '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1' && hdr(pgn, 'SetUp') === '1', 'stalemate PGN ' + pgn.split('\n').slice(0, 12).join(' '));
  await from('7k/8/5K2/8/8/8/6n1/5B2 w - - 0 1', ['f1', 'g2']); ok((await end()) && (await say()) === 'draw by insufficient material.', 'insufficient material: ' + await say());
  await from('4k3/8/8/8/8/8/8/R3K3 w - - 99 80', ['a1', 'a2']); ok((await end()) && (await say()) === 'draw by the fifty-move rule.', 'fifty-move rule: ' + await say());
  await from('7k/P7/8/8/8/8/8/K7 w - - 0 1'); await queue('h8g8');
  await tap('a7'); await tap('a8'); await sl(150);
  ok(!(await p.$eval('#vs-promo', e => e.hidden)) && (await p.$$('#vs-promo button')).length === 4 && (await say()) === 'choose a piece.', 'promotion: a choice of four pieces appears');
  await p.click('#vs-promo button[data-k=R]'); await sl(400);
  ok((await p.$eval('#vs-b .sq[aria-label^="a8"]', e => e.getAttribute('aria-label'))) === 'a8 white rook', 'underpromotion to a rook: ' + await p.$eval('#vs-b .sq[aria-label^="a8"]', e => e.getAttribute('aria-label')));
  await p.click('#vs-resign'); await p.click('#vs-resign'); await end(); ok(/1\. a8=R/.test((await lastPgn()) || ''), 'promotion in the PGN: ' + JSON.stringify(await lastPgn()) + ((await lastPgn()) || '').split('\n').pop());
  await setup('w'); await queue('g8f6', 'f6g8', 'g8f6', 'f6g8'); await start();
  for (const [a, c] of [['g1', 'f3'], ['f3', 'g1'], ['g1', 'f3'], ['f3', 'g1']]) await mv(a, c);
  ok((await end()) && (await say()) === 'draw by repetition.', 'threefold repetition: ' + await say());

  // ---- 8. a model that will not load: a calm message, back to choosing another rating, no crash
  await setup('w'); await p.evaluate(() => { window.__playOpts.failLoad = [1500]; }); await p.select('#vs-rate', '1500'); await start();
  const msg = await p.$eval('#vs-msg', e => e.textContent);
  ok(/maia 1500 is not available/.test(msg) && /pick another rating/.test(msg) && !(await p.$eval('#vs-setup', e => e.hidden)) && (await p.$eval('#vs-game', e => e.hidden)), 'load failure: ' + msg);
  ok(!(await p.$eval('#vs-start', e => e.disabled)), 'the start button works again');
  await p.select('#vs-rate', '1700'); await queue('e7e5'); await start(); ok(!(await p.$eval('#vs-game', e => e.hidden)), 'another rating starts the game');
  ok((await p.$eval('#vs-on', e => e.textContent)) === 'maia 1700', 'the opponent is shown as maia 1700');
  // Maia fails in the middle of a game: the clocks pause, another rating carries on
  await p.evaluate(() => { window.__playOpts.failMove = 1; }); await mv('e2', 'e4'); await sl(300);
  ok(!(await p.$eval('#vs-stuck', e => e.hidden)), 'a failing Maia shows the pick-another-rating panel');
  const s1 = await secs('#vs-ck-m'); await sl(1300); ok((await secs('#vs-ck-m')) === s1, 'clocks are paused while Maia is stuck');
  await p.select('#vs-rate2', '1600'); await queue('e7e5'); await p.click('#vs-go2'); await sl(400);
  ok((await p.$eval('#vs-stuck', e => e.hidden)) && (await p.$eval('#vs-on', e => e.textContent)) === 'maia 1600' && (await say()) === 'your move.', 'carrying on with maia 1600: ' + await say());
  await both('game in progress'); await p.screenshot({ path: 'tests/shots/play-game.png' });
  await p.evaluate(() => { location.hash = '#home'; }); await sl(300);
  ok(/in progress/.test(await p.$eval('#h-play-sub', e => e.textContent)), 'home says a game is in progress');

  // ---- 9. the real Maia 1900, no stub, with the server down: the page, the engine, the runtime and the model come from the cache
  await p.goto('about:blank'); await p.goto(base); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await sl(500);
  await p.evaluate(() => { sessionStorage.setItem('real', '1'); localStorage.removeItem('tp-play-setup'); });
  down = true; await p.setOfflineMode(true); await p.goto('about:blank'); await p.goto(base + '#play'); await sl(800);
  ok(!(await p.evaluate(() => !!window.__playOpts)), 'real Maia: the stub is off');
  await p.click('#vs-col button[data-v=w]'); await p.click('#vs-start');
  let up = false; for (let i = 0; i < 100 && !up; i++) { await sl(150); up = !(await p.$eval('#vs-game', e => e.hidden)); }
  ok(up, 'offline: Maia 1900 loads and the game starts (' + await p.$eval('#vs-msg', e => e.textContent) + ')');
  if (up) {
    await mv('e2', 'e4'); let t = ''; for (let i = 0; i < 100; i++) { await sl(150); t = await say(); if (i > 2 && t === 'your move.') break; }
    ok(t === 'your move.' && (await p.evaluate(() => { const lm = [...document.querySelectorAll('#vs-b .sq.last')].map(e => e.getAttribute('aria-label').slice(0, 2)); return lm.length === 2 && !lm.includes('e4') && !lm.includes('e2'); })), 'offline: the real Maia answered with a move (status "' + t + '" ' + await p.evaluate(() => window.__playErr) + ')');
  }
  down = false; await p.setOfflineMode(false);

  console.log(errs.join('\n') || 'no errors (play: setup, legal moves, history, clocks, time loss, mate, Black, resign/abort, endings, promotion, load failure, review, offline)');
  await b.close(); srv.close(); if (errs.length) process.exitCode = 1;
});
