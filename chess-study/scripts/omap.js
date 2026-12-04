const fs=require('fs');const {Game}=require('../src/chess.js');
const files=[['data/games-white.pgn','w'],['data/games-black.pgn','b']];
const val={P:1,N:3,B:3,R:5,Q:9};const seen=new Set();const rows=[];
function fam(url){const parts=(url||'').split('/').pop().split('-');const out=[];for(const p of parts){if(/^\d/.test(p))break;out.push(p);if(/^(Opening|Defense|Game|Gambit|Attack|System)$/.test(p))break;}return out.join(' ')||'Unknown';}
function structure(G){const b=G.b;const at=(f,r)=>b[(8-r)*8+'abcdefgh'.indexOf(f)];
 const has=(p,f)=>{for(let r=2;r<=7;r++)if(at(f,r)===p)return true;return false;};
 const iso=(p,f)=>has(p,f)&&!has(p,String.fromCharCode(f.charCodeAt(0)-1))&&!has(p,String.fromCharCode(f.charCodeAt(0)+1));
 if(iso('P','d')||iso('p','d'))return 'Isolated d-pawn';
 for(const f of 'cdef')for(let r=3;r<=6;r++){if(at(f,r)==='P'&&at(f,r+1)==='p'&&(r===4||r===5)){ if((f==='d'&&r===5)||(f==='e'&&r===5)||(f==='d'&&r===4&&at('e',5)==='P')||(f==='e'&&r===4&&at('d',5)==='P'))return 'Locked center';}}
 const c=['d','e'].reduce((n,f)=>n+(has('P',f)?1:0)+(has('p',f)?1:0),0);
 if(c<=1)return 'Open center';
 if(has('P','d')&&has('p','d')&&at('d',4)==='P'&&at('d',5)==='p')return 'd4–d5 standoff';
 return 'Fluid center';}
function egType(G){const pcs=G.b.filter(Boolean).map(p=>p.toUpperCase()).filter(p=>!'KP'.includes(p)).sort().join('');
 if(!pcs)return 'Pawn endings';if(/^R+$/.test(pcs))return 'Rook endings';if(/^[BN]+$/.test(pcs))return 'Minor-piece endings';if(/Q/.test(pcs))return 'Queen endings';if(/R/.test(pcs))return 'Rook + minor endings';return 'Other endings';}
for(const [fn,me] of files)for(const g of fs.readFileSync(fn,'utf8').split(/\n(?=\[Event )/)){
 const h={};for(const m of g.matchAll(/\[(\w+) "([^"]*)"\]/g))h[m[1]]=m[2];if(!h.Link||seen.has(h.Link))continue;seen.add(h.Link);
 const sc=h.Result==='1/2-1/2'?'D':((h.Result==='1-0')===(me==='w')?'W':'L');
 const body=g.replace(/\[[^\]]*\]/g,'').replace(/\{[^}]*\}/g,'').replace(/\d+\.(\.\.)?/g,' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/,'');
 const G=new Game();let ply=0,st=null,stFen=null,run=0,eg=null;
 for(const t of body.split(/\s+/).filter(Boolean)){if(!G.move(t))break;ply++;
  if(ply===30){st=structure(G);stFen=G.fen();}
  const pcs=G.b.filter(Boolean);const non=w=>pcs.filter(p=>(p===p.toUpperCase())===w&&!'KPkp'.includes(p)).length;
  const isEg=(!pcs.some(p=>'Qq'.includes(p))&&non(true)<=2&&non(false)<=2)||(non(true)<=1&&non(false)<=1);
  run=isEg?run+1:0;if(run===3&&!eg){let m=0;for(const p of pcs){const v=val[p.toUpperCase()]||0;m+=((p===p.toUpperCase())===(me==='w')?v:-v);}eg={type:egType(G),mat:m,fen:G.fen(),ply};}}
 rows.push({me,sc,fam:fam(h.ECOUrl),st,stFen,eg,link:h.Link,opp:me==='w'?h.Black:h.White,date:h.Date,time:/on time/.test(h.Termination||''),plies:ply});}
fs.writeFileSync('analysis/omap_rows.json',JSON.stringify(rows));
const by={};for(const r of rows){const k=r.me+'|'+r.fam;(by[k]=by[k]||[]).push(r);}
const pct=a=>a.length?Math.round(a.reduce((s,r)=>s+(r.sc==='W'?1:r.sc==='D'?.5:0),0)/a.length*100):null;
for(const [k,a] of Object.entries(by).sort((x,y)=>y[1].length-x[1].length).slice(0,14)){const e=a.filter(r=>r.eg);const t={};e.forEach(r=>{(t[r.eg.type]=t[r.eg.type]||[]).push(r)});const s={};a.filter(r=>r.st).forEach(r=>{(s[r.st]=s[r.st]||[]).push(r)});
 console.log(a.length,pct(a)+'%',k,'| eg',e.length,pct(e)+'%','|',Object.entries(t).sort((x,y)=>y[1].length-x[1].length).map(([n,v])=>n.split(' ')[0]+':'+v.length+'/'+pct(v)+'%').join(' '),'| st',Object.entries(s).sort((x,y)=>y[1].length-x[1].length).slice(0,3).map(([n,v])=>n+':'+v.length+'/'+pct(v)+'%').join(' '));}
