// node scripts/build.js  → writes dist/*.html (single self-contained files); creates dist/ if missing, works from any folder
const fs=require('fs'),path=require('path');process.chdir(path.join(__dirname,'..'));fs.mkdirSync('dist',{recursive:true});const r=f=>fs.readFileSync(f,'utf8');
const zen=r('src/zen.html').replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*DATA*/',()=>r('src/data.js')).replace('/*ZEN*/',()=>r('src/zen-data.js')).replace('/*FINISH*/',()=>r('src/finish-data.js')).replace('/*TACTICS*/',()=>r('src/tactics-data.js')).replace('/*QP*/',()=>r('src/qp-data.js')).replace('/*RM*/',()=>r('src/rm-data.js')).replace('/*CONV*/',()=>r('src/conv-data.js')).replace('/*SF*/',()=>r('vendor/stockfish/stockfish.asm.js'));
fs.writeFileSync('dist/two-pictures.html',zen);
const full=r('src/full-lessons.html').replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*DATA*/',()=>r('src/data.js'));
fs.writeFileSync('dist/full-lessons.html',full);
const om=r('src/omap.html').replace('/*CHESS*/',()=>r('src/chess.js')).replace('/*OMAP*/',()=>r('analysis/omap.json').replace(/</g,'\\u003c'));
fs.writeFileSync('dist/opening-map.html',om);console.log('built 3 pages');
