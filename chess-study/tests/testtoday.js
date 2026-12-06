// Home (study/play/library) and the study session: the study overview lists today's 5 picks mixing phases,
// picked from the ideas I miss most, "what matters most here?" before the move on the drills that are tagged for it,
// results kept in localStorage, and idea + mantra hidden until after the move in study and All modes.
// Run from the project root after node scripts/build.js.
const puppeteer = require('puppeteer'); const { Game } = require('../src/chess.js');
const SETS = { fin: require('../src/finish-data.js').FINISH, tac: require('../src/tactics-data.js').TACTICS, qp: require('../src/qp-data.js').QP, rm: require('../src/rm-data.js').RM, cv: require('../src/conv-data.js').CONV, kp: require('../src/kp-data.js').KP };
const IDEAS = { fin: require('../src/finish-data.js').FINISH_IDEAS, tac: require('../src/tactics-data.js').TACTIC_IDEAS, qp: require('../src/qp-data.js').QP_PLANS, rm: require('../src/rm-data.js').RM_PLANS, cv: require('../src/conv-data.js').CONV_IDEAS, kp: require('../src/kp-data.js').KP_IDEAS };
const TITLE = { fin: 'finish it', tac: 'endgame tactics', qp: "queen's pawn plans", rm: 'rook + minor endings', cv: 'convert it' };
const PHASE = { qp: 'middlegame', fin: 'endgame', rm: 'endgame', cv: 'endgame', kp: 'endgame', tac: 'tactics' };
const byKey = k => { const [s, key] = [k.split(':')[0], k.slice(k.indexOf(':') + 1)]; const d = SETS[s].find(x => x.key === key); return d && { ...d, set: s }; };
const U = 'file://' + process.cwd() + '/dist/two-pictures.html#'; const sl = ms => new Promise(r => setTimeout(r, ms));
const c = s => s.replace(/[+#]/g, ''); const mv = (fen, san) => new Game(fen).moves().find(x => c(x.san) === c(san));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const go = async h => { await p.goto('about:blank'); await p.goto(U + h); await sl(250); };
  const tap = async (f, t) => { await p.click(`#fb .sq[data-i="${f}"]`); await p.click(`#fb .sq[data-i="${t}"]`); await sl(20); };
  // next is hidden until a drill is solved; a programmatic click still exercises its skip bookkeeping
  const clickHidden = sel => p.evaluate(s => document.querySelector(s).click(), sel);
  const ls = k => p.evaluate(k => localStorage.getItem(k), k); const today = async () => JSON.parse(await ls('tp-today'));
  const txt = id => p.$eval('#' + id, e => e.textContent);
  // not every drill is tagged for "what matters most here?" (only positions where one imbalance clearly matters
  // most are); imb() answers it when it's there and tallies the tap, and is a no-op otherwise.
  let imbClicks = [];
  const imb = async (wrong) => { const q = await p.evaluate(() => fImb()); const btn = q && await p.$('#fpre button[data-m]');
    if (btn) { const right = !wrong; await p.click(`#fpre button[data-m="${wrong ? (q.right + 1) % q.opts.length : q.right}"]`); await sl(30); imbClicks.push(right); } return q; };
  const ans = async d => { const q = await imb(); if (d.ask) { await p.click(`#fpre button[data-a="${d.ask.right}"]`); await sl(30); } return q; };
  const wrongMove = d => d.played ? mv(d.fen, d.played) : new Game(d.fen).moves().find(x => ![d.m, ...d.eq].map(c).includes(c(x.san)));

  // home: the gear, the photo band, and study / play / library, nothing else
  await go('home'); await p.evaluate(() => localStorage.clear()); await go('home');
  await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));
  const home = await p.$$eval('#v-home .three a', a => a.map(x => x.getAttribute('href')));
  if (home.join() !== '#study,#play,#library') errs.push('home links ' + home);
  if (!(await p.$('#v-home .gear[href="#settings"]'))) errs.push('home gear missing');
  await p.screenshot({ path: 'tests/shots/home.png', fullPage: true });

  // study overview: the question, today's 5 picks, the play-out
  await go('study');
  if (!(await txt('tsub'))) errs.push('study text empty');
  if ((await p.$eval('#v-study h1', e => e.textContent)) !== 'what matters most here?') errs.push('study question');
  if ((await p.$$('#tlist li')).length !== 5) errs.push('study list');
  let T = await today(); const D = T.keys.map(byKey);
  if (D.length !== 5 || D.some(x => !x)) errs.push('today set ' + T.keys.join(','));
  for (const s of ['middlegame', 'endgame', 'tactics']) if (!D.some(d => PHASE[d.set] === s)) errs.push('today misses phase ' + s);
  if (new Set(D.map(d => d.set + d.idea)).size !== 5) errs.push('today repeats an idea');
  if (!/no results yet/.test(await txt('tsub'))) errs.push('first-run note: ' + await txt('tsub'));

  // study: idea + mantra hidden before the move, shown after; first drill missed once, the rest right
  await p.click('#tstart'); await sl(250);
  for (const [i, d] of D.entries()) {
    if (!(await txt('fname')).startsWith(`study · ${i + 1}/5`)) errs.push('today counter ' + await txt('fname'));
    if (await txt('fmantra') !== '') errs.push(`today ${i} mantra shown before the move: ${await txt('fmantra')}`);
    if (await p.$eval('#fback', e => e.getAttribute('href')) !== '#home') errs.push('today back link');
    if (i === 0) { const q = await imb(true); if (q && (await txt('fsay')) !== q.why) errs.push('wrong imbalance text: ' + await txt('fsay')); }
    await ans(d);
    if (i === 0) { const w = wrongMove(d); await tap(w.from, w.to); await sl(420); if (await txt('fmantra') !== '') errs.push('mantra shown after a miss'); }
    const m = mv(d.fen, d.m); await tap(m.from, m.to);
    const want = TITLE[d.set] + ' · ' + IDEAS[d.set][d.idea].name + '. ' + IDEAS[d.set][d.idea].mantra;
    if (await txt('fmantra') !== want) errs.push(`today ${i} mantra after: ${await txt('fmantra')}`);
    if (i === 0) await p.screenshot({ path: 'tests/shots/today-right.png' });
    await p.click('#fn'); await sl(20); }
  if (!/that's the set/.test(await txt('fsay'))) errs.push('today end: ' + await txt('fsay'));
  const R = JSON.parse(await ls('tp-results')); const k0 = T.keys[0];
  if (!R[k0] || R[k0].n !== 1 || R[k0].ok !== 0) errs.push('miss not recorded ' + JSON.stringify(R[k0]));
  if (T.keys.slice(1).some(k => !R[k] || R[k].ok !== 1)) errs.push('rights not recorded');
  if (!(await today()).done) errs.push('today not marked done');
  { const I = JSON.parse(await ls('tp-imb') || '{}'); const n = imbClicks.length, right = imbClicks.filter(Boolean).length;
    if ((I.n || 0) !== n || (I.ok || 0) !== right) errs.push(`imbalance taps ${JSON.stringify(I)}, want ${n} with ${n - right} wrong`); }
  await go('study'); if ((await p.$$('#tlist li.done')).length !== 5) errs.push('today list not ticked');

  // study after: done, again + another set; another set avoids today's positions
  await go('study'); if (!/^done for today/.test(await txt('tsub')) || await txt('tstart') !== 'again' || !(await p.$eval('#tnew', e => e.offsetParent))) errs.push('done state: ' + await txt('tsub'));
  if (!/miss most/.test(await txt('tsub'))) errs.push('learned note missing');
  await p.click('#tnew'); await sl(250); const T2 = await today();
  if (T2.done || T2.keys.length !== 5 || T2.keys.filter(k => T.keys.includes(k)).length > 1) errs.push('another set ' + T2.keys.join(','));
  if (!(await txt('fname')).startsWith('study · 1/5')) errs.push('another set did not start');

  // hint, show and skipping after a miss count as wrong; skipping untouched records nothing
  { const d = byKey(T2.keys[0]); await ans(d); await p.click('#fh'); await sl(20); const m = mv(d.fen, d.m); await tap(m.from, m.to); await p.click('#fn'); await sl(20);
    const d2 = byKey(T2.keys[1]); await clickHidden('#fn'); await sl(20);
    const d3 = byKey(T2.keys[2]); await ans(d3); const w = wrongMove(d3); await tap(w.from, w.to); await sl(420); await clickHidden('#fn'); await sl(20);
    const R2 = JSON.parse(await ls('tp-results'));
    if (!R2[T2.keys[0]] || R2[T2.keys[0]].ok !== 0) errs.push('hint counted as right');
    if (R2[T2.keys[1]]) errs.push('untouched skip recorded');
    if (!R2[T2.keys[2]] || R2[T2.keys[2]].ok !== 0) errs.push('skip after miss not recorded'); }

  // weakest idea comes first in its phase: miss every drill of one finish idea, then a new day picks it
  const weak = Object.keys(IDEAS.fin).find(k => SETS.fin.filter(d => d.idea === k).length >= 3);
  await p.evaluate((keys) => { const R = {}; for (const k of keys) R[k] = { n: 3, ok: 0, last: 1 }; localStorage.setItem('tp-results', JSON.stringify(R)); localStorage.removeItem('tp-today'); },
    SETS.fin.filter(d => d.idea === weak).map(d => 'fin:' + d.key));
  await go('study'); const T3 = await today(); if (!T3.keys.map(byKey).some(d => d.set === 'fin' && d.idea === weak)) errs.push('weak idea not picked: ' + weak);
  // rook + minor results feed study the same way: miss every drill of one imbalance and it comes in as the endgame pick
  await p.evaluate((keys) => { const R = {}; for (const k of keys) R[k] = { n: 3, ok: 0, last: 1 }; localStorage.setItem('tp-results', JSON.stringify(R)); localStorage.removeItem('tp-today'); },
    SETS.rm.filter(d => d.idea === 'bn').map(d => 'rm:' + d.key));
  await go('study'); const T4 = await today(); if (!T4.keys.map(byKey).some(d => d.set === 'rm' && d.idea === 'bn')) errs.push('weak rook + minor idea not picked');
  await go('today'); { const d = byKey(T4.keys[0]); await ans(d); const m = mv(d.fen, d.m); await tap(m.from, m.to); await p.click('#fn'); await sl(20);
    const R4 = JSON.parse(await ls('tp-results')); if (!R4[T4.keys[0]] || R4[T4.keys[0]].ok !== 1) errs.push('today result after rook + minor run ' + T4.keys[0]); }

  // All mode hides the mantra until the move; an idea set shows it from the start
  await go('fin-all'); if (await txt('fmantra') !== '') errs.push('all mode mantra shown');
  { const d = SETS.fin[0]; await ans(d); const m = mv(d.fen, d.m); await tap(m.from, m.to); if (await txt('fmantra') !== IDEAS.fin[d.idea].name + '. ' + IDEAS.fin[d.idea].mantra) errs.push('all mode mantra after: ' + await txt('fmantra')); }
  await go('fin-' + SETS.fin[0].idea); if (await txt('fmantra') !== IDEAS.fin[SETS.fin[0].idea].mantra) errs.push('idea set mantra');

  // no storage: the page still works
  await p.evaluateOnNewDocument(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  await go('home'); if (!(await p.$('#v-home .three a[href="#study"]'))) errs.push('no-storage home'); await go('today'); if (!(await txt('fname')).startsWith('study')) errs.push('no-storage today');

  await go('home'); await p.screenshot({ path: 'tests/shots/home2.png', fullPage: true });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > 390) errs.push('overflow ' + sw);
  console.log(errs.join('\n') || 'no errors (home, study, results, blind modes)'); await b.close(); if (errs.length) process.exitCode = 1;
})();
