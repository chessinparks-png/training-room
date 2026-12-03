// Rook + minor-piece endings: the imbalance labels, shared by rmcollect.js (and its game counts).
// A position is in the "rook + minor" phase when queens are off, each side has at most 2 pieces besides pawns,
// at least one rook and at least one minor piece are on the board.
// Imbalances (from my side; a position can have several):
//   badbishop  one side has a bishop, the other a knight, and the bishop's own pawns stand mostly on its color
//              (at least 3 pawns, at least 60% on the bishop's color): good knight vs bad bishop
//   bothwings  bishop vs knight with pawns on both wings (a-c and f-h files both hold pawns), bishop not bad
//   active     one rook is active (relative 6th-8th rank, or on an open file) and the other passive (its own back
//              two ranks, not on an open file)
//   pawnup     one side is exactly a pawn up with the same pieces on both sides (rook + minor each)
//   oppbishops bishops of opposite colors (one each), rooks on
const { Game } = require('../src/chess.js');
const VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
const isW = p => p === p.toUpperCase(), file = i => i & 7, rank = i => 8 - (i >> 3), color = i => (file(i) + rank(i)) % 2; // 0 = dark
function phase(b) { const pcs = b.filter(Boolean).map(p => p);
  if (pcs.some(p => 'Qq'.includes(p))) return false;
  const non = w => pcs.filter(p => isW(p) === w && !'KkPp'.includes(p)).length;
  return non(true) <= 2 && non(false) <= 2 && pcs.some(p => 'Rr'.includes(p)) && pcs.some(p => 'BNbn'.includes(p)); }
function side(b, white) { const o = { R: [], B: [], N: [], P: [] }; b.forEach((p, i) => { if (p && isW(p) === white && o[p.toUpperCase()]) o[p.toUpperCase()].push(i); }); return o; }
function openFile(b, f) { for (let r = 0; r < 8; r++) { const p = b[r * 8 + f]; if (p && 'Pp'.includes(p)) return false; } return true; }
function labels(fen, me) { const g = new Game(fen), b = g.b; if (!phase(b)) return null;
  const M = side(b, me === 'w'), T = side(b, me !== 'w'), out = {};
  const pawns = [...M.P, ...T.P], wing = f => pawns.some(i => f(file(i)));
  // bishop vs knight
  if (M.B.length + M.N.length === 1 && T.B.length + T.N.length === 1 && M.B.length !== T.B.length) {
    const bs = M.B.length ? M : T, bsq = bs.B[0], own = bs.P, on = own.filter(i => color(i) === color(bsq)).length;
    const bad = own.length >= 3 && on / own.length >= 0.6, mine = bs === M ? 'mine' : 'theirs';
    if (bad) out.badbishop = mine === 'mine' ? 'my bishop is bad' : 'their bishop is bad';
    else if (wing(f => f <= 2) && wing(f => f >= 5)) out.bothwings = mine === 'mine' ? 'I have the bishop' : 'they have the bishop'; }
  // opposite-colored bishops
  if (M.B.length === 1 && T.B.length === 1 && M.N.length === 0 && T.N.length === 0 && color(M.B[0]) !== color(T.B[0])) out.oppbishops = 'opposite bishops';
  // rook activity (one rook each)
  if (M.R.length === 1 && T.R.length === 1) { const rel = (i, white) => white ? rank(i) : 9 - rank(i);
    const act = (i, white) => rel(i, white) >= 6 || openFile(b, file(i)), pas = (i, white) => rel(i, white) <= 2 && !openFile(b, file(i));
    const mw = me === 'w', mA = act(M.R[0], mw), tA = act(T.R[0], !mw), mP = pas(M.R[0], mw), tP = pas(T.R[0], !mw);
    if (mA && tP) out.active = 'my rook is the active one'; else if (tA && mP) out.active = 'their rook is the active one'; }
  // a pawn up with all pieces on (same pieces, rook + minor each)
  const sig = s => 'R'.repeat(s.R.length) + 'B'.repeat(s.B.length) + 'N'.repeat(s.N.length);
  if (M.R.length && T.R.length && M.B.length + M.N.length && T.B.length + T.N.length && M.R.length === T.R.length && M.B.length + M.N.length === T.B.length + T.N.length) {
    const d = M.P.length - T.P.length; if (d === 1) out.pawnup = 'I am a pawn up'; if (d === -1) out.pawnup = 'they are a pawn up'; }
  return out; }
// The ending a line leads to, in words, from my side: the pieces left (besides kings and pawns) after the given moves,
// and the pawn balance. Used to show which ending a rook trade (or keeping the rooks) leads to.
function ending(fen, me, sans) { const g = new Game(fen), clean = s => s.replace(/[+#]/g, '');
  for (const s of sans) { const m = g.moves().find(x => clean(x.san) === clean(s)); if (!m) break; g.move(m); }
  const M = side(g.b, me === 'w'), T = side(g.b, me !== 'w'), Q = w => g.b.filter(p => p === (w === (me === 'w') ? 'Q' : 'q')).length;
  const nm = (s, q) => [...Array(q).fill('queen'), ...s.R.map(() => 'rook'), ...s.B.map(() => 'bishop'), ...s.N.map(() => 'knight')].join(' + ') || 'king';
  const a = nm(M, Q(true)), b = nm(T, Q(false)); let kind;
  if (a === 'bishop' && b === 'bishop') kind = color(M.B[0]) === color(T.B[0]) ? 'bishop ending' : 'opposite bishops, no rooks';
  else if (a === 'knight' && b === 'knight') kind = 'knight ending'; else if (a === 'king' && b === 'king') kind = 'pawn ending';
  else if (a === b && a.includes('rook')) kind = a + ' each'; else kind = a + ' against ' + b;
  const d = M.P.length - T.P.length;
  return kind + ', ' + (d === 0 ? 'pawns level' : d > 0 ? 'you ' + (d === 1 ? 'a pawn' : d + ' pawns') + ' up' : 'you ' + (d === -1 ? 'a pawn' : -d + ' pawns') + ' down'); }
module.exports = { phase, labels, side, VAL, ending };
