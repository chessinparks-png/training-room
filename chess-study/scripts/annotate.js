// Annotate every game with Stockfish: eval per ply, the turning move, eval at endgame entry.
// Usage: node scripts/annotate.js [movetimeMs=50] [workers=4] [stockfishPath=stockfish]
// Output: analysis/evals.json. Resumable: progress is saved every SAVE_EVERY games (atomic write) and on
// Ctrl-C / kill; on re-run, games already in evals.json are skipped. Only games in progress are redone.
// Evals are centipawns from White's side after each ply; mates are stored as ±(10000 - plies).
const fs = require('fs'); const { spawn } = require('child_process'); const { Game } = require('../src/chess.js');
const MT = +process.argv[2] || 50, NW = +process.argv[3] || 4;
const SF = process.argv[4] || (fs.existsSync('/usr/games/stockfish') ? '/usr/games/stockfish' : 'stockfish');
const OUT = 'analysis/evals.json', SAVE_EVERY = 5;
const files = [['data/games-white.pgn', 'w'], ['data/games-black.pgn', 'b']];
const val = { P: 1, N: 3, B: 3, R: 5, Q: 9 };

// Same endgame test as scripts/omap.js: queenless with ≤2 pieces each, or ≤1 piece each; must last 3 plies.
const isEg = pcs => { const non = w => pcs.filter(p => (p === p.toUpperCase()) === w && !'KPkp'.includes(p)).length;
  return (!pcs.some(p => 'Qq'.includes(p)) && non(true) <= 2 && non(false) <= 2) || (non(true) <= 1 && non(false) <= 1); };
function egType(pcs) { const s = pcs.map(p => p.toUpperCase()).filter(p => !'KP'.includes(p)).sort().join('');
  if (!s) return 'Pawn endings'; if (/^R+$/.test(s)) return 'Rook endings'; if (/^[BN]+$/.test(s)) return 'Minor-piece endings';
  if (/Q/.test(s)) return 'Queen endings'; if (/R/.test(s)) return 'Rook + minor endings'; return 'Other endings'; }
function fam(url) { const parts = (url || '').split('/').pop().split('-'); const out = [];
  for (const p of parts) { if (/^\d/.test(p)) break; out.push(p); if (/^(Opening|Defense|Game|Gambit|Attack|System)$/.test(p)) break; }
  return out.join(' ') || 'Unknown'; }

// Load games
const seen = new Set(), games = [];
for (const [fn, me] of files) for (const g of fs.readFileSync(fn, 'utf8').split(/\n(?=\[Event )/)) {
  const h = {}; for (const m of g.matchAll(/\[(\w+) "([^"]*)"\]/g)) h[m[1]] = m[2];
  if (!h.Link || seen.has(h.Link)) continue; seen.add(h.Link);
  const body = g.replace(/\[[^\]]*\]/g, '').replace(/\{[^}]*\}/g, '').replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, '');
  const G = new Game(); const fens = [G.fen()], sans = []; let run = 0, eg = null;
  for (const t of body.split(/\s+/).filter(Boolean)) { if (!G.move(t)) break; sans.push(t); fens.push(G.fen());
    const pcs = G.b.filter(Boolean); run = isEg(pcs) ? run + 1 : 0;
    if (run === 3 && !eg) { let m = 0; for (const p of pcs) { const v = val[p.toUpperCase()] || 0; m += ((p === p.toUpperCase()) === (me === 'w') ? v : -v); }
      eg = { ply: sans.length - 2, type: egType(pcs), mat: m, pieces: pcs.length }; } }
  const sc = h.Result === '1/2-1/2' ? 'D' : ((h.Result === '1-0') === (me === 'w') ? 'W' : 'L');
  games.push({ link: h.Link, me, sc, result: h.Result, date: h.Date, opp: me === 'w' ? h.Black : h.White,
    oppElo: +(me === 'w' ? h.BlackElo : h.WhiteElo), myElo: +(me === 'w' ? h.WhiteElo : h.BlackElo), tc: h.TimeControl,
    eco: h.ECO, fam: fam(h.ECOUrl), term: h.Termination, onTime: /on time/.test(h.Termination || ''), sans, fens, eg });
}

// Engine pool
function engine() { const p = spawn(SF); let buf = '', waiter = null;
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); waiter && waiter(l); } });
  const send = s => p.stdin.write(s + '\n');
  const until = (pred) => new Promise(r => { waiter = l => { if (pred(l)) { waiter = null; r(l); } }; });
  return { p, send, until,
    async init() { send('uci'); await until(l => l === 'uciok'); send('setoption name Threads value 1'); send('setoption name Hash value 32'); send('isready'); await until(l => l === 'readyok'); },
    async newGame() { send('ucinewgame'); send('isready'); await until(l => l === 'readyok'); },
    async evalFen(fen) { let last = null; send('position fen ' + fen); send('go movetime ' + MT);
      await until(l => { if (l.startsWith('info') && / score /.test(l) && !/ (lower|upper)bound/.test(l)) last = l; return l.startsWith('bestmove'); });
      const stm = fen.split(' ')[1] === 'w' ? 1 : -1; const m = last && last.match(/score (cp|mate) (-?\d+)/);
      const d = last && last.match(/ depth (\d+)/);
      if (!m) return { cp: null, d: 0 }; let v = +m[2];
      if (m[1] === 'mate') v = v > 0 ? 10000 - v : v < 0 ? -10000 - v : -10000; // mate 0: side to move is mated
      return { cp: v * stm, d: d ? +d[1] : 0 }; } };
}

// Win% for the side whose view cp is given (Lichess model)
const wp = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);

function summarize(g, ev) {
  const sgn = g.me === 'w' ? 1 : -1; const mine = ev.map(e => e == null ? null : e * sgn); // my POV
  const moves = [];
  for (let i = 1; i < ev.length; i++) { if (mine[i] == null || mine[i - 1] == null) continue;
    const mover = (i % 2 === 1) ? 'w' : 'b'; const byMe = mover === g.me;
    const before = wp(mine[i - 1]), after = wp(mine[i]); const loss = byMe ? before - after : after - before; // win% lost by mover
    moves.push({ ply: i, byMe, san: g.sans[i - 1], loss: +loss.toFixed(1), before: mine[i - 1], after: mine[i] }); }
  const worst = a => a.reduce((b, m) => (!b || m.loss > b.loss ? m : b), null);
  const myWorst = worst(moves.filter(m => m.byMe)), oppWorst = worst(moves.filter(m => !m.byMe));
  // Turning move: biggest error by the side that ended up not winning (in a draw: biggest error overall).
  let turn = g.sc === 'L' ? myWorst : g.sc === 'W' ? oppWorst : worst(moves);
  // Last time the eval crossed a decisive threshold toward the eventual result (my POV, ±1.5 pawns).
  let cross = null; if (g.sc !== 'D') { const good = g.sc === 'W' ? v => v >= 150 : v => v <= -150;
    for (let i = mine.length - 1; i > 0; i--) if (mine[i] != null && good(mine[i]) && mine[i - 1] != null && !good(mine[i - 1])) { cross = i; break; } }
  const fmt = m => m && { ply: m.ply, move: `${Math.ceil(m.ply / 2)}${m.ply % 2 ? '.' : '...'}${m.san}`, byMe: m.byMe, winPctLost: m.loss, evalBefore: m.before, evalAfter: m.after };
  const peak = Math.max(...mine.filter(v => v != null)), low = Math.min(...mine.filter(v => v != null));
  const blunders = { me: moves.filter(m => m.byMe && m.loss >= 20).length, opp: moves.filter(m => !m.byMe && m.loss >= 20).length };
  const egEval = g.eg ? mine[g.eg.ply] : null;
  return { turn: fmt(turn), myWorst: fmt(myWorst), oppWorst: fmt(oppWorst), decisiveCrossPly: cross, myPeak: peak, myLow: low,
    finalEval: mine[mine.length - 1], blunders, eg: g.eg && { ...g.eg, evalMine: egEval, tablebaseCandidate: g.eg.pieces <= 7 } };
}

(async () => {
  let cache = { meta: {}, games: [] };
  for (const f of [OUT, OUT + '.bak']) { if (!fs.existsSync(f)) continue;
    try { cache = JSON.parse(fs.readFileSync(f, 'utf8')); console.log(`resuming from ${f}: ${cache.games.length} games already done`); break; }
    catch (e) { console.log(`${f} unreadable (${e.message}), trying backup`); } }
  if (cache.meta && cache.meta.movetimeMs && cache.meta.movetimeMs !== MT) console.log(`note: cache was made at ${cache.meta.movetimeMs} ms, now ${MT} ms`);
  const done = new Set(cache.games.map(g => g.link)); const todo = games.filter(g => !done.has(g.link));
  console.log(`${games.length} games, ${todo.length} to analyse, ${todo.reduce((s, g) => s + g.fens.length, 0)} positions, ${MT} ms each, ${NW} engines`);
  const pool = await Promise.all(Array.from({ length: NW }, async () => { const e = engine(); await e.init(); return e; }));
  let idx = 0, n = 0; const t0 = Date.now();
  const save = () => { cache.meta = { engine: 'Stockfish 16 (native, 1 thread, 32 MB hash)', movetimeMs: MT, generated: new Date().toISOString(),
    evalUnits: 'centipawns, White POV in evals[]; mate = ±(10000 - plies to mate); *Mine fields are from my side',
    turningMove: 'largest win% drop (Lichess win% model) by the side that did not win; in draws the largest drop by either side',
    endgame: 'same test as scripts/omap.js (queenless and ≤2 pieces each, or ≤1 piece each, lasting 3 plies); ply = first ply of that run',
    tablebase: 'not used: tablebase.lichess.ovh was blocked by the network policy. eg.tablebaseCandidate marks ≤7-piece entries to recheck.' };
    const tmp = OUT + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(cache));
    if (fs.existsSync(OUT)) fs.copyFileSync(OUT, OUT + '.bak'); fs.renameSync(tmp, OUT); };
  let stopping = false;
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { if (stopping) return; stopping = true;
    save(); console.log(`\n${sig}: saved ${cache.games.length} games; re-run to continue`); pool.forEach(e => e.p.kill()); process.exit(130); });
  await Promise.all(pool.map(async e => { while (idx < todo.length && !stopping) { const g = todo[idx++]; await e.newGame();
    const ev = [], dep = []; for (const f of g.fens) { const r = await e.evalFen(f); ev.push(r.cp); dep.push(r.d); }
    const { fens, ...rest } = g; cache.games.push({ ...rest, evals: ev, minDepth: Math.min(...dep), ...summarize(g, ev) });
    if (++n % SAVE_EVERY === 0) { save(); if (n % 25 === 0) console.log(`${n}/${todo.length}  ${((Date.now() - t0) / 1000 / 60).toFixed(1)} min`); } }
    e.send('quit'); }));
  save(); console.log('done', n);
})();
