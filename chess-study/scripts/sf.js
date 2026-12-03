// Small native-Stockfish helper: a pool of single-thread engines, MultiPV search with SAN lines.
// Scores are returned from the side to move's view, in centipawns; mate = ±(10000 - plies).
const fs = require('fs'); const { spawn, execFileSync } = require('child_process'); const { Game, name } = require('../src/chess.js');
const SF = fs.existsSync('/usr/games/stockfish') ? '/usr/games/stockfish' : 'stockfish';

function engine() { const p = spawn(SF); let buf = '', waiter = null;
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); waiter && waiter(l); } });
  const send = s => p.stdin.write(s + '\n'); const until = pred => new Promise(r => { waiter = l => { if (pred(l)) { waiter = null; r(l); } }; });
  const e = { p, send, until,
    async init() { send('uci'); await until(l => l === 'uciok'); send('setoption name Threads value 1'); send('setoption name Hash value 64'); send('isready'); await until(l => l === 'readyok'); },
    // → [{uci, cp, pv:[uci...]}] best first
    async search(fen, ms, multipv = 1, searchmoves) { send('ucinewgame'); send('setoption name MultiPV value ' + multipv); send('isready'); await until(l => l === 'readyok');
      send('position fen ' + fen); send('go movetime ' + ms + (searchmoves ? ' searchmoves ' + searchmoves.join(' ') : '')); const groups = [];
      // Stockfish prints its MultiPV lines in batches, each starting at multipv 1. The batch printed when the clock stops
      // can hold line 1 from a new depth and the rest from the previous one; a batch cut short can repeat a move.
      // Use the last complete batch whose lines all start with different moves.
      await until(l => { if (l.startsWith('info') && / pv /.test(l) && / score /.test(l) && !/bound/.test(l)) { const k = +(l.match(/ multipv (\d+)/) || [0, 1])[1];
        const m = l.match(/score (cp|mate) (-?\d+)/); let v = +m[2]; if (m[1] === 'mate') v = v > 0 ? 10000 - v : -10000 - v;
        if (k === 1 || !groups.length) groups.push({}); groups[groups.length - 1][k] = { cp: v, depth: +l.match(/ depth (\d+)/)[1], pv: l.split(' pv ')[1].trim().split(' ') }; }
        return l.startsWith('bestmove'); });
      if (!groups.length) return [];
      const n = Math.max(...groups.map(g => Object.keys(g).length));
      const ok = g => Object.keys(g).length === n && new Set(Object.values(g).map(v => v.pv[0])).size === n;
      const g = [...groups].reverse().find(ok) || groups[groups.length - 1]; const seen = new Set();
      return Object.keys(g).sort((a, b) => a - b).map(k => ({ uci: g[k].pv[0], ...g[k] })).filter(t => !seen.has(t.uci) && seen.add(t.uci)); },
    quit() { send('quit'); } };
  return e; }

async function pool(n) { return Promise.all(Array.from({ length: n }, async () => { const e = engine(); await e.init(); return e; })); }
async function runAll(engines, items, fn) { let i = 0; await Promise.all(engines.map(async e => { while (i < items.length) { const it = items[i++]; await fn(e, it); } })); }

function uciToSan(fen, uci) { const g = new Game(fen); const m = g.moves().find(x => name(x.from) + name(x.to) === uci.slice(0, 4) && (!x.promo || x.promo === (uci[4] || 'q').toUpperCase())); return m ? m.san : null; }
function sanToUci(fen, san) { const g = new Game(fen); const c = s => s.replace(/[+#]/g, ''); const m = g.moves().find(x => c(x.san) === c(san)); return m ? name(m.from) + name(m.to) + (m.promo ? m.promo.toLowerCase() : '') : null; }
// Play a line of uci moves; returns [{san, fen}] (stops at the first illegal move)
function playLine(fen, ucis) { const g = new Game(fen); const out = [];
  for (const u of ucis) { const m = g.moves().find(x => name(x.from) + name(x.to) === u.slice(0, 4) && (!x.promo || x.promo === (u[4] || 'q').toUpperCase())); if (!m) break; g.move(m); out.push({ san: m.san, fen: g.fen() }); }
  return out; }
const VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9 };
function material(fen, side) { let m = 0; for (const c of fen.split(' ')[0]) { const v = VAL[c.toUpperCase()]; if (!v) continue; m += (c === c.toUpperCase()) === (side === 'w') ? v : -v; } return m; }
const pieces = fen => fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
const wp = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);

// Lichess tablebase (≤7 pieces) via curl through the session proxy. Category is converted to the MOVER's result.
function tablebase(fen) { for (let a = 0; a < 6; a++) { try {
  const out = execFileSync('curl', ['-sS', '-m', '20', '-w', '\n%{http_code}', '--get', '--data-urlencode', 'fen=' + fen, 'https://tablebase.lichess.ovh/standard'], { encoding: 'utf8' });
  const i = out.lastIndexOf('\n'), code = +out.slice(i + 1); if (code === 200) return JSON.parse(out.slice(0, i)); if (code === 400) return null;
  execFileSync('sleep', [String(code === 429 ? 60 : 3 * (a + 1))]); } catch (e) { execFileSync('sleep', [String(3 * (a + 1))]); } } return null; }
// API move category is from the opponent's view after the move: 'loss' = good for the mover.
const moverResult = cat => ({ loss: 'W', 'maybe-loss': 'W', 'blessed-loss': 'D', draw: 'D', 'cursed-win': 'D', 'maybe-win': 'L', win: 'L' })[cat] || null;

module.exports = { engine, pool, runAll, uciToSan, sanToUci, playLine, material, pieces, wp, tablebase, moverResult };
