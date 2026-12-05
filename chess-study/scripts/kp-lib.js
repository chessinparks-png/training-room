// Shared helpers for the king-and-pawn module: a cached tablebase, FEN building, and the pattern tests.
// The tablebase cache (analysis/kp_tb_cache.json) keeps every answer, so re-runs and validate.js need no network for
// positions already asked. Results are from the side to move's view: W, D or L; moves carry the mover's result too.
const fs = require('fs'), path = require('path'); const { Game, name } = require('../src/chess.js'); const S = require('./sf.js');
const CACHE = process.env.KP_TB_CACHE ? path.resolve(process.env.KP_TB_CACHE) : path.join(__dirname, '..', 'analysis', 'kp_tb_cache.json');
let cache = null; const load = () => cache || (cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {});
// never write before the cache was read (an empty write once wiped it), and write through a temp file so a kill can't leave it half-written
const save = () => { if (!cache) return; fs.writeFileSync(CACHE + '.tmp', JSON.stringify(cache)); fs.renameSync(CACHE + '.tmp', CACHE); };
const key = fen => fen.split(' ').slice(0, 4).join(' ');
const posRes = cat => ({ win: 'W', 'maybe-win': 'W', 'cursed-win': 'D', draw: 'D', 'blessed-loss': 'D', 'maybe-loss': 'L', loss: 'L' })[cat] || null;
// → {res, moves: [{san, uci, res, dtz}]} or null (more than 7 pieces, or no answer). offline: never ask the network.
function tb(fen, offline) { load(); const k = key(fen); if (k in cache) return cache[k];
  if (offline || S.pieces(fen) > 7) return null; const t = S.tablebase(fen); if (!t) return null;
  const v = { res: posRes(t.category), moves: t.moves.map(m => ({ san: m.san, uci: m.uci, res: S.moverResult(m.category), dtz: m.dtz })) };
  cache[k] = v; if (Object.keys(cache).length % 20 === 0) save(); return v; }
const rank = r => 'WDL'.indexOf(r);
// the moves that keep the best result (the accepted set)
const best = t => t.moves.filter(m => m.res === t.moves[0].res && rank(m.res) === Math.min(...t.moves.map(x => rank(x.res))));
const sq = s => (8 - +s[1]) * 8 + (s.charCodeAt(0) - 97), file = i => i & 7, rnk = i => 8 - (i >> 3);
function fenOf(wk, bk, wp, bp, turn) { const b = Array(64).fill(null); b[wk] = 'K'; b[bk] = 'k'; for (const s of wp) b[sq(s)] = 'P'; for (const s of bp) b[sq(s)] = 'p';
  let o = ''; for (let r = 0; r < 8; r++) { let e = 0; for (let f = 0; f < 8; f++) { const p = b[r * 8 + f]; if (!p) e++; else { if (e) o += e; e = 0; o += p; } } if (e) o += e; if (r < 7) o += '/'; }
  return `${o} ${turn} - - 0 1`; }
// legal: kings apart, not on pawns, side not to move not in check
function legal(fen) { const g = new Game(fen); const wk = g.kingSq(true), bk = g.kingSq(false);
  if (Math.max(Math.abs(file(wk) - file(bk)), Math.abs(rnk(wk) - rnk(bk))) < 2) return false;
  const h = new Game(fen.replace(/ [wb] /, g.turn === 'w' ? ' b ' : ' w ')); return !h.inCheck(); }
const dist = (a, b) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rnk(a) - rnk(b)));
// direct opposition: same file or rank, one square between
const opposition = (a, b) => (file(a) === file(b) && Math.abs(rnk(a) - rnk(b)) === 2) || (rnk(a) === rnk(b) && Math.abs(file(a) - file(b)) === 2);
// key squares of a pawn (for its owner): rank 2-4: two ranks ahead; rank 5-6: one and two ranks ahead; files beside it too.
function keySquares(p, white) { const f = file(p), r = white ? rnk(p) : 9 - rnk(p), out = [];
  const ahead = r <= 4 ? [2] : r <= 6 ? [1, 2] : [];
  for (const d of ahead) for (const df of [-1, 0, 1]) { const ff = f + df, rr = white ? rnk(p) + d : rnk(p) - d; if (ff >= 0 && ff < 8 && rr >= 1 && rr <= 8) out.push((8 - rr) * 8 + ff); }
  return out; }
// the square of a pawn (for the defending king): can the king reach the queening square in time?
function inSquare(k, p, pawnWhite, kingToMove) { const qf = file(p), qr = pawnWhite ? 8 : 1; let steps = Math.abs(rnk(p) - qr);
  if ((pawnWhite ? rnk(p) : 9 - rnk(p)) === 2) steps--; const kd = Math.max(Math.abs(file(k) - qf), Math.abs(rnk(k) - qr)); return kd - (kingToMove ? 1 : 0) <= steps; }
module.exports = { tb, save, best, rank, sq, fenOf, legal, dist, opposition, keySquares, inSquare, file, rnk, name, posRes };
