// Reads the material claim at the start of a picture line ("A knight for a pawn: ...") and checks it against the board.
// Only the part before the colon is read. It is split at commas, " with " and " but "; each piece must be one of the
// forms below, or say nothing about material. A piece that mentions material in any other way is an error, so new
// wording has to be taught here before it can pass.
//   "<n> pawn(s) up|down|more|less"           my pawns minus theirs
//   "the exchange up|down"                     a rook for a minor piece
//   "<my extra> against|for <their extra>"     e.g. "two rooks against rook and bishop", "a knight for a pawn"
//   "<piece> ending"                           only that piece (one each) and pawns
//   "same-coloured bishops" / "opposite bishops"  one bishop each, on the same / different square colours
//   "you have the two bishops"                 two bishops for me, fewer for them
//   "... and <piece> each" / "... and rooks"   one of each for both sides (no difference)
// Anything not claimed must be equal: "A pawn down" also means the pieces are level (a knight against a bishop counts as level).
const { Game } = require('../src/chess.js');
const N = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 }, P = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q' };
const MAT = /\b(pawns?|knights?|bishops?|rooks?|queens?|exchange)\b/;
function count(fen) { const g = new Game(fen), o = { w: {}, b: {} }, sq = { w: [], b: [] };
  g.b.forEach((p, i) => { if (!p) return; const c = p === p.toUpperCase() ? 'w' : 'b', t = p.toUpperCase(); o[c][t] = (o[c][t] || 0) + 1; if (t === 'B') sq[c].push(((i & 7) + (i >> 3)) % 2); });
  return { o, sq, turn: g.turn }; }
// "two rooks", "rook and bishop", "knight and three pawns" -> {R:2} etc; null if a word is not material
function side(s) { const o = {}; for (const part of s.split(/ and /)) { const m = part.trim().match(/^(?:(a|an|one|two|three|four) )?(?:queenside |kingside )?(pawn|knight|bishop|rook|queen)s?$/);
  if (!m) return null; o[P[m[2]]] = (o[P[m[2]]] || 0) + (m[1] ? N[m[1]] : 1); } return o; }
function check(picture, fen, me) {
  const head = picture.split(':')[0].toLowerCase().trim(), { o, sq } = count(fen), them = me === 'w' ? 'b' : 'w';
  const want = {}, add = (t, n) => { want[t] = (want[t] || 0) + n; }, errs = []; let claimed = false;
  for (let seg of head.split(/,| with | but /)) { seg = seg.trim().replace(/^(and|but) /, ''); if (!seg) continue; let m;
    if ((m = seg.match(/^(a|one|two|three|four) pawns? (up|down|more|less)(?: against .*)?$/))) { add('P', (/up|more/.test(m[2]) ? 1 : -1) * N[m[1]]); claimed = true; }
    else if ((m = seg.match(/^the exchange (up|down)$/))) { const s = m[1] === 'up' ? 1 : -1; add('R', s); add('minor', -s); claimed = true; }
    else if ((m = seg.match(/^(.+?) (?:against|for) (.+)$/)) && side(m[1]) && side(m[2])) { const a = side(m[1]), b = side(m[2]);
      for (const [t, n] of Object.entries(a)) add(t, n); for (const [t, n] of Object.entries(b)) add(t, -n); claimed = true; }
    else if ((m = seg.match(/^(pawn|knight|bishop|rook|queen) ending$/))) { const t = P[m[1]];
      for (const c of [me, them]) for (const [k, n] of Object.entries(o[c])) if (k !== 'K' && k !== 'P' && (k !== t || n !== 1)) errs.push(`"${seg}" but ${c} has ${n} ${k}`);
      if (t !== 'P' && (o[me][t] !== 1 || o[them][t] !== 1)) errs.push(`"${seg}" needs one ${t} each`); }
    else if ((m = seg.match(/^(same-coloured|opposite) bishops(?: and rooks)?$/))) {
      if (sq[me].length !== 1 || sq[them].length !== 1) errs.push(`"${seg}" needs one bishop each`);
      else if ((sq[me][0] === sq[them][0]) !== (m[1] === 'same-coloured')) errs.push(`"${seg}" but the bishops say otherwise`);
      if (/rooks/.test(seg) && (o[me].R !== 1 || o[them].R !== 1)) errs.push(`"${seg}" needs one rook each`); }
    else if (/^you have the two bishops$/.test(seg)) { if (o[me].B !== 2 || (o[them].B || 0) >= 2) errs.push(`"${seg}" but bishops are ${o[me].B || 0} against ${o[them].B || 0}`); }
    else if ((m = seg.match(/^(.+?) each$/)) && side(m[1])) { for (const t of Object.keys(side(m[1]))) if (!o[me][t] || o[me][t] !== o[them][t]) errs.push(`"${seg}" but ${t} is not one each`); }
    else if (/\bon (your|their|the)\b|\bkeep|\bget|\btake/.test(seg)) { /* where something stands or what to do: no material claim */ }
    else if (MAT.test(seg)) errs.push(`cannot read "${seg}"`); }
  // compare: claimed differences, everything else level. Knights and bishops are compared one by one only when the line
  // names one of them; otherwise as minor pieces together (knight against bishop is level material)
  const d = t => (o[me][t] || 0) - (o[them][t] || 0), minorSplit = !('N' in want || 'B' in want); if (minorSplit) want.minor = want.minor || 0;
  for (const t of ['Q', 'R', 'P']) if (claimed && d(t) !== (want[t] || 0)) errs.push(`${t}: board ${d(t) > 0 ? '+' : ''}${d(t)}, line says ${(want[t] || 0) > 0 ? '+' : ''}${want[t] || 0}`);
  if (claimed && minorSplit) { const dm = d('N') + d('B'); if (dm !== want.minor) errs.push(`minor pieces: board ${dm}, line says ${want.minor}`); }
  else if (claimed) for (const t of ['N', 'B']) if (d(t) !== (want[t] || 0)) errs.push(`${t}: board ${d(t) > 0 ? '+' : ''}${d(t)}, line says ${(want[t] || 0) > 0 ? '+' : ''}${want[t] || 0}`);
  return { claimed, errs }; }
module.exports = { check };
