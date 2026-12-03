// Finish it drills: every drill, the game move and another wrong move are refused (board unchanged, "Not that one."),
// why? shows text, the main move (or an equally good one) is accepted, link points at the game, black drills are flipped,
// hint/show work, fingertips mode finishes with a time. Run from the project root after node scripts/build.js.
const puppeteer = require('puppeteer'); const { Game } = require('../src/chess.js'); const { FINISH, FINISH_IDEAS } = require('../src/finish-data.js');
const U = 'file://' + process.cwd() + '/dist/two-pictures.html#'; const sl = ms => new Promise(r => setTimeout(r, ms));
const c = s => s.replace(/[+#]/g, ''); const mv = (fen, san) => new Game(fen).moves().find(x => c(x.san) === c(san));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const go = async h => { await p.goto('about:blank'); await p.goto(U + h); await sl(300); };
  const pcs = () => p.evaluate(() => [...document.querySelectorAll('#fb .sq')].map(s => { const k = s.querySelector('.pc'); return k ? s.dataset.i + k.textContent : ''; }).join(''));
  const say = () => p.$eval('#fsay', e => e.textContent);
  const tap = async (f, t) => { await p.click(`#fb .sq[data-i="${f}"]`); await p.click(`#fb .sq[data-i="${t}"]`); await sl(20); };

  await go('home'); const pills = await p.$$eval('#fgo .pill', e => e.length);
  if (pills !== Object.keys(FINISH_IDEAS).length + 1) errs.push('home pills ' + pills);
  await p.screenshot({ path: 'tests/shots/f-home.png', fullPage: true });

  // every drill, in the All set
  await go('fin-all');
  for (const [i, d] of FINISH.entries()) {
    const name = await p.$eval('#fname', e => e.textContent); if (!name.includes(`${i + 1}/${FINISH.length}`)) errs.push(`${d.id} counter ${name}`);
    const first = await p.$eval('#fb .sq', e => +e.dataset.i); if (first !== (d.side === 'b' ? 63 : 0)) errs.push(`${d.id} not shown from my side`);
    const href = await p.$eval('#flink', e => e.href); if (href !== d.link) errs.push(`${d.id} link ${href}`);
    const before = await pcs();
    const wrongs = [d.played]; const other = new Game(d.fen).moves().find(m => ![d.m, ...d.eq, d.played].map(c).includes(c(m.san)) && !m.promo); if (other) wrongs.push(other.san);
    for (const [k, w] of wrongs.entries()) { const m = mv(d.fen, w); await tap(m.from, m.to);
      if (await pcs() !== before) errs.push(`${d.id} ${w} changed the board`); if (await say() !== 'Not that one.') errs.push(`${d.id} ${w} said: ${await say()}`);
      if (k === 0) { await p.click('#fw'); await sl(20); const t = await p.$eval('#fdeep', e => e.classList.contains('on') && e.textContent);
        if (t !== d.wrong) errs.push(`${d.id} why after game move: ${t}`); await p.click('#fw'); await sl(10); }
      await sl(420); }
    if (i === 0) await p.screenshot({ path: 'tests/shots/f-wrong.png' });
    const pick = d.eq.length && i % 2 ? d.eq[0] : d.m; const m = mv(d.fen, pick); await tap(m.from, m.to);
    const t = await say(); if (!t.startsWith(d.say)) errs.push(`${d.id} accept said: ${t}`); if (pick !== d.m && !t.includes('works too')) errs.push(`${d.id} eq note missing`);
    await p.click('#fw'); await sl(10); const w = await p.$eval('#fdeep', e => e.textContent); if (w !== d.why) errs.push(`${d.id} why text`);
    if (i === 0) await p.screenshot({ path: 'tests/shots/f-right.png' });
    if (i === 1 && d.side === 'b') await p.screenshot({ path: 'tests/shots/f-black.png' });
    await p.click('#fn'); await sl(20); }
  if (!/That's the set/.test(await say())) errs.push('end of set: ' + await say());

  // each idea set loads with the right count; hint and show
  for (const k of Object.keys(FINISH_IDEAS)) { await go('fin-' + k); const n = FINISH.filter(d => d.idea === k).length;
    const name = await p.$eval('#fname', e => e.textContent); if (!name.endsWith(`1/${n}`)) errs.push(`set ${k}: ${name}`); }
  await p.click('#fh'); await sl(20); if (!(await p.$('#fb .sq.hint'))) errs.push('hint shows no square');
  await p.click('#fs'); await sl(20); const shown = await say(); const dd = FINISH.filter(d => d.idea === Object.keys(FINISH_IDEAS).slice(-1)[0])[0];
  if (!shown.startsWith(dd.say)) errs.push('show: ' + shown);

  // fingertips: one idea set against the clock, with one miss
  const k = Object.keys(FINISH_IDEAS).find(x => FINISH.filter(d => d.idea === x).length >= 3); const set = FINISH.filter(d => d.idea === k);
  await go('fin-' + k); await p.click('#ff'); await sl(50);
  for (const [i, d] of set.entries()) { if (i === 0) { const m = mv(d.fen, d.played); await tap(m.from, m.to); await sl(420); }
    const m = mv(d.fen, d.m); await tap(m.from, m.to); await sl(500); }
  const end = await say(); if (!/^Done in \d+s, 1 miss\./.test(end)) errs.push('fingertips end: ' + end);
  await p.screenshot({ path: 'tests/shots/f-fast.png' });

  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]); await go('fin-all'); await p.screenshot({ path: 'tests/shots/f-dark.png' });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > 390) errs.push('overflow ' + sw);
  console.log(errs.join('\n') || `no errors (${FINISH.length} drills)`); await b.close(); if (errs.length) process.exitCode = 1;
})();
