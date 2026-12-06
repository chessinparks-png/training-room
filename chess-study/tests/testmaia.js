// Maia spike (src/maia-engine.js): Maia 1900 runs in the installed app with onnxruntime-web (wasm), every move it returns
// is legal (50 positions: start, openings, middlegames, endgames, both colours, castling, en passant, promotions), the
// start position gets plausible first moves, per-move time at normal and 4x throttled CPU, only the chosen model is
// fetched, and the service worker precaches only the runtime and the 1900 model; another rating's model is cached the first time it is selected,
// and then loads and plays offline (a rating never selected online is not available offline).
// Serves dist/app like testpwa.js. Run from the project root after node scripts/build.js.
const http = require('http'), fs = require('fs'), path = require('path'), puppeteer = require('puppeteer');
const { Game, name, sq } = require('../src/chess.js');
const root = path.resolve('dist/app'), T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.txt': 'text/plain', '.md': 'text/plain' };
const sl = ms => new Promise(r => setTimeout(r, ms));
let down = false; // "offline": the server drops every connection (page.setOfflineMode alone does not stop the service worker's own fetches)
const srv = http.createServer((q, s) => { if (down) return q.socket.destroy(); let u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith('/two-pictures/')) { s.writeHead(404); return s.end(); }
  const f = path.join(root, u.slice(14) || 'index.html'); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });

const FIXED = [
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', // start
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
  'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3', // en passant exf6 legal
  'r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R w KQkq - 0 6', // O-O legal
  'r3kbnr/pppqpppp/2n5/3p1b2/3P1B2/2N5/PPPQPPPP/R3KBNR w KQkq - 6 5', // O-O-O legal
  'rnbqk2r/ppppbppp/5n2/4p3/4P3/5N2/PPPPBPPP/RNBQK2R b KQkq - 4 4', // ...O-O legal
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', // Kiwipete
  '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
  'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
  'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', // promotion by capture possible
  'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',
  '2kr3r/ppp2ppp/2n5/2b1p3/4P1b1/2NP4/PPP1BPPP/R1B2RK1 b - - 3 12',
  'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 1 8', // Queen's Pawn
  'r1bq1rk1/pppn1pbp/3p1np1/3Pp3/2P1P3/2N2N2/PP2BPPP/R1BQ1RK1 b - - 1 8', // King's Indian, locked centre
  '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', // Lucena
  '4k3/8/3K4/3P4/8/8/8/r6R b - - 0 1',
  '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1', // K+P v K
  '8/8/8/8/8/2k5/1q6/K7 b - - 0 1', // KQ v K, mate or stalemate traps
  '8/1P6/8/8/8/k7/8/7K w - - 0 1', // promotion
  '7k/8/8/8/8/K7/1p6/8 b - - 0 1', // Black promotes
  '8/5pk1/6p1/7p/7P/6P1/5PK1/3R1r2 w - - 0 40', // rook ending
  '8/5k2/4b3/3p4/3P4/4NK2/8/8 w - - 0 50', // knight v bishop
];

srv.listen(0, async () => {
  const base = `http://localhost:${srv.address().port}/two-pictures/`, errs = [], rep = [];
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage(); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  const fetched = []; p.on('request', q => { if (/\/models\/|\/ort\//.test(q.url())) fetched.push(q.url().replace(base, '')); });
  await p.goto(base); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await sl(300);
  if (!(await p.evaluate(() => !!navigator.serviceWorker.controller))) errs.push('service worker did not take over');
  const cached = await p.evaluate(async () => { const ks = await caches.keys(), c = await caches.open(ks.find(k => k.startsWith('two-pictures-'))); return (await c.keys()).map(r => new URL(r.url).pathname.replace(/^.*\/two-pictures\//, '')); });
  for (const f of ['maia-engine.js', 'ort/ort.wasm.min.js', 'ort/ort-wasm-simd-threaded.mjs', 'ort/ort-wasm-simd-threaded.wasm', 'models/maia-1900.onnx'])
    if (!cached.includes(f)) errs.push('not precached: ' + f);
  const extra = cached.filter(f => /^models\/maia-\d+\.onnx$/.test(f) && f !== 'models/maia-1900.onnx');
  if (extra.length) errs.push('other models precached: ' + extra.join(', '));

  // load 1900: only that model is fetched
  await p.addScriptTag({ url: base + 'maia-engine.js' });
  fetched.length = 0;
  const loadMs = await p.evaluate(async () => { const t = performance.now(); await MaiaEngine.load(1900); return performance.now() - t; });
  const models = fetched.filter(u => u.startsWith('models/'));
  if (models.length !== 1 || models[0] !== 'models/maia-1900.onnx') errs.push('models fetched: ' + models.join(', '));
  if (await p.evaluate(() => MaiaEngine.rating) !== 1900) errs.push('rating not 1900');
  rep.push(`load 1900: ${Math.round(loadMs)} ms`);
  try { await p.evaluate(() => MaiaEngine.load(2000)); errs.push('2000 accepted'); } catch (e) { /* only 1100-1900 */ }

  // 50 positions: the fixed ones, then middlegames from Maia playing itself
  const fens = FIXED.slice(), moveOk = (fen, u) => new Game(fen).moves().some(m => name(m.from) + name(m.to) + (m.promo ? m.promo.toLowerCase() : '') === u);
  for (let game = 0; fens.length < 50; game++) {
    const g = new Game(), hist = []; for (let ply = 0; ply < 40 && fens.length < 50; ply++) {
      const fen = g.fen(); if (ply >= 12 && ply % 2 === game % 2) fens.push(fen);
      const u = await p.evaluate((f, h) => MaiaEngine.move(f, { temperature: 1, history: h }), fen, hist.slice(-7)); if (!u) break; hist.push(fen);
      if (!moveOk(fen, u)) { errs.push('illegal in self-play ' + fen + ' ' + u); break; }
      g.move({ from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)), promo: u[4] && u[4].toUpperCase() });
    }
  }
  if (fens.length !== 50) errs.push('positions ' + fens.length);
  const res = await p.evaluate(async fs => { const o = []; for (const f of fs) { const u = await MaiaEngine.move(f, { temperature: 1 }); o.push({ u, ...MaiaEngine.last }); } return o; }, fens);
  let illegal = 0, topLegal = 0; const ms = [];
  res.forEach((r, i) => { if (!moveOk(fens[i], r.u)) { illegal++; errs.push('illegal ' + fens[i] + ' ' + r.u); } if (r.topLegal) topLegal++; ms.push(r.ms); });
  if (topLegal < 47) errs.push(`net's raw top move legal in only ${topLegal}/50 (encoding?)`);
  const st = a => { const s = a.slice().sort((x, y) => x - y); return `median ${s[s.length >> 1].toFixed(0)} ms, mean ${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(0)} ms, max ${s[s.length - 1].toFixed(0)} ms`; };
  rep.push(`50 positions: ${50 - illegal}/50 legal; net's own top move legal ${topLegal}/50; per move ${st(ms)}`);
  // spot checks: the en passant capture and the castles get real weight (a wrong encoding gives them ~0.00001), a lone promotion is a queen
  const pol = await p.evaluate(async fs => { const o = []; for (const f of fs) o.push(Object.fromEntries((await MaiaEngine.policy(f)).moves.map(m => [m.uci, m.p]))); return o; }, [FIXED[2], FIXED[3], FIXED[4], FIXED[5], FIXED[18], FIXED[19]]);
  [['e5f6', 'en passant'], ['e1g1', 'O-O'], ['e1c1', 'O-O-O'], ['e8g8', '...O-O']].forEach(([u, what], i) => { if (!(pol[i][u] >= 0.05)) errs.push(`${what} ${u} only ${pol[i][u]}`); });
  if (!(pol[4].b7b8q > 0.8 && pol[5].b2b1q > 0.8)) errs.push('promotion to a queen ' + pol[4].b7b8q + ' / ' + pol[5].b2b1q);
  rep.push(`spot checks (probability): exf6 e.p. ${pol[0].e5f6.toFixed(2)}, O-O ${pol[1].e1g1.toFixed(2)}, O-O-O ${pol[2].e1c1.toFixed(2)}, ...O-O ${pol[3].e8g8.toFixed(2)}, b8=Q ${pol[4].b7b8q.toFixed(2)}, ...b1=Q ${pol[5].b2b1q.toFixed(2)}`);
  // temperature 0 always plays the top move
  const t0 = await p.evaluate(async f => { const s = new Set(); for (let i = 0; i < 5; i++) s.add(await MaiaEngine.move(f, { temperature: 0 })); return [...s]; }, FIXED[10]);
  if (t0.length !== 1) errs.push('temperature 0 not deterministic: ' + t0);

  // the start position: 20 samples (seeded, so the test does not flake on Maia's thin tail), and the policy's own mass on odd moves
  const MAIN = ['e2e4', 'd2d4', 'c2c4', 'g1f3'], OK = [...MAIN, 'e2e3', 'd2d3', 'g2g3', 'b2b3', 'c2c3', 'b1c3', 'f2f4', 'b2b4'];
  const { opens, odds } = await p.evaluate(async (f, OK) => { let s = 20261206; const random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    const o = []; for (let i = 0; i < 20; i++) o.push(await MaiaEngine.move(f, { temperature: 1, random }));
    return { opens: o, odds: (await MaiaEngine.policy(f)).moves.filter(m => !OK.includes(m.uci)).reduce((a, m) => a + m.p, 0) }; }, FIXED[0], OK);
  if (odds > 0.05) errs.push('start position: odd first moves get ' + odds.toFixed(3));
  const cnt = {}; opens.forEach(u => cnt[u] = (cnt[u] || 0) + 1);
  const main = opens.filter(u => MAIN.includes(u)).length, odd = opens.filter(u => !OK.includes(u));
  if (main < 15 || odd.length > 1) errs.push('start position: ' + JSON.stringify(cnt));
  rep.push('start position x20: ' + Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([u, n]) => u + ' ' + n).join(', ') + `; policy mass outside the usual first moves ${(odds * 100).toFixed(1)}%`);

  // throttled CPU (4x, a mid phone)
  await p.emulateCPUThrottling(4);
  const slow = await p.evaluate(async fs => { const o = []; for (const f of fs) { await MaiaEngine.move(f); o.push(MaiaEngine.last.ms); } return o; }, fens.slice(0, 20));
  await p.emulateCPUThrottling(1);
  rep.push(`4x throttled CPU, 20 moves: per move ${st(slow)}`);

  // another rating is cached the first time it is selected: load 1100 once online, then go offline, reload, and it still works;
  // 1300 was never selected, so it is not there offline (the engine says so with an error, it does not hang)
  await p.evaluate(async f => { await MaiaEngine.load(1100); await MaiaEngine.move(f); }, fens[0]);
  await sl(500);
  down = true; await p.setOfflineMode(true); await p.reload(); await sl(300);
  await p.addScriptTag({ url: base + 'maia-engine.js' });
  const off = await p.evaluate(async fs => { await MaiaEngine.load(1100); const o = []; for (const f of fs) o.push(await MaiaEngine.move(f)); return { o, r: MaiaEngine.rating }; }, fens.slice(0, 10)).catch(e => ({ err: e.message }));
  if (off.err) errs.push('offline: ' + off.err);
  else { off.o.forEach((u, i) => { if (!moveOk(fens[i], u)) errs.push('offline illegal ' + fens[i] + ' ' + u); }); if (off.r !== 1100) errs.push('offline rating ' + off.r); rep.push('offline: Maia 1100 (selected once online) loaded from the cache, 10/10 moves legal'); }
  const never = await p.evaluate(async () => { try { await MaiaEngine.load(1300); return 'loaded'; } catch (e) { return 'error'; } });
  if (never !== 'error') errs.push('offline: 1300 was never selected online but ' + never);
  else rep.push('offline: Maia 1300 (never selected) fails with an error, as designed');
  if (await p.evaluate(() => MaiaEngine.rating) !== 1100) errs.push('a failed load changed the loaded rating');
  down = false; await p.setOfflineMode(false);

  console.log(rep.join('\n')); console.log(errs.join('\n') || 'no errors (Maia: legal moves, plausible openings, offline)');
  await b.close(); srv.close(); if (errs.length) process.exitCode = 1;
});
