const fs=require('fs');const {Game}=require('../src/chess.js');
const files=[['data/games-white.pgn','w'],['data/games-black.pgn','b']];
const seen=new Set();const res=[];let total=0,bad=0;
function passed(b,i,white){const f=i&7,r=8-(i>>3);for(let j=0;j<64;j++){const p=b[j];if(p!==(white?'p':'P'))continue;const ff=j&7,rr=8-(j>>3);if(Math.abs(ff-f)<=1&&(white?rr>r:rr<r))return false;}return true;}
for(const [fn,me] of files){const txt=fs.readFileSync(fn,'utf8');
 for(const g of txt.split(/\n(?=\[Event )/)){
  const h={};for(const m of g.matchAll(/\[(\w+) "([^"]*)"\]/g))h[m[1]]=m[2];
  if(!h.Link||seen.has(h.Link))continue;seen.add(h.Link);total++;
  let body=g.replace(/\[[^\]]*\]/g,'').replace(/\{[^}]*\}/g,'').replace(/\([^)]*\)/g,'').replace(/\d+\.(\.\.)?/g,' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/,'');
  const toks=body.split(/\s+/).filter(Boolean);
  const G=new Game();let found=null,ok=true,ply=0;
  const sig=()=>{const pcs=G.b.filter(Boolean).join('');const non=new Set(pcs.toUpperCase().replace(/[KP]/g,''));return (non.size&&[...non].every(c=>c==='R'))?pcs.replace(/[^Rr]/g,'').split('').sort().join(''):null;};
  const hist=[];
  for(const t of toks){if(!G.move(t)){ok=false;break;}ply++;hist.push({s:sig(),fen:G.fen(),ply});}
  for(let k=0;k<hist.length;k++){const a=hist[k];if(!a.s)continue;if(a.s!=='Rr'&&a.s!=='RRrr')continue;const n1=hist[k+1],n2=hist[k+2];
    if((!n1||n1.s===a.s)&&(!n2||n2.s===a.s||!n2.s===false)){found={fen:a.fen,ply:a.ply,sig:a.s,left:hist.length-a.ply};break;}}
  if(!ok){bad++;}
  if(!found)continue;
  const res_=h.Result;const sc=res_==='1/2-1/2'?'D':((res_==='1-0')===(me==='w')?'W':'L');
  const G2=new Game(found.fen);const b=G2.b;const myW=me==='w';
  const cnt=(c)=>b.filter(x=>x===c).length;
  const mr=cnt(myW?'R':'r'),mp=cnt(myW?'P':'p'),or=cnt(myW?'r':'R'),op=cnt(myW?'p':'P');
  let myPass=[],opPass=[],files_={me:new Set(),op:new Set()};
  for(let i=0;i<64;i++){const p=b[i];if(!p||p.toUpperCase()!=='P')continue;const w=p==='P';const mine=w===myW;(mine?files_.me:files_.op).add(i&7);if(passed(b,i,w))(mine?myPass:opPass).push('abcdefgh'[i&7]+(8-(i>>3)));}
  const fin=hist.length?hist[hist.length-1]:null;res.push({sig:found.sig,left:found.left,reachedSingle:hist.some(z=>z.s==='Rr'),link:h.Link,me,sc,tc:h.TimeControl,term:h.Termination,fen:found.fen,ply:found.ply,end:h.CurrentPosition,mr,mp,or,op,myPass,opPass,myFiles:[...files_.me].sort(),opFiles:[...files_.op].sort(),elo:h[me==='w'?'WhiteElo':'BlackElo'],oelo:h[me==='w'?'BlackElo':'WhiteElo']});
 }}
fs.writeFileSync('analysis/rook_endings.json',JSON.stringify(res,null,1));
console.log('games',total,'parse fails',bad,'reached rook ending',res.length);
