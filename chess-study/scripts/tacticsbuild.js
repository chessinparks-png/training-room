// Endgame tactics: the positions the Finish it filter set aside as tactical, as an optional drill set.
// Usage: node scripts/tacticsbuild.js   (reads analysis/finish_candidates.json + analysis/finish_review.json; no engine run)
// Pool: every candidate the technical filter marked tactical, plus the ones moved here by hand review in finish-text.js.
// Left out: positions where my move was not really worse at the deeper check, or the best move is lost anyway.
// Same checked data as Finish it: Stockfish 1 s top 3 (accept within 3 win%), or tablebase with ≤7 pieces.
// Texts are built from the stored lines and material counts only, so every claim is one the line shows.
const fs = require('fs'); const { Game } = require('../src/chess.js'); const S = require('./sf.js');
const lineFor = require('./drillline.js');
const d = JSON.parse(fs.readFileSync('analysis/finish_candidates.json', 'utf8')).positions;
const review = JSON.parse(fs.readFileSync('analysis/finish_review.json', 'utf8'));
const movedWhy = Object.fromEntries(review.movedToTactics.map(m => [m.key, m.why])), movedMotif = Object.fromEntries(review.movedToTactics.map(m => [m.key, m.motif]));
const clean = s => s.replace(/[+#]/g, '');

const MOTIFS = {
  shot: { name: 'Your shot', mantra: 'Checks, captures, threats. Yours first.' },
  mate: { name: 'Mate in the air', mantra: 'Kings get mated in endings too.' },
  threat: { name: 'Their threat', mantra: 'Before you move: what does their last move want?' },
  race: { name: 'Count the race', mantra: 'Count the moves, not the hopes.' } };

const sfWord = cp => cp >= 300 ? 'winning' : cp >= 120 ? 'clearly better' : cp >= 40 ? 'a little better' : cp > -40 ? 'about level' : cp > -120 ? 'a little worse' : cp > -300 ? 'clearly worse' : 'losing';
const tbWord = r => ({ W: 'win', D: 'draw', L: 'loss' })[r];
const lostAnyway = c => c.check === 'tablebase' ? c.tbBest === 'L' : c.bestCp <= -300;
const notWorse = c => c.filtered.some(r => /not really worse|keeps the tablebase|no tablebase/.test(r));
function lineText(fen, sans, n) { let no = +fen.split(' ')[5], w = fen.split(' ')[1] === 'w'; const out = [];
  for (const s of sans.slice(0, n)) { out.push((w ? no + '.' : (out.length ? '' : no + '...')) + s); if (!w) no++; w = !w; } return out.join(' '); }
// material change for me along a line: the best and worst point after each full move (my move + reply), and promotions
function matAlong(fen, sans, me, n) { const g = new Game(fen); const m0 = S.material(fen, me); let best = 0, worst = 0, myPromo = false, theirPromo = false;
  for (const [k, s] of sans.slice(0, n).entries()) { const mover = g.turn; if (!g.move(s)) break; if (/=Q/.test(s)) { if (mover === me) myPromo = true; else theirPromo = true; }
    const dlt = S.material(g.fen(), me) - m0; if (k % 2 === 1 || k === sans.length - 1) { best = Math.max(best, dlt); worst = Math.min(worst, dlt); } }
  return { gain: best, loss: -worst, myPromo, theirPromo }; }
const phrase = (x, promo) => promo && x >= 6 ? 'a new queen' : x >= 8 ? 'the queen' : x >= 5 ? 'a rook' : x >= 3 ? 'a piece' : x === 2 ? 'two pawns' : 'a pawn';
const mateIn = cp => Math.ceil((10000 - Math.abs(cp)) / 2);

function motif(c) { if (movedMotif[c.key]) return movedMotif[c.key];
  if (c.bestCp >= 9990 || c.playedCp <= -9990 || c.filtered.includes('my move allows mate') || c.filtered.includes('best line is a mate')) return 'mate';
  if (c.filtered.includes('best move wins material by force')) return 'shot';
  if (c.filtered.includes('my move loses material') || movedWhy[c.key]) return 'threat';
  if (c.bestLine.some(s => /=Q/.test(s)) || c.replyLine.some(s => /=Q/.test(s))) return 'race';
  return 'threat'; }

const verdict = c => c.check === 'tablebase' ? `Tablebase: ${c.best} is a ${tbWord(c.tbBest)}, your ${c.played} a ${tbWord(c.tbPlayed)}.`
  : `Stockfish: ${sfWord(c.bestCp)} after ${c.best}, ${sfWord(c.playedCp)} after your ${c.played}.`;

const pool = d.filter(c => (c.filtered.some(r => /material|mate/.test(r)) || movedWhy[c.key]) && !notWorse(c) && !lostAnyway(c));
const drills = pool.map(c => { const mo = motif(c), me = c.me;
  const main = c.check === 'tablebase' ? (c.accept.find(x => clean(x) === clean(c.best)) || c.tbMain) : c.best;
  const eq = c.accept.filter(x => clean(x) !== clean(main));
  const bl = lineText(c.fen, c.bestLine, 6), pl = lineText(c.fen, [c.played, ...c.replyLine], 6);
  const gain = matAlong(c.fen, c.bestLine, me, 6), loss = matAlong(c.fen, [c.played, ...c.replyLine], me, 6);
  let say, why; const note = movedWhy[c.key] ? movedWhy[c.key] + ' ' : '';
  const lossText = loss.theirPromo ? 'they get a new queen' : loss.loss >= 1 ? `you lose ${phrase(loss.loss, false)}` : '';
  if (mo === 'mate' && c.bestCp >= 9990) { say = `${main}. Mate in ${mateIn(c.bestCp)}.`; why = `${bl}. ${verdict(c)}`; }
  else if (mo === 'mate') { say = `${main}. Their mate threat comes first.`; why = `After ${c.played} they have mate in ${mateIn(c.playedCp)}: ${pl}. ${main} keeps you out of it: ${bl}. ${verdict(c)}`; }
  else if (mo === 'shot') { say = gain.myPromo ? `${main}. It gets you a new queen.` : gain.gain >= 1 ? `${main}. It wins ${phrase(gain.gain, false)}.` : `${main}. The forcing move.`; why = `${note}${bl}. ${verdict(c)}`; }
  else if (mo === 'race') { say = `${main}. Count it to the end.`; why = `${bl}. ${verdict(c)}`; }
  else { say = lossText ? `${main}. Nothing hangs.` : `${main}. Safe first.`; why = `${note}${lossText ? `After ${c.played} ${lossText}: ${pl}. ` : `After ${c.played}: ${pl}. `}${main} avoids it: ${bl}. ${verdict(c)}`; }
  const wrong = `Your game: ${pl}. ${c.check === 'tablebase' ? 'Tablebase: ' + tbWord(c.tbPlayed) : 'Stockfish: ' + sfWord(c.playedCp)}.`;
  const hint = { shot: 'Look at every check and capture first.', mate: 'Where are the kings? Look for checks on both sides.', threat: 'What does their last move threaten?', race: 'Count both pawns to the queening square.' }[mo];
  return { id: '', key: c.key.replace('https://www.chess.com/game/live/', ''), idea: mo, fen: c.fen, side: me, m: main, eq, line: lineFor(c, main), played: c.played, say, why, wrong, hint,
    link: c.link, moveNo: c.moveNo, check: c.check, onTime: c.onTime }; });
const order = Object.keys(MOTIFS); drills.sort((a, b) => order.indexOf(a.idea) - order.indexOf(b.idea)); drills.forEach((x, i) => x.id = 't' + i);
const used = Object.fromEntries(order.filter(k => drills.some(x => x.idea === k)).map(k => [k, MOTIFS[k]]));
const stats = { pool: d.filter(c => c.filtered.some(r => /material|mate/.test(r))).length + review.movedToTactics.length, drills: drills.length,
  leftOut: d.filter(c => (c.filtered.some(r => /material|mate/.test(r)) || movedWhy[c.key]) && (notWorse(c) || lostAnyway(c))).length };
fs.writeFileSync('src/tactics-data.js', `// Generated by scripts/tacticsbuild.js from analysis/finish_candidates.json. Do not edit by hand.\n// ${stats.pool} tactical positions; ${stats.leftOut} left out (not really worse at the deeper check, or lost anyway); ${stats.drills} drills.\n` +
  'const TACTIC_IDEAS = ' + JSON.stringify(used, null, 1) + ';\nconst TACTICS = ' + JSON.stringify(drills, null, 1) + ';\nconst TACTIC_STATS = ' + JSON.stringify(stats) + ';\nif (typeof module !== "undefined") module.exports = { TACTICS, TACTIC_IDEAS, TACTIC_STATS };\n');
const cnt = {}; drills.forEach(x => cnt[x.idea] = (cnt[x.idea] || 0) + 1); console.log(stats, cnt);
