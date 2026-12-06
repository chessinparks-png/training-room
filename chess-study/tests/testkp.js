// Pawn endings: the plan pages reached from the library (each teaching position steps to the end of its line and back,
// the board follows), every drill in the mixed set (tagged ones ask "what matters most here?" first, a wrong move is
// refused, the main move solves it, the explanation and the line show, composed positions have no game link, trade
// drills show both endings), fingertips with quick advance, library links, and study picking a pawn-ending idea once
// it is the one I miss most.
// Run from the project root after node scripts/build.js.
const puppeteer = require('puppeteer'); const { Game } = require('../src/chess.js'); const { KP, KP_IDEAS } = require('../src/kp-data.js');
const U = 'file://' + process.cwd() + '/dist/two-pictures.html#'; const sl = ms => new Promise(r => setTimeout(r, ms));
const c = s => s.replace(/[+#]/g, ''); const mv = (fen, san) => new Game(fen).moves().find(x => c(x.san) === c(san));
const pieceSet = g => g.b.map((x, i) => x ? i + '#p-' + (x === x.toUpperCase() ? 'w' : 'b') + x.toUpperCase() : '').filter(Boolean).sort().join();
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const go = async h => { await p.goto('about:blank'); await p.goto(U + h); await sl(250); };
  const txt = id => p.$eval('#' + id, e => e.textContent);
  const board = sel => p.evaluate(s => [...document.querySelectorAll(s + ' .sq')].map(x => { const u = x.querySelector('.pc use'); return u ? x.dataset.i + u.getAttribute('href') : ''; }).filter(Boolean).sort().join(), sel);
  const tap = async (f, t) => { await p.click(`#fb .sq[data-i="${f}"]`); await p.click(`#fb .sq[data-i="${t}"]`); await sl(20); };
  const sheet = async b2 => { await p.click('#fmore'); await sl(20); await p.click(b2); await sl(20); };

  await go('home'); await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));

  // pawn-ending plan pages: pawn-ending ideas feed into the passed, tempo and trades imbalance groups
  // (square/race/outside/break = passed pawns, opp/key = tempo, trade = trades); each shows up as a "what to read" link
  let pills = [];
  for (const g of ['passed', 'tempo', 'trades']) { await go('library-' + g); pills.push(...(await p.$$eval('#v-libraryd a', a => a.map(x => x.getAttribute('href'))))); }
  pills = pills.filter(h => h.startsWith('#kplan-'));
  if (pills.length !== Object.keys(KP_IDEAS).length) errs.push('plan links ' + pills.join());
  for (const [k, I] of Object.entries(KP_IDEAS)) { await go('kplan-' + k);
    if (await txt('pname') !== I.name || await txt('pmantra') !== I.mantra) errs.push('kplan title ' + k);
    const picks = await p.$$('#pmpick button'); if (picks.length !== (I.models.length > 1 ? I.models.length : 0)) errs.push('kplan picker ' + k);
    for (const [i, M] of I.models.entries()) { if (i) { await p.click(`#pmpick button[data-pm="${i}"]`); await sl(30); }
      if (await txt('pmsay') !== M.say) errs.push(`kplan ${k} ${i} text`); if (await board('#pb') !== pieceSet(new Game(M.fen))) errs.push(`kplan ${k} ${i} start board`);
      const g2 = new Game(M.fen); for (const s of M.line) g2.move(g2.moves().find(y => c(y.san) === c(s)));
      for (let j = 0; j < M.line.length; j++) await p.click('#pmn');
      if (await board('#pb') !== pieceSet(g2)) errs.push(`kplan ${k} ${i} end board`); if (!(await p.$eval('#pmn', e => e.disabled))) errs.push(`kplan ${k} ${i} next not off`);
      if (await p.$eval('#pml', e => e.style.display) !== 'none') errs.push(`kplan ${k} ${i} shows a game link`); }
    if (k === 'opp') await p.screenshot({ path: 'tests/shots/kp-plan.png', fullPage: true });
    if (await p.$eval('#pgo', a => a.getAttribute('href')) !== '#kp-' + k) errs.push('kplan drills link ' + k); }

  // every drill, mixed set: tagged drills ask "what matters most here?" first, a wrong move, then the main move (or an equal one)
  await go('kp-all');
  for (const [i, d] of KP.entries()) {
    if (!(await txt('fname')).includes(`${i + 1}/${KP.length}`)) errs.push('counter ' + i + ' ' + await txt('fname'));
    const q = await p.evaluate(() => fImb()); if (q) await p.click(`#fpre button[data-m="${q.right}"]`); await sl(20);
    if (await p.$eval('#flink', e => e.style.display !== 'none') !== !!d.link) errs.push(d.id + ' game link shown: ' + !d.link);
    const before = await board('#fb');
    const w = (d.played && mv(d.fen, d.played)) || new Game(d.fen).moves().find(x => ![d.m, ...d.eq].map(c).includes(c(x.san)));
    await tap(w.from, w.to); if (await board('#fb') !== before || await txt('fsay') !== 'not that one.') errs.push(d.id + ' wrong move ' + w.san); await sl(420);
    const pick = d.eq.length && i % 2 ? d.eq[0] : d.m, m = mv(d.fen, pick); await tap(m.from, m.to);
    if (!(await txt('fsay')).startsWith(d.say)) errs.push(d.id + ' solved: ' + await txt('fsay'));
    if (await p.$eval('#fdeep', e => e.classList.contains('on') && e.textContent) !== d.why) errs.push(d.id + ' why not shown');
    if (!(await p.$eval('#fline', e => e.classList.contains('on')))) errs.push(d.id + ' no line');
    if (d.ends) { const e = await txt('fends'); if (!e.includes(d.ends.trade) || !e.includes(d.ends.keep)) errs.push(d.id + ' endings: ' + e); }
    if (i === 0) await p.screenshot({ path: 'tests/shots/kp-solved.png' });
    if (d.ends && !p._t) { p._t = 1; await p.screenshot({ path: 'tests/shots/kp-trade.png' }); }
    await p.click('#fn'); await sl(20); }
  if (!/that's the set/.test(await txt('fsay'))) errs.push('end of set ' + await txt('fsay'));

  // fingertips, one idea set
  { const k = Object.keys(KP_IDEAS).find(x => KP.filter(d => d.idea === x).length >= 2), set = KP.filter(d => d.idea === k);
    await go('kp-' + k); await sheet('#ff'); await sl(50);
    for (const d of set) { const m = mv(d.fen, d.m); await tap(m.from, m.to); await sl(500); }
    if (!/^done in \d+s\./.test(await txt('fsay'))) errs.push('fingertips: ' + await txt('fsay')); }

  // study picks a pawn-ending idea once it is the weakest; the progress page shows pawn endings
  await p.evaluate(keys => { const R = {}; for (const k of keys) R[k] = { n: 3, ok: 0, last: 1 }; localStorage.setItem('tp-results', JSON.stringify(R)); localStorage.removeItem('tp-today'); },
    KP.filter(d => d.idea === 'opp').map(d => 'kp:' + d.key));
  await go('study'); const T = JSON.parse(await p.evaluate(() => localStorage.getItem('tp-today')));
  if (!T.keys.some(k => KP.some(d => 'kp:' + d.key === k && d.idea === 'opp'))) errs.push('study did not pick the weak pawn-ending idea: ' + T.keys);
  await go('progress'); if (!(await txt('prog')).includes('pawn endings')) errs.push('progress row');
  const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > 390) errs.push('overflow ' + sw);
  console.log(errs.join('\n') || `no errors (pawn endings: ${KP.length} drills, ${Object.keys(KP_IDEAS).length} patterns)`); await b.close(); if (errs.length) process.exitCode = 1;
})();
