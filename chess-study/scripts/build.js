// node scripts/build.js  → writes dist/*.html (single self-contained files) and dist/app/ (the same page as an installable,
// offline web app: index.html, manifest, service worker, icons, licenses); creates dist/ if missing, works from any folder.
// Pieces: the cburnett set (vendor/cburnett, GPLv2+), inlined once per page as SVG <symbol>s (#p-wK … #p-bP) and drawn with <use>.
// dist/app/ is what GitHub Pages publishes at /two-pictures/ (see ../.github/workflows/pages.yml).
const fs=require('fs'),path=require('path'),crypto=require('crypto');process.chdir(path.join(__dirname,'..'));fs.mkdirSync('dist/app/icons',{recursive:true});fs.mkdirSync('dist/app/licenses',{recursive:true});const r=f=>fs.readFileSync(f,'utf8');
const pieces='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+['w','b'].flatMap(c=>['K','Q','R','B','N','P'].map(p=>{
  const s=r(`vendor/cburnett/${c}${p}.svg`).trim();const body=s.replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'');
  if(/<script|href=|on\w+=/i.test(body))throw new Error('unexpected content in '+c+p);return `<symbol id="p-${c}${p}" viewBox="0 0 45 45">${body}</symbol>`;})).join('')+'</defs></svg>';
// Dupont Circle photos by Elvert Barnes (photos/, see photos/SOURCES.md): the page gets their file names and the credit
// line; the files sit next to the page in photos/ (dist/photos/ and dist/app/photos/), the service worker precaches them for
// offline use, and the list with each photo's Flickr page and licence goes with the app's licences.
const PJ=JSON.parse(r('photos/sources.json')),PH=PJ.photos,photos='const PHOTOS='+JSON.stringify(PH.map(p=>({f:'photos/'+p.file,cap:PJ.credit})))+';';
// the credit line links to photos/sources.html: the same list as SOURCES.md as a page (a .md file is often downloaded on a phone, not shown)
const e=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const srcPage='<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Photo sources</title><style>:root{color-scheme:light dark;--bg:light-dark(#f3f3ef,#121513);--ink:light-dark(#1d221f,#e6ebe7);--mute:light-dark(#6f7872,#8d9891);--faint:light-dark(#c9cec9,#38423c);--acc:light-dark(#3f6b4c,#8fc7a0)}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Figtree,system-ui,sans-serif}main{max-width:720px;margin:0 auto;padding:22px 18px 48px}h1{font-size:28px;margin:8px 0}p{color:var(--mute)}a{color:var(--acc)}li{padding:10px 0;border-bottom:1px solid var(--faint);list-style:none}ul{padding:0}small{color:var(--mute)}</style></head><body><main><p><a href="../">← Two Pictures</a></p><h1>Photo sources</h1>'+
 '<p>Photos of the chess tables at Dupont Circle, Washington, DC, by Elvert Barnes, from Flickr. In the app each is credited as “'+e(PJ.credit)+'”. Each keeps its Flickr licence, listed below. They are resized to 1080 px wide and recompressed, with no other changes.</p><ul>'+
 PH.map(p=>`<li>${e(p.title)}<br><small>${e(p.file)} · <a href="${e(p.license_url)}">${e(p.license)}</a> · <a href="${e(p.flickr_page)}">Flickr page</a></small></li>`).join('')+'</ul></main></body></html>';
for(const d of ['dist/photos','dist/app/photos']){fs.mkdirSync(d,{recursive:true});for(const p of PH)fs.copyFileSync('photos/'+p.file,d+'/'+p.file);fs.copyFileSync('photos/SOURCES.md',d+'/SOURCES.md');fs.writeFileSync(d+'/sources.html',srcPage);}
const omap=()=>r('analysis/omap.json').replace(/</g,'\\u003c');
const zen=r('src/zen.html').replace('<!--PIECES-->',()=>pieces).replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*COACH*/',()=>r('src/coach-engine.js')).replace('/*VOICE*/',()=>JSON.stringify(r('design/coach-voice.md')).replace(/</g,'\\u003c')).replace('/*DATA*/',()=>r('src/data.js')).replace('/*ZEN*/',()=>r('src/zen-data.js')).replace('/*FINISH*/',()=>r('src/finish-data.js')).replace('/*TACTICS*/',()=>r('src/tactics-data.js')).replace('/*QP*/',()=>r('src/qp-data.js')).replace('/*RM*/',()=>r('src/rm-data.js')).replace('/*CONV*/',()=>r('src/conv-data.js')).replace('/*KP*/',()=>r('src/kp-data.js')).replace('/*PHOTOS*/',()=>photos).replace('/*OMAP*/',omap).replace('/*SF*/',()=>r('vendor/stockfish/stockfish.asm.js')).replace('/*IMBTAG*/',()=>r('src/imb-tags.js')).replace('/*OPENTEXT*/',()=>r('src/open-text.js'));
if(/<!--PIECES-->|\/\*(CHESS|COACH|VOICE|DATA|ZEN|FINISH|TACTICS|QP|RM|CONV|KP|PHOTOS|OMAP|SF|IMBTAG|OPENTEXT)\*\//.test(zen))throw new Error('a placeholder was not filled');
fs.writeFileSync('dist/two-pictures.html',zen.replace('<!--PWA-->',''));
// the installable app: manifest + home-screen tags, and the service worker (registered on https and localhost only)
const pwa='<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Two Pictures"><meta name="apple-mobile-web-app-status-bar-style" content="default">'+
  "<script>if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));</script>";
// Maia: the engine, onnxruntime-web (wasm backend) and the nine models sit next to the page. The service worker precaches the
// engine, the runtime and the 1900 model only (the default); each other model is cached the first time it is selected.
const MODELS=fs.readdirSync('models').filter(f=>/^maia-\d{4}\.onnx$/.test(f)).sort().map(f=>'models/'+f);
const MAIA=['maia-engine.js','ort/ort.wasm.min.js','ort/ort-wasm-simd-threaded.mjs','ort/ort-wasm-simd-threaded.wasm','models/maia-1900.onnx'];
const app=zen.replace('<!--PWA-->',()=>pwa),ver=crypto.createHash('sha256').update(app).update(r('src/maia-engine.js')).digest('hex').slice(0,12);
fs.writeFileSync('dist/app/index.html',app);fs.writeFileSync('dist/app/sw.js',r('pwa/sw.js').replace('/*VERSION*/',ver).replace('/*PHOTOS*/',[...PH.map(p=>`'photos/${p.file}'`),"'photos/sources.html'"].join(', ')).replace('/*MAIA*/',MAIA.map(f=>`'${f}'`).join(', ')));fs.copyFileSync('pwa/manifest.webmanifest','dist/app/manifest.webmanifest');fs.copyFileSync('src/coach-engine.js','dist/app/coach-engine.js');fs.copyFileSync('design/coach-voice.md','dist/app/coach-voice.md');
for(const d of ['dist/app/ort','dist/app/models'])fs.mkdirSync(d,{recursive:true});fs.copyFileSync('src/maia-engine.js','dist/app/maia-engine.js');
for(const f of MAIA.slice(1,4))fs.copyFileSync('vendor/onnxruntime-web/'+f.slice(4),'dist/app/'+f);for(const f of MODELS)fs.copyFileSync(f,'dist/app/'+f);fs.copyFileSync('models/SOURCES.md','dist/app/models/SOURCES.md');
for(const f of fs.readdirSync('pwa/icons'))fs.copyFileSync('pwa/icons/'+f,'dist/app/icons/'+f);
fs.copyFileSync('vendor/stockfish/Copying.txt','dist/app/licenses/stockfish-COPYING.txt');fs.copyFileSync('vendor/stockfish/AUTHORS','dist/app/licenses/stockfish-AUTHORS.txt');
fs.copyFileSync('photos/SOURCES.md','dist/app/licenses/photos-SOURCES.md');fs.copyFileSync('vendor/cburnett/COPYING-GPLv2.txt','dist/app/licenses/cburnett-COPYING-GPLv2.txt');fs.copyFileSync('vendor/cburnett/README.md','dist/app/licenses/cburnett-README.md');
const full=r('src/full-lessons.html').replace('<!--PIECES-->',()=>pieces).replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*DATA*/',()=>r('src/data.js'));
fs.writeFileSync('dist/full-lessons.html',full);
const om=r('src/omap.html').replace('<!--PIECES-->',()=>pieces).replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*OMAP*/',omap);
fs.writeFileSync('dist/opening-map.html',om);console.log('built 3 pages and dist/app (version '+ver+')');
