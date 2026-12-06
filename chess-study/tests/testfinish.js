// Finish it, Endgame tactics, Queen's Pawn plan and Rook + minor drills (same view), plus the plan pages (with the rook + minor model line and "when to trade" set): every drill, the game move and another wrong move are refused (board unchanged, "not that one."),
// why? shows text, the main move (or an equally good one) is accepted, link points at the game, black drills are flipped,
// hint/show work, fingertips mode finishes with a time. Run from the project root after node scripts/build.js.
const puppeteer = require('puppeteer'); const { Game } = require('../src/chess.js');
const SETS = [['fin', require('../src/finish-data.js').FINISH, require('../src/finish-data.js').FINISH_IDEAS, 'fgo'],
  ['tac', require('../src/tactics-data.js').TACTICS, require('../src/tactics-data.js').TACTIC_IDEAS, 'tgo'],
  ['qp', require('../src/qp-data.js').QP, require('../src/qp-data.js').QP_PLANS, 'qgo'],
  ['rm', require('../src/rm-data.js').RM, require('../src/rm-data.js').RM_PLANS, 'rgo']];
const U = 'file://' + process.cwd() + '/dist/two-pictures.html#'; const sl = ms => new Promise(r => setTimeout(r, ms));
const c = s => s.replace(/[+#]/g, ''); const mv = (fen, san) => new Game(fen).moves().find(x => c(x.san) === c(san));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const go = async h => { await p.goto('about:blank'); await p.goto(U + h); await sl(300); };
  const pcs = () => p.evaluate(() => [...document.querySelectorAll('#fb .sq')].map(s => { const k = s.querySelector('.pc use'); return k ? s.dataset.i + k.getAttribute('href') : ''; }).filter(Boolean).sort().join());
  const want = g => g.b.map((x, i) => x ? i + '#p-' + (x === x.toUpperCase() ? 'w' : 'b') + x.toUpperCase() : '').filter(Boolean).sort().join();
  // mixed sets ask "what matters most here?" first: answer it right
  const imb = async () => { const q = await p.evaluate(() => fImb()); if (q && await p.$('#fpre button[data-m]')) { await p.click(`#fpre button[data-m="${q.right}"]`); await sl(20); } return q; };
  const say = () => p.$eval('#fsay', e => e.textContent);
  const tap = async (f, t) => { await p.click(`#fb .sq[data-i="${f}"]`); await p.click(`#fb .sq[data-i="${t}"]`); await sl(20); };
  const sheet = async b2 => { await p.click('#fmore'); await sl(20); await p.click(b2); await sl(20); };
  // next is hidden until a drill is solved; a programmatic click still exercises its skip bookkeeping
  const clickHidden = sel => p.evaluate(s => document.querySelector(s).click(), sel);

  await go('home'); await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));

  // every drill's idea has a link somewhere in the library (the hub, or a group's own detail page); tactics and
  // my games sit under "also" with no per-idea links, so only their "all" link is checked.
  await go('library'); await p.screenshot({ path: 'tests/shots/f-library.png', fullPage: true });
  let libLinks = await p.$$eval('#libgroups a', as => as.map(a => a.getAttribute('href')));
  const groupHrefs = libLinks.filter(h => h.startsWith('#library-'));
  for (const gh of groupHrefs) { await go(gh.slice(1)); libLinks.push(...(await p.$$eval('#v-libraryd a', as => as.map(a => a.getAttribute('href'))))); }

  for (const [pre, FINISH, FINISH_IDEAS, goId] of SETS) {
  if (pre !== 'tac') for (const k of Object.keys(FINISH_IDEAS)) if (FINISH.some(d => d.idea === k) && !libLinks.includes(`#${pre}-${k}`)) errs.push(pre + ' library misses ' + k);
  if (pre === 'qp' && !libLinks.includes('#qp-all')) errs.push('qp library misses all');
  if (pre === 'tac' && !libLinks.includes('#tac-all')) errs.push('tac library misses all');

  // every drill, in the All set
  await go(pre + '-all');
  if (pre === 'tac') { await sl(1100); if (!/\d+s/.test(await p.$eval('#fclock', e => e.textContent))) errs.push('tactics clock not running'); }
  for (const [i, d] of FINISH.entries()) {
    const name = await p.$eval('#fname', e => e.textContent); if (!name.includes(`${i + 1}/${FINISH.length}`)) errs.push(`${d.id} counter ${name}`);
    const first = await p.$eval('#fb .sq', e => +e.dataset.i); if (first !== (d.side === 'b' ? 63 : 0)) errs.push(`${d.id} not shown from my side`);
    const href = await p.$eval('#flink', e => e.href); if (href !== d.link) errs.push(`${d.id} link ${href}`);
    const q = await imb(); if (pre === 'qp' && !q) errs.push(`${d.id} no structure question in the All set`);
    if (q && pre === 'qp' && !(await say()).startsWith("that's it: " + q.name + '.')) errs.push(`${d.id} structure answer said: ${await say()}`);
    if (q && pre !== 'qp' && (await say()) !== q.why) errs.push(`${d.id} imbalance answer said: ${await say()}`);
    const before = await pcs();
    const wrongs = [d.played]; const other = new Game(d.fen).moves().find(m => ![d.m, ...d.eq, d.played].map(c).includes(c(m.san)) && !m.promo); if (other) wrongs.push(other.san);
    for (const w of wrongs) { const m = mv(d.fen, w); await tap(m.from, m.to);
      if (await pcs() !== before) errs.push(`${d.id} ${w} changed the board`); if (await say() !== 'not that one.') errs.push(`${d.id} ${w} said: ${await say()}`);
      if (await p.$eval('#fw', e => e.style.display) !== 'none') errs.push(`${d.id} ${w} why shown before solving`);
      await sl(420); }
    if (i === 0) await p.screenshot({ path: `tests/shots/${pre}-wrong.png` });
    const pick = d.eq.length && i % 2 ? d.eq[0] : d.m; const m = mv(d.fen, pick); await tap(m.from, m.to);
    const t = await say(); if (!t.startsWith(d.say)) errs.push(`${d.id} accept said: ${t}`); if (pick !== d.m && !t.includes('works too')) errs.push(`${d.id} eq note missing`);
    // solved: the explanation is open, the board stays, next waits
    const w = await p.$eval('#fdeep', e => e.classList.contains('on') && e.textContent); if (w !== d.why) errs.push(`${d.id} why not shown after the move`);
    if (await p.$eval('#fn', e => e.textContent + e.className) !== 'nextgo1') errs.push(`${d.id} no next button`);
    if (i === 0) { await sl(800); if (!(await p.$eval('#fname', e => e.textContent)).includes(`1/${FINISH.length}`)) errs.push(pre + ' moved on without next'); }
    // the solution line: forward to the end, back to the start, the board follows
    if (!d.line || !(await p.$eval('#fline', e => e.classList.contains('on')))) errs.push(`${d.id} no solution line`);
    else if (i < 3) { const g = new Game(d.fen); for (const x of d.line) g.move(g.moves().find(y => c(y.san) === c(x)));
      for (let k = 0; k < d.line.length + 1; k++) await p.click('#flf');
      if (await pcs() !== want(g)) errs.push(`${d.id} line end board`); if (!(await p.$eval('#flf', e => e.disabled))) errs.push(`${d.id} forward not off at the end`);
      if ((await p.$$eval('#flt b', e => e.length)) !== d.line.length) errs.push(`${d.id} line marks`);
      for (let k = 0; k < d.line.length + 1; k++) await p.click('#flb');
      if (await pcs() !== want(new Game(d.fen))) errs.push(`${d.id} line start board`); if (!(await p.$eval('#flb', e => e.disabled))) errs.push(`${d.id} back not off at the start`); }
    if (i === 0) await p.screenshot({ path: `tests/shots/${pre}-right.png` });

    await p.click('#fn'); await sl(20); }
  const endT = await say(); if (!(pre === 'tac' ? /^done in \d+s/ : /that's the set/).test(endT)) errs.push(pre + ' end of set: ' + endT);

  // each idea set loads with the right count; hint and show
  for (const k of Object.keys(FINISH_IDEAS)) { await go(pre + '-' + k); const n = FINISH.filter(d => d.idea === k).length;
    const name = await p.$eval('#fname', e => e.textContent); if (!name.endsWith(`1/${n}`)) errs.push(`set ${k}: ${name}`); }
  await p.click('#fh'); await sl(20); if (!(await p.$('#fb .sq.hint'))) errs.push('hint shows no square');
  await sheet('#fs'); await sl(20); const shown = await say(); const dd = FINISH.filter(d => d.idea === Object.keys(FINISH_IDEAS).slice(-1)[0])[0];
  if (!shown.startsWith(dd.say)) errs.push('show: ' + shown);

  // fingertips: one idea set against the clock, with one miss
  const k = Object.keys(FINISH_IDEAS).find(x => FINISH.filter(d => d.idea === x).length >= 3); const set = FINISH.filter(d => d.idea === k);
  await go(pre + '-' + k); await sheet('#ff'); await sl(50);
  for (const [i, d] of set.entries()) { if (i === 0) { const m = mv(d.fen, d.played); await tap(m.from, m.to); await sl(420); }
    const m = mv(d.fen, d.m); await tap(m.from, m.to); await sl(500); }
  const end = await say(); if (!/^done in \d+s, 1 miss\./.test(end)) errs.push('fingertips end: ' + end);
  await p.screenshot({ path: `tests/shots/${pre}-fast.png` });
  // fingertips with quick advance off (settings): stays on the solved position until next
  if (pre === 'fin') { await p.evaluate(() => localStorage.setItem('tp-ftauto', '0')); await go(pre + '-' + k); await sheet('#ff'); await sl(50);
    const m = mv(set[0].fen, set[0].m); await tap(m.from, m.to); await sl(600);
    if (!(await p.$eval('#fname', e => e.textContent)).endsWith(`1/${set.length}`) || !(await p.$eval('#fn', e => e.offsetParent))) errs.push('fingertips advanced with quick advance off');
    await p.click('#fn'); await sl(20); if (!(await p.$eval('#fname', e => e.textContent)).endsWith(`2/${set.length}`)) errs.push('next after fingertips');
    await p.evaluate(() => localStorage.removeItem('tp-ftauto')); }
  if (pre === 'tac') { await go('tac-all'); const d = FINISH[0]; const m = mv(d.fen, d.m); await tap(m.from, m.to); await p.screenshot({ path: 'tests/shots/tac-right.png' }); }
  }

  // plan pages (queen's pawn structures, rook + minor imbalances): title, both sides' three steps, the drill button leads to that plan's drills, and home goes home
  for (const [pre, QP, QP_PLANS, goId, ph] of [[...SETS[2], 'plan'], [...SETS[3], 'rplan']])
  for (const [k, P] of Object.entries(QP_PLANS)) { await go(ph + '-' + k);
    if (await p.$eval('#pname', e => e.textContent) !== P.name) errs.push('plan title ' + k);
    const li = await p.$$eval('#pbody ol li', e => e.map(x => x.textContent)); if (li.length !== 6 || !li[0].includes(P.white[0]) || !li[5].includes(P.black[2])) errs.push('plan steps ' + k);
    if ((await p.$$('#pb .sq .pc')).length < 10) errs.push('plan board ' + k);
    if (k === 'standoff') await p.screenshot({ path: 'tests/shots/qp-plan.png', fullPage: true });
    if (P.sides) { const h2 = await p.$$eval('#pbody h2', e => e.map(x => x.textContent)); if (h2[0] !== P.sides[0] || h2[1] !== P.sides[1] || h2[2] !== `from your games (${P.games})`) errs.push('plan sides ' + k + ' ' + h2); }
    // rook + minor: the model line steps forward and back, the board follows it, and the end leaves "next" off
    if (P.model) { const M = P.model; if (await p.$eval('#pmsay', e => e.textContent) !== M.say) errs.push('model text ' + k);
      const g = new Game(M.fen); for (const x of M.line) g.move(g.moves().find(y => c(y.san) === c(x)));
      for (let i = 0; i < M.line.length; i++) await p.click('#pmn');
      const n0 = await p.$$eval('#pb .sq .pc', e => e.length), want = g.b.filter(Boolean).length; if (n0 !== want) errs.push(`model end board ${k}: ${n0} pieces, want ${want}`);
      if (!(await p.$eval('#pmn', e => e.disabled))) errs.push('model next not off at the end ' + k);
      if ((await p.$$eval('#pmv b', e => e.length)) !== M.line.length) errs.push('model line marks ' + k);
      await p.click('#pmb'); if ((await p.$$eval('#pmv b', e => e.length)) !== M.line.length - 1) errs.push('model back ' + k);
      if (await p.$eval('#pml', e => e.href) !== M.link) errs.push('model link ' + k);
      if (k === 'pawnup') await p.screenshot({ path: 'tests/shots/rm-plan.png', fullPage: true }); }
    else if (await p.$eval('#pmodel', e => e.style.display) !== 'none') errs.push('qp plan shows a model ' + k);
    await p.click('#pgo'); await sl(250); const n = QP.filter(d => d.idea === k).length;
    if (!(await p.$eval('#fname', e => e.textContent)).endsWith(`1/${n}`)) errs.push('plan drills ' + k);
    if (await p.$eval('#fback', e => e.getAttribute('href')) !== '#home') errs.push('drill home link ' + k);
    await p.click('#fback'); await sl(200); if (!(await p.$eval('#v-home', e => e.classList.contains('on')))) errs.push('home link did not go home ' + k); }

  // "when to trade": every trade-decision drill across the imbalances, idea hidden until the move, back goes home
  { const RM = SETS[3][1], RP = SETS[3][2], T = RM.filter(d => d.trade); await go('rm-trade');
    if (await p.$eval('#fname', e => e.textContent) !== `when to trade · 1/${T.length}`) errs.push('trade set ' + await p.$eval('#fname', e => e.textContent));
    if (new Set(T.map(d => d.idea)).size !== Object.keys(RP).length) errs.push('trade drills miss an imbalance');
    if (await p.$eval('#fmantra', e => e.textContent) !== '') errs.push('trade set shows the idea before the move');
    if (await p.$eval('#fback', e => e.getAttribute('href')) !== '#home') errs.push('trade home link');
    const d = T[0], m = mv(d.fen, d.m); await tap(m.from, m.to);
    if (await p.$eval('#fmantra', e => e.textContent) !== RP[d.idea].name + '. ' + RP[d.idea].mantra) errs.push('trade set idea after the move');
    await p.screenshot({ path: 'tests/shots/rm-trade.png' }); }

  // "trade the rooks or keep them?": the other choice and any other rook trade show the wrong text; after the answer,
  // the ending each choice leads to is shown with its verdict; game, result and "found" fields are there
  { const D = SETS[3][1].filter(d => d.decide); if (D.length < 8) errs.push('only ' + D.length + ' rook trade decisions');
    if (!D.some(d => d.result === 'W') || !D.some(d => d.result === 'L')) errs.push('rook trades need won and lost games');
    await go('rm-rooks'); const all = SETS[3][1].filter(d => d.idea === 'rooks');
    for (const [i, d] of all.entries()) { if (!d.decide) { await clickHidden('#fn'); await sl(20); continue; }
      if (await p.$eval('#fends', e => e.style.display) !== 'none') errs.push(d.id + ' endings shown before the move');
      const beforeTrade = await pcs();
      for (const w of [d.played, ...d.alt]) { const m = mv(d.fen, w); await tap(m.from, m.to); await sl(10);
        if (await pcs() !== beforeTrade) errs.push(d.id + ' ' + w + ' changed the board'); await sl(420); }
      const m = mv(d.fen, d.m); await tap(m.from, m.to); const t = await p.$eval('#fends', e => e.textContent);
      if (!t.includes(d.ends.trade) || !t.includes(d.ends.keep) || !t.includes(d.ends.tradeSays) || !t.includes(d.ends.keepSays)) errs.push(d.id + ' endings: ' + t);
      if (d.key === '174463494580#78') await p.screenshot({ path: 'tests/shots/rm-keep.png' });
      await p.click('#fn'); await sl(20); } }

  await go('plan-iqp'); await p.screenshot({ path: 'tests/shots/qp-plan2.png', fullPage: true }); await go('fin-all'); await p.screenshot({ path: 'tests/shots/f-all.png' });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > 390) errs.push('overflow ' + sw);
  console.log(errs.join('\n') || `no errors (${SETS.map(x => x[0] + ' ' + x[1].length).join(', ')} drills)`); await b.close(); if (errs.length) process.exitCode = 1;
})();
