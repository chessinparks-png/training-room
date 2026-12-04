const fs=require('fs');const rows=require('../analysis/omap_rows.json');
const pct=a=>a.length?Math.round(a.reduce((s,r)=>s+(r.sc==='W'?1:r.sc==='D'?.5:0),0)/a.length*100):null;
const wdl=a=>['W','D','L'].map(k=>a.filter(r=>r.sc===k).length);
const group=(a,f)=>{const o={};a.forEach(r=>{const k=f(r);if(k)(o[k]=o[k]||[]).push(r)});return Object.entries(o).sort((x,y)=>y[1].length-x[1].length);};
const by=group(rows,r=>r.me+'|'+r.fam).filter(([k,a])=>a.length>=25);
const ops=by.map(([k,a])=>{const [me,fam]=k.split('|');const e=a.filter(r=>r.eg);
 const sts=group(a,r=>r.st).filter(([n,v])=>v.length>=3).map(([n,v])=>({n,c:v.length,s:pct(v),wdl:wdl(v)}));
 const egs=group(e,r=>r.eg.type).map(([n,v])=>({n,c:v.length,s:pct(v),wdl:wdl(v)}));
 const top=sts[0]&&a.filter(r=>r.st===sts[0].n);const ex1=top&&top[top.length-1];
 const egTop=egs[0]&&e.filter(r=>r.eg.type===egs[0].n&&r.sc==='L');const ex2=egTop&&egTop[egTop.length-1];
 return {me,fam,n:a.length,s:pct(a),wdl:wdl(a),eN:e.length,eS:pct(e),time:e.filter(r=>r.sc==='L'&&r.time).length,sts,egs,
  ex1:ex1&&{fen:ex1.stFen,link:ex1.link,opp:ex1.opp,date:ex1.date,sc:ex1.sc,st:ex1.st},
  ex2:ex2&&{fen:ex2.eg.fen,link:ex2.link,opp:ex2.opp,date:ex2.date,type:ex2.eg.type,mat:ex2.eg.mat}};});
const all=rows,e=rows.filter(r=>r.eg);
fs.writeFileSync('analysis/omap.json',JSON.stringify({total:all.length,s:pct(all),eN:e.length,eS:pct(e),ops}));
console.log(ops.length,JSON.stringify(ops[0]).slice(0,600));
