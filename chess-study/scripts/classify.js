const r=require('../analysis/rook_endings.json');
function cat(x){
 const all=[...x.myFiles,...x.opFiles];const tot=x.mp+x.op;
 if(x.mr!==1||x.or!==1) return x.mr===2&&x.or===2?'Double rooks':'Unequal rooks';
 if(tot<=1) return 'Rook + 1 pawn vs rook (or less)';
 const span=Math.max(...all)-Math.min(...all);
 if(span<=3 && x.myPass.length+x.opPass.length===0) return 'All pawns on one wing, no passers';
 const hasRP=(a)=>a.some(s=>s[0]==='a'||s[0]==='h'||s[0]==='b'||s[0]==='g');
 if(x.opPass.length&&!x.myPass.length) return hasRP(x.opPass)?'Opponent has outside/edge passer':'Opponent has central passer';
 if(x.myPass.length&&!x.opPass.length) return hasRP(x.myPass)?'You have outside/edge passer':'You have central passer';
 if(x.myPass.length&&x.opPass.length) return 'Both sides have passers (race)';
 return 'Pawns on both wings, no passers';
}
const g={};
for(const x of r){const c=cat(x);const bal=x.mp-x.op;const k=c;g[k]=g[k]||{W:0,D:0,L:0,up:0,eq:0,dn:0,time:0,ex:[]};const o=g[k];o[x.sc]++;o[bal>0?'up':bal<0?'dn':'eq']++;if(/on time/.test(x.term)&&x.sc==='L')o.time++;o.ex.push(x);x.cat=c;}
for(const [k,o] of Object.entries(g).sort((a,b)=>(b[1].W+b[1].D+b[1].L)-(a[1].W+a[1].D+a[1].L)))console.log(String(o.W+o.D+o.L).padStart(3),k.padEnd(40),`W${o.W} D${o.D} L${o.L}  | you up ${o.up} even ${o.eq} down ${o.dn} | time losses ${o.time}`);
// score when even/up
let s={up:[0,0,0],eq:[0,0,0],dn:[0,0,0]};for(const x of r){const b=x.mp-x.op;s[b>0?'up':b<0?'dn':'eq']['WDL'.indexOf(x.sc)]++;}console.log(s);
require('fs').writeFileSync('analysis/classified.json',JSON.stringify(r));
