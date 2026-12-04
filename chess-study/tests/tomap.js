const puppeteer=require('puppeteer');const sl=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await puppeteer.launch({args:['--no-sandbox']});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.setViewport({width:390,height:844,deviceScaleFactor:2});await p.goto('file://'+process.cwd()+'/dist/opening-map.html');await sl(400);await p.screenshot({path:'analysis/o-list.png',fullPage:true});
await p.click('#tb');await sl(100);const n=await p.$$eval('.op',e=>e.length);
for(let i=0;i<14;i++){await p.goto('file://'+process.cwd()+'/dist/opening-map.html#op'+i);await sl(150);const t=await p.$eval('#detail',e=>e.innerText.length);if(t<100)errs.push('op'+i+' empty');}
await p.goto('file://'+process.cwd()+'/dist/opening-map.html#op0');await sl(200);await p.screenshot({path:'analysis/o-d0.png',fullPage:true});
const w=await p.evaluate(()=>document.documentElement.scrollWidth);console.log("black ops",n,"w",w,errs);await b.close();if(errs.length||w>390)process.exitCode=1;})();
