// node scripts/build.js  → writes dist/*.html (single self-contained files) and dist/app/ (the same page as an installable,
// offline web app: index.html, manifest, service worker, icons, licenses); creates dist/ if missing, works from any folder.
// Pieces: the cburnett set (vendor/cburnett, GPLv2+), inlined once per page as SVG <symbol>s (#p-wK … #p-bP) and drawn with <use>.
// dist/app/ is what GitHub Pages publishes at /two-pictures/ (see ../.github/workflows/pages.yml).
const fs=require('fs'),path=require('path'),crypto=require('crypto');process.chdir(path.join(__dirname,'..'));fs.mkdirSync('dist/app/icons',{recursive:true});fs.mkdirSync('dist/app/licenses',{recursive:true});const r=f=>fs.readFileSync(f,'utf8');
const pieces='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+['w','b'].flatMap(c=>['K','Q','R','B','N','P'].map(p=>{
  const s=r(`vendor/cburnett/${c}${p}.svg`).trim();const body=s.replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'');
  if(/<script|href=|on\w+=/i.test(body))throw new Error('unexpected content in '+c+p);return `<symbol id="p-${c}${p}" viewBox="0 0 45 45">${body}</symbol>`;})).join('')+'</defs></svg>';
const omap=()=>r('analysis/omap.json').replace(/</g,'\\u003c');
const zen=r('src/zen.html').replace('<!--PIECES-->',()=>pieces).replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*DATA*/',()=>r('src/data.js')).replace('/*ZEN*/',()=>r('src/zen-data.js')).replace('/*FINISH*/',()=>r('src/finish-data.js')).replace('/*TACTICS*/',()=>r('src/tactics-data.js')).replace('/*QP*/',()=>r('src/qp-data.js')).replace('/*RM*/',()=>r('src/rm-data.js')).replace('/*CONV*/',()=>r('src/conv-data.js')).replace('/*KP*/',()=>r('src/kp-data.js')).replace('/*OMAP*/',omap).replace('/*SF*/',()=>r('vendor/stockfish/stockfish.asm.js'));
if(/<!--PIECES-->|\/\*(CHESS|DATA|ZEN|FINISH|TACTICS|QP|RM|CONV|KP|OMAP|SF)\*\//.test(zen))throw new Error('a placeholder was not filled');
fs.writeFileSync('dist/two-pictures.html',zen.replace('<!--PWA-->',''));
// the installable app: manifest + home-screen tags, and the service worker (registered on https and localhost only)
const pwa='<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Two Pictures"><meta name="apple-mobile-web-app-status-bar-style" content="default">'+
  "<script>if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));</script>";
const app=zen.replace('<!--PWA-->',()=>pwa),ver=crypto.createHash('sha256').update(app).digest('hex').slice(0,12);
fs.writeFileSync('dist/app/index.html',app);fs.writeFileSync('dist/app/sw.js',r('pwa/sw.js').replace('/*VERSION*/',ver));fs.copyFileSync('pwa/manifest.webmanifest','dist/app/manifest.webmanifest');
for(const f of fs.readdirSync('pwa/icons'))fs.copyFileSync('pwa/icons/'+f,'dist/app/icons/'+f);
fs.copyFileSync('vendor/stockfish/Copying.txt','dist/app/licenses/stockfish-COPYING.txt');fs.copyFileSync('vendor/stockfish/AUTHORS','dist/app/licenses/stockfish-AUTHORS.txt');
fs.copyFileSync('vendor/cburnett/COPYING-GPLv2.txt','dist/app/licenses/cburnett-COPYING-GPLv2.txt');fs.copyFileSync('vendor/cburnett/README.md','dist/app/licenses/cburnett-README.md');
const full=r('src/full-lessons.html').replace('<!--PIECES-->',()=>pieces).replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*DATA*/',()=>r('src/data.js'));
fs.writeFileSync('dist/full-lessons.html',full);
const om=r('src/omap.html').replace('<!--PIECES-->',()=>pieces).replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*OMAP*/',omap);
fs.writeFileSync('dist/opening-map.html',om);console.log('built 3 pages and dist/app (version '+ver+')');
