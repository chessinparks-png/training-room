// Dupont Circle photos (Elvert Barnes, Flickr): the source list (each photo by Elvert Barnes, with its Flickr page and its CC
// licence, the one credit line), the compressed files (1080 px wide or smaller, small), the copies next to both pages and in
// the service worker's precache list, the list in the app's licences, and the page: the opening screen and home each show
// the day's photo (home behind its gear/heading band, with the credit line, above the study/play/library list); a play-out
// and a set show one behind their closing line, under the board, only once they are over; a photo that fails to load leaves
// plain text and no credit. Run from the project root after node scripts/build.js.
const fs = require('fs'), puppeteer = require('puppeteer');
const U = 'file://' + process.cwd() + '/dist/two-pictures.html#'; const sl = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
// width of a JPEG from its SOF marker
const jpegW = f => { const b = fs.readFileSync(f); for (let i = 2; i < b.length;) { const m = b[i + 1], n = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc2) return b.readUInt16BE(i + 7); i += 2 + n; } return 0; };
const CREDIT = 'dupont circle · photo by elvert barnes';
const SJ = JSON.parse(fs.readFileSync('photos/sources.json', 'utf8')), { photos } = SJ;
ok(SJ.credit === CREDIT, 'credit line: ' + SJ.credit);
ok(photos.length >= 25 && photos.length <= 82, 'photo count: ' + photos.length);
ok(new Set(photos.map(p => p.file)).size === photos.length && new Set(photos.map(p => p.flickr_id)).size === photos.length, 'files and Flickr ids are unique');
const sw = fs.readFileSync('dist/app/sw.js', 'utf8'), md = fs.readFileSync('photos/SOURCES.md', 'utf8');
ok(fs.existsSync('dist/app/licenses/photos-SOURCES.md') && fs.readFileSync('dist/app/licenses/photos-SOURCES.md', 'utf8') === md, 'SOURCES.md is in the app licences');
for (const p of photos) {
  ok(p.photographer === 'Elvert Barnes', p.file + ' by Elvert Barnes');
  ok(/^https:\/\/www\.flickr\.com\/photos\/perspective\/\d+\/$/.test(p.flickr_page) && p.flickr_page.includes(p.flickr_id), p.file + ' Flickr page ' + p.flickr_page);
  ok({ 'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/', 'CC BY-SA 2.0': 'https://creativecommons.org/licenses/by-sa/2.0/' }[p.license] === p.license_url, p.file + ' licence ' + p.license);
  const f = 'photos/' + p.file; ok(fs.existsSync(f), f + ' exists');
  if (fs.existsSync(f)) { const s = fs.statSync(f).size; ok(s > 20000 && s < 220000, f + ' size ' + s); const w = jpegW(f); ok(w >= 800 && w <= 1080, f + ' width ' + w); }
  for (const d of ['dist/photos/', 'dist/app/photos/']) ok(fs.existsSync(d + p.file) && fs.statSync(d + p.file).size === fs.statSync(f).size, d + p.file + ' copied');
  ok(sw.includes(`'photos/${p.file}'`), 'sw precaches ' + p.file);
  ok(md.includes(p.file) && md.includes(p.flickr_page) && md.includes(p.license), 'SOURCES.md lists ' + p.file);
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  const go = async h => { await p.goto('about:blank'); await p.goto(U + h); await sl(600); };
  const rect = s => p.$eval(s, e => { const r = e.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY }; });
  const st = (box, cap) => p.evaluate((a, c) => ({ np: document.getElementById(a).classList.contains('np'), cap: document.getElementById(c).textContent, bg: getComputedStyle(document.getElementById(a)).getPropertyValue('--np') }), box, cap);
  // the page's list matches sources.json, in order
  await go('home'); await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));
  await go('');
  const P = await p.evaluate(() => PHOTOS);
  ok(JSON.stringify(P.map(x => x.f)) === JSON.stringify(photos.map(x => 'photos/' + x.file)) && P.every(x => x.cap === CREDIT), 'PHOTOS matches sources.json');
  // home: the day's photo, its credit, above the study/play/library list
  const day = await p.evaluate(() => dayNo()), want = photos[((day % photos.length) + photos.length) % photos.length];
  let s = await st('hband', 'hnpc');
  ok(s.np && s.cap === CREDIT && s.bg.includes('photos/' + want.file), 'home shows the day\'s photo: ' + JSON.stringify(s));
  ok((await rect('#hband')).bottom <= (await rect('.three')).top + 1, 'home photo ends above the study/play/library list');
  ok(await p.evaluate(() => npOf(dayNo()).f !== npOf(dayNo() + 1).f && npOf(dayNo()).f === npOf(dayNo() + PHOTOS.length).f), 'a new photo each day, back round after the list');
  // a photo that does not load: no photo, no credit
  await p.evaluate(() => npShow(document.getElementById('hband'), document.getElementById('hnpc'), { f: 'photos/missing.jpg', cap: 'Nowhere' })); await sl(400);
  s = await st('hband', 'hnpc'); ok(!s.np && s.cap === '', 'a missing photo leaves plain text: ' + JSON.stringify(s));
  // the opening screen: the same day's photo, with the static lowercase credit link
  await p.evaluate(() => localStorage.removeItem('tp-open-at')); await go('home');
  ok(await p.evaluate(w => document.getElementById('openscreen').querySelector('.photo').style.backgroundImage.includes(w), 'photos/' + want.file), 'opening screen shows the day\'s photo');
  ok(await p.$eval('#openscreen .cr', e => e.textContent) === CREDIT, 'opening screen credit line');
  await p.click('#openscreen'); await sl(200); await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));
  // play-out: nothing while playing; at the end, a photo behind the closing line, under the board
  await go('po-close');
  s = await st('qendnp', 'qnpc'); ok(!s.np && !s.cap, 'no photo during a play-out');
  await p.evaluate(() => qend(true, 'Won.')); await sl(600);
  s = await st('qendnp', 'qnpc'); ok(s.np && s.cap === CREDIT, 'play-out end shows a photo: ' + JSON.stringify(s));
  ok((await rect('#qendnp')).top >= (await rect('#qb')).bottom, 'play-out photo is under the board');
  ok(await p.$eval('#qsay', e => e.textContent) === 'Won.', 'closing line on the photo');
  await p.click('#qn'); await sl(400); s = await st('qendnp', 'qnpc'); ok(!s.np && !s.cap, 'the next play-out starts without a photo');
  // a set: nothing while solving; at the end, a photo behind "That's the set."
  await go('kp-square');
  s = await st('fendnp', 'fnpc'); ok(!s.np && !s.cap, 'no photo during a set');
  await p.evaluate(() => fend()); await sl(600);
  s = await st('fendnp', 'fnpc'); ok(s.np && s.cap === CREDIT, 'set end shows a photo: ' + JSON.stringify(s));
  ok((await rect('#fendnp')).top >= (await rect('#fb')).bottom, 'set photo is under the board');
  // "again" sits in the "···" sheet now
  await p.click('#fmore'); await sl(20); await p.click('#fa'); await sl(400); s = await st('fendnp', 'fnpc'); ok(!s.np, 'again: the photo goes');
  // the credit links to the source list, which names every photo's Flickr page and licence
  await go('');
  ok(await p.$eval('#hnpc', e => e.tagName === 'A' && e.getAttribute('href') === 'photos/sources.html'), 'credit links to photos/sources.html');
  for (const d of ['dist/photos/', 'dist/app/photos/']) { const h = fs.existsSync(d + 'sources.html') ? fs.readFileSync(d + 'sources.html', 'utf8') : '';
    ok(photos.every(x => h.includes(x.flickr_page) && h.includes(x.license_url)), d + 'sources.html lists every photo'); ok(fs.existsSync(d + 'SOURCES.md'), d + 'SOURCES.md'); }
  ok(sw.includes("'photos/sources.html'"), 'sw precaches sources.html');
  await p.click('#hnpc'); await sl(400); ok(/Photo sources/.test(await p.title()), 'tapping the credit opens the sources page');
  ok(!errs.length, errs.join('; '));
  await b.close(); console.log(fails ? fails + ' photo checks failed' : 'photos: all checks passed'); process.exit(fails ? 1 : 0);
})();
