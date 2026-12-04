// "Finish it" drills, step 2: write src/finish-data.js from the kept positions and the hand-written text.
// Usage: node scripts/finishbuild.js   (reads analysis/finish_candidates.json + scripts/finish-text.js; no engine run)
// Text, idea tags, and the hand review (tactic / drop) live in scripts/finish-text.js, keyed by game id + ply.
// A kept position with no hand-written text stops the build and prints a suggested tag (tag() below) to start from.
// Accepted moves = the checked equally-good set from finishit.js.
const fs = require('fs'); const { Game } = require('../src/chess.js');
const lineFor = require('./drillline.js');
const d = JSON.parse(fs.readFileSync('analysis/finish_candidates.json', 'utf8'));
const clean = s => s.replace(/[+#]/g, '');
const F = 'abcdefgh', sqName = i => F[i & 7] + (8 - (i >> 3)), fileOf = i => i & 7, rankOf = i => 8 - (i >> 3);
const isW = p => p === p.toUpperCase(), VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
const PIECE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };

function passers(b, white) { const out = [];
  for (let i = 0; i < 64; i++) { const p = b[i]; if (!p || p.toUpperCase() !== 'P' || isW(p) !== white) continue;
    const f = fileOf(i), r = rankOf(i); let free = true;
    for (let j = 0; j < 64; j++) { const q = b[j]; if (!q || q.toUpperCase() !== 'P' || isW(q) === white) continue;
      if (Math.abs(fileOf(j) - f) <= 1 && (white ? rankOf(j) > r : rankOf(j) < r)) free = false; }
    if (free) out.push(i); } return out; }
const dist = (a, b) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
function moveInfo(fen, san) { const g = new Game(fen); const m = g.moves().find(x => clean(x.san) === clean(san)); return m && { ...m, piece: g.b[m.from].toUpperCase(), captured: g.b[m.to] && g.b[m.to].toUpperCase() }; }
// play SANs; report the first like-for-like trade (capture then recapture of the same kind) within n plies
function tradeIn(fen, sans, n) { const g = new Game(fen); let prev = null;
  for (let k = 0; k < Math.min(n, sans.length); k++) { const m = g.moves().find(x => clean(x.san) === clean(sans[k])); if (!m) break;
    const cap = g.b[m.to] && g.b[m.to].toUpperCase(); g.move(m);
    if (prev && cap && prev === cap && cap !== 'P') { const left = g.b.filter(p => p && !'KPkp'.includes(p)).length; return { piece: cap, pawnEnding: left === 0, ply: k }; }
    prev = cap; } return null; }

const level = c => { const v = c.check === 'tablebase' ? null : c.bestCp; return v; };
const sfWord = cp => cp >= 300 ? 'winning' : cp >= 120 ? 'clearly better' : cp >= 40 ? 'a little better' : cp > -40 ? 'about level' : cp > -120 ? 'a little worse' : cp > -300 ? 'clearly worse' : 'losing';
const tbWord = r => ({ W: 'a win', D: 'a draw', L: 'a loss' })[r];
function verdict(c) { // plain words, no numbers
  if (c.check === 'tablebase') return `The tablebase: ${c.best} keeps ${tbWord(c.tbBest)}. Your ${c.played} made it ${tbWord(c.tbPlayed)}.`;
  return `Stockfish (1 second): after ${c.best} you stay ${sfWord(c.bestCp)}. After your ${c.played} it's ${sfWord(c.playedCp)}.`; }
function lineText(fen, sans, n) { const g = new Game(fen); let no = +fen.split(' ')[5], w = fen.split(' ')[1] === 'w', out = [];
  for (const s of sans.slice(0, n)) { out.push((w ? no + '.' : (out.length ? '' : no + '...')) + s); if (!w) no++; w = !w; if (!g.move(s)) break; } return out.join(' '); }

const IDEAS = {
  stalemate: { name: 'Leave them a move', mantra: 'Check for stalemate first.' },
  trade: { name: "Don't trade into a lost pawn ending", mantra: 'Count the pawn ending before you swap.' },
  keep: { name: 'Keep the right pieces', mantra: 'Swap only what helps you.' },
  behind: { name: 'Rook behind the passer', mantra: 'Behind the pawn, never in front.' },
  cutoff: { name: 'Cut the king off', mantra: 'One file between them is a whole wall.' },
  rookfirst: { name: 'Rook first, king later', mantra: 'Rook first. King later.' },
  rook: { name: 'Most active rook', mantra: 'An active rook is worth a pawn.' },
  runner: { name: 'Push the passer', mantra: 'Passed pawns must be pushed.' },
  king: { name: 'King to the pawns', mantra: 'In the ending the king is a piece.' },
  push: { name: 'Activate before pushing', mantra: 'Pieces first. Pawns later.' },
  checks: { name: 'Keep checking', mantra: 'No shelter, no rest.' },
  break: { name: 'The pawn break', mantra: 'Make the second weakness.' },
  minor: { name: 'Best square for the minor piece', mantra: 'One good square beats three moves.' },
  shortside: { name: 'King to the short side', mantra: 'King short. Rook long.' } };

function tag(c) { const g = new Game(c.fen), b = g.b, me = c.me === 'w';
  const B = moveInfo(c.fen, c.best), P = moveInfo(c.fen, c.played); const facts = {};
  const myPass = passers(b, me), opPass = passers(b, !me), allPass = [...myPass, ...opPass];
  const myK = b.indexOf(me ? 'K' : 'k'), opK = b.indexOf(me ? 'k' : 'K');
  if (c.stalemate) return { idea: 'stalemate', facts };
  // trades
  const pt = tradeIn(c.fen, [c.played, ...c.replyLine], 4), bt = tradeIn(c.fen, c.bestLine, 4);
  if (pt && !bt) { facts.trade = pt; return { idea: pt.pawnEnding ? 'trade' : 'keep', facts }; }
  // rook behind a passed pawn
  if (B.piece === 'R') { for (const p of allPass) { const white = isW(b[p]);
      if (fileOf(B.to) === fileOf(p) && (white ? rankOf(B.to) < rankOf(p) : rankOf(B.to) > rankOf(p)) && fileOf(B.from) !== fileOf(p)) { facts.pawn = sqName(p); facts.mine = myPass.includes(p); return { idea: 'behind', facts }; } } }
  // repeated checks by a queen or rook when the played move was also a check
  if (/\+/.test(c.best) && /\+/.test(c.played) && B.piece === P.piece && 'QR'.includes(B.piece)) return { idea: 'checks', facts };
  // rook cuts the enemy king off from my passer (or from the pawns it wants)
  if (B.piece === 'R') { const targets = myPass.length ? myPass : [];
    for (const p of targets) { const kf = fileOf(opK), pf = fileOf(p), rf = fileOf(B.to), kr = rankOf(opK), pr = rankOf(p), rr = rankOf(B.to);
      const ff = fileOf(B.from), fr = rankOf(B.from); const was = (ff - kf) * (ff - pf) < 0 || (fr - kr) * (fr - pr) < 0;
      if (!was && ((rf - kf) * (rf - pf) < 0 || (rr - kr) * (rr - pr) < 0)) { facts.pawn = sqName(p); return { idea: 'cutoff', facts }; } } }
  // defending a rook ending: king to the short side of their passer
  if (B.piece === 'K' && opPass.length && c.egType === 'Rook endings') { const p = opPass[0], pf = fileOf(p); const short = pf >= 4 ? 1 : -1;
    if ((fileOf(B.to) - pf) * short > 0 && (fileOf(P.to) - pf) * short <= 0) { facts.pawn = sqName(p); return { idea: 'shortside', facts }; } }
  if (P.piece === 'P' && B.piece !== 'P') return { idea: 'push', facts };
  if (B.piece === 'R' && P.piece === 'K') return { idea: 'rookfirst', facts };
  if (B.piece === 'K') { facts.to = sqName(B.to);
    for (const [set, whose] of [[opPass, 'their'], [myPass, 'your']]) { if (!set.length) continue;
      const near = set.reduce((a, p) => dist(B.to, p) < dist(B.to, a) ? p : a, set[0]);
      if (dist(B.to, near) < dist(myK, near)) { facts.pawn = sqName(near); facts.whose = whose; break; } }
    if (!facts.pawn) { const theirs = []; for (let i = 0; i < 64; i++) if (b[i] === (me ? 'p' : 'P')) theirs.push(i);
      const near = theirs.filter(p => dist(B.to, p) < dist(myK, p)).sort((x, y) => dist(B.to, x) - dist(B.to, y))[0];
      if (near !== undefined) { facts.target = sqName(near); } }
    return { idea: 'king', facts }; }
  if (B.piece === 'P') { if (myPass.includes(B.from)) { facts.pawn = sqName(B.from); return { idea: 'runner', facts }; } return { idea: 'break', facts }; }
  if ('NB'.includes(B.piece)) return { idea: 'minor', facts };
  if (B.piece === 'Q' && /\+/.test(c.best)) return { idea: 'checks', facts };
  if (B.piece === 'R') return { idea: 'rook', facts };
  return { idea: 'king', facts }; }

function words(c, t) { const B = moveInfo(c.fen, c.best), P = moveInfo(c.fen, c.played), f = t.facts;
  const line = lineText(c.fen, c.bestLine, 6), pl = lineText(c.fen, [c.played, ...c.replyLine], 5), v = verdict(c);
  const W = {
    stalemate: [`${c.best}. Leave them a move.`, `Your ${c.played} left them with no legal move: stalemate. ${v} Line: ${line}.`],
    trade: [`${c.best}. Keep the pieces on.`, `After ${c.played} the ${f.trade ? PIECE[f.trade.piece] + 's' : 'pieces'} come off and it's a pawn ending: ${pl}. ${v} ${c.best} keeps the pieces: ${line}.`],
    keep: [`${c.best}. Don't swap that one.`, `After ${c.played} the ${f.trade ? PIECE[f.trade.piece] + 's' : 'pieces'} come off: ${pl}. ${v} ${c.best} keeps them on: ${line}.`],
    behind: [`${c.best}. Rook behind the ${f.mine ? 'passer' : 'pawn'}.`, `From behind, the rook gets stronger with every step the ${f.pawn} pawn takes${f.mine ? '' : ', and it never blocks your own king'}. ${v} Line: ${line}.`],
    cutoff: [`${c.best}. Cut the king off.`, `The rook stands between their king and your ${f.pawn} pawn, so the king can't come back. ${v} Line: ${line}.`],
    rookfirst: [`${c.best}. Rook first, king later.`, `The rook has a job to do right now. Your ${c.played} moved the king first: ${pl}. ${v} Line: ${line}.`],
    king: [f.pawn ? `${c.best}. King toward ${f.whose} ${f.pawn} pawn.` : f.target ? `${c.best}. King toward their ${f.target} pawn.` : `${c.best}. The king's square is ${f.to}.`,
      `${f.pawn ? (f.whose === 'their' ? 'Their passed pawn needs a blocker, and the king is the best one. ' : 'Your passed pawn needs its king. ') : f.target ? 'That side is where the ending is decided, and the king is a fighting piece. ' : ''}${v} Line: ${line}.`],
    rook: [`${c.best}. Most active rook.`, `Your ${c.played} put the rook somewhere quieter: ${pl}. ${v} Line: ${line}.`],
    runner: [`${c.best}. Push the passer.`, `The ${f.pawn} pawn is passed, and every step ties their pieces down further. ${v} Line: ${line}.`],
    push: [`${c.best}. Pieces first, then the pawn.`, `Your ${c.played} pushed before the pieces were ready: ${pl}. ${v} Line: ${line}.`],
    checks: [/\+/.test(c.played) ? `${c.best}. Keep checking from there.` : `${c.best}. Check first. The pawn can wait.`, `The checks only work from squares where the king can't hide or hit back. ${v} Line: ${line}.`],
    break: [`${c.best}. Make the break.`, `The pawn move changes the structure before they can organise. ${v} Line: ${line}.`],
    minor: [`${c.best}. ${PIECE[B.piece][0].toUpperCase() + PIECE[B.piece].slice(1)} to its best square.`, `${v} Line: ${line}.`],
    shortside: [`${c.best}. King to the short side.`, `Keep the king on the short side of the ${f.pawn} pawn and leave the long side for your rook's checks. ${v} Line: ${line}.`] };
  const [say, why] = W[t.idea];
  const hint = { stalemate: 'Before you move, ask: what can they play after this?', trade: 'Count the pawn ending first. Who wins it?', keep: 'Which swap helps them?',
    behind: 'Where does the rook grow as the pawn moves?', cutoff: 'Which line keeps their king away?', rookfirst: 'Which piece has a job right now?',
    king: 'Where does your king want to be in five moves?', push: 'Is every piece ready before the pawn goes?', checks: 'Which check leaves the king no shelter?',
    break: 'Which pawn move changes the structure?', rook: 'Where does the rook do the most?', runner: 'Which pawn is free to run?', minor: 'Find the one square this piece wants.', shortside: 'Which side of the pawn has fewer files?' }[t.idea];
  return { say, why, hint, wrong: `Your game: ${pl}. ${v}` }; }

const { TEXT, IDEAS: HAND_IDEAS } = require('./finish-text.js');
const kept = d.positions.filter(c => c.kept); const drills = [], moved = [], dropped = [], missing = [];
for (const c of kept) { const k = c.key.replace('https://www.chess.com/game/live/', ''); const t = TEXT[k];
  if (!t) { missing.push(`${k}  ${c.moveNo}${c.played} → ${c.best}  suggested idea: ${tag(c).idea}`); continue; }
  if (t.tactic) { moved.push({ key: c.key, why: t.tactic, motif: t.motif }); continue; }
  if (t.drop) { dropped.push({ key: c.key, why: t.drop }); continue; }
  if (!HAND_IDEAS[t.idea]) throw new Error('unknown idea ' + t.idea + ' for ' + k);
  // the main move is the one the hand-written line opens with; it must be in the checked accepted set
  const said = t.say.split('.')[0]; const main = c.accept.find(x => clean(x) === clean(said));
  if (!main) throw new Error(`${k}: "${said}" is not among the checked moves (${c.accept.join(', ')})`);
  const eq = c.accept.filter(s => clean(s) !== clean(main));
  drills.push({ id: '', key: k, idea: t.idea, fen: c.fen, side: c.me, m: main, eq, line: lineFor(c, main), played: c.played, say: t.say, why: t.why, wrong: t.wrong, hint: t.hint,
    link: c.link, moveNo: c.moveNo, check: c.check, source: c.sources.join(', '), onTime: c.onTime }); }
if (missing.length) { console.log('No hand-written text yet for:\n' + missing.join('\n')); process.exit(1); }
const order = Object.keys(HAND_IDEAS); drills.sort((a, b) => order.indexOf(a.idea) - order.indexOf(b.idea));
drills.forEach((x, i) => x.id = 'f' + i);
const used = Object.fromEntries(order.filter(k => drills.some(x => x.idea === k)).map(k => [k, HAND_IDEAS[k]]));
const s = { ...d.meta.summary, movedToTactics: moved.length, droppedByHand: dropped.length, drills: drills.length };
const head = `// Generated by scripts/finishbuild.js from analysis/finish_candidates.json and scripts/finish-text.js. Do not edit by hand.\n// ${s.candidates} candidate positions: ${s.filteredAsTactical} filtered as tactical, ${s.filteredOther} not real errors at the deeper check, ${s.kept} kept;\n// of those, ${moved.length} moved to Endgame tactics and ${dropped.length} dropped by hand review: ${drills.length} drills.\n`;
fs.writeFileSync('src/finish-data.js', head + 'const FINISH_IDEAS = ' + JSON.stringify(used, null, 1) + ';\nconst FINISH = ' + JSON.stringify(drills, null, 1) + ';\nconst FINISH_STATS = ' + JSON.stringify(s) + ';\nif (typeof module !== "undefined") module.exports = { FINISH, FINISH_IDEAS, FINISH_STATS };\n');
fs.writeFileSync('analysis/finish_review.json', JSON.stringify({ movedToTactics: moved, dropped }, null, 1));
const cnt = {}; drills.forEach(x => cnt[x.idea] = (cnt[x.idea] || 0) + 1); console.log(drills.length, 'drills', cnt, 'moved', moved.length, 'dropped', dropped.length);
