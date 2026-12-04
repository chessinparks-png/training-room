const fs=require('fs');const {Game}=require('../src/chess.js');
const files=[['data/games-white.pgn','w'],['data/games-black.pgn','b']];
const val={P:1,N:3,B:3,R:5,Q:9};const seen=new Set();const all={W:0,D:0,L:0};const eg={};const egAll={W:0,D:0,L:0,n:0,time:0};
for(const [fn,me] of files){for(const g of fs.readFileSync(fn,'utf8').split(/\n(?=\[Event )/)){
 const h={};for(const m of g.matchAll(/\[(\w+) "([^"]*)"\]/g))h[m[1]]=m[2];if(!h.Link||seen.has(h.Link))continue;seen.add(h.Link);
 const sc=h.Result==='1/2-1/2'?'D':((h.Result==='1-0')===(me==='w')?'W':'L');all[sc]++;
 const body=g.replace(/\[[^\]]*\]/g,'').replace(/\{[^}]*\}/g,'').replace(/\d+\.(\.\.)?/g,' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/,'');
 const G=new Game();let run=0,hit=null;
 for(const t of body.split(/\s+/).filter(Boolean)){if(!G.move(t))break;
  const pcs=G.b.filter(Boolean);const nonP=c=>pcs.filter(p=>(p===p.toUpperCase())===(c==='w')&&!'KPkp'.includes(p)).length;
  const isEg=!pcs.some(p=>'Qq'.includes(p))&&nonP('w')<=2&&nonP('b')<=2;
  run=isEg?run+1:0;if(run===3&&!hit){let m=0;for(const p of pcs){const v=val[p.toUpperCase()]||0;m+=((p===p.toUpperCase())===(me==='w')?v:-v);}hit=m;}}
 if(hit===null)continue;egAll.n++;egAll[sc]++;if(sc==='L'&&/on time/.test(h.Termination))egAll.time++;
 const k=hit>=1?'up':hit<=-1?'down':'even';eg[k]=eg[k]||{W:0,D:0,L:0};eg[k][sc]++;}}
const pct=o=>((o.W+o.D/2)/(o.W+o.D+o.L)*100).toFixed(0)+'%';
console.log('all',all,pct(all));console.log('endgames',egAll,pct(egAll));for(const k in eg)console.log(k,eg[k],pct(eg[k]));
