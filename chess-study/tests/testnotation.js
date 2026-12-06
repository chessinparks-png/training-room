// Moves always display with their own capitals (Nf3, Bxc4, Ke4, O-O), never caught by the lowercase coach-text
// styling: no blanket CSS rule lowercases text (it would catch notation too), and a move the app writes into a
// line at runtime — "(<move> works too.)" for an equally good move, "you played <move>. the line: ..." for the
// solution stepper — keeps exactly the case the chess engine itself produced, with the surrounding chrome text
// still lowercase. Run from the project root after node scripts/build.js.
const fs = require('fs'), puppeteer = require('puppeteer');
const { Game } = require('../src/chess.js');
const { FINISH } = require('../src/finish-data.js');
const c = s => s.replace(/[+#]/g, ''); const mv = (fen, san) => new Game(fen).moves().find(x => c(x.san) === c(san));
const U = 'file://' + process.cwd() + '/dist/two-pictures.html#'; const sl = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const errs = [];
  // no text-transform anywhere in the page's CSS: a blanket lowercase rule would also lowercase chess notation
  const html = fs.readFileSync('dist/two-pictures.html', 'utf8');
  if (/text-transform/i.test(html)) errs.push('a text-transform rule exists in the page CSS (would risk lowercasing notation)');

  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage();
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const go = async h => { await p.goto('about:blank'); await p.goto(U + h); await sl(250); };
  const txt = id => p.$eval('#' + id, e => e.textContent);
  const tap = async (bd, f, t) => { await p.click(`#${bd} .sq[data-i="${f}"]`); await p.click(`#${bd} .sq[data-i="${t}"]`); await sl(30); };
  const clickHidden = sel => p.evaluate(s => document.querySelector(s).click(), sel);
  const imb = async () => { const q = await p.evaluate(() => fImb()); if (q && await p.$('#fpre button[data-m]')) { await p.click(`#fpre button[data-m="${q.right}"]`); await sl(20); } };

  await go('home'); await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));

  // a drill with an equally good alternative: the hand-written line keeps its own case, and the engine's own SAN
  // for the move played ("Ke3") appears in the chrome text next to lowercase words, untouched
  const d = FINISH.find(x => x.key === '184042829156#79'), i = FINISH.indexOf(d);
  await go('fin-all'); for (let k = 0; k < i; k++) await clickHidden('#fn');
  await imb();
  const eqMove = d.eq[0], m0 = mv(d.fen, eqMove); await tap('fb', m0.from, m0.to);
  const say = await txt('fsay');
  if (say !== d.say + ` (${eqMove} works too.)`) errs.push('eq note case: ' + say);
  if (!/ works too\.\)$/.test(say)) errs.push('"works too" chrome text not lowercase: ' + say);

  // the solution line: "you played <move>." and "the line:" are lowercase chrome; every move in the stored line,
  // piece moves and pawn moves alike, keeps the exact case the drill data (and the engine) gave it
  const flt = await txt('flt');
  if (!flt.startsWith(`you played ${eqMove}. the line: `)) errs.push('line intro case: ' + flt);
  for (const m of d.line) if (!flt.includes(m)) errs.push(`line move ${m} missing or recased: ${flt}`);

  // a lesson: the same "works too" mechanism, on hand-written data.js/zen-data.js text that was never lowercased
  await go('philidor');
  const lfen = '4k3/1R6/8/3KP3/8/8/8/r7 b - - 0 1';
  const g1 = new Game(lfen), m1 = mv(lfen, 'Ra6'); g1.move(m1); const m2 = mv(g1.fen(), 'Rh7'); g1.move(m2);
  await tap('lb', m1.from, m1.to); await sl(900); // the auto-played reply, then the next "you" step waits
  const eqSq = mv(g1.fen(), 'Rg6'); await tap('lb', eqSq.from, eqSq.to); await sl(30);
  const say2 = await txt('say');
  if (say2 !== 'you wait too. stay on that rank. (Rg6 works too.)') errs.push('lesson eq note case: ' + say2);

  console.log(errs.join('\n') || 'no errors (notation keeps its case: eq notes, the solution line, a lesson)'); await b.close(); if (errs.length) process.exitCode = 1;
})();
