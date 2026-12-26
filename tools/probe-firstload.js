// First visit with an empty cache on a throttled line: what loads when, and is the closed chat button fully visible?
// node probe-firstload.js <url> [Mbit/s]
const {chromium}=require('playwright');const [url,mbit='8']=process.argv.slice(2);
(async()=>{const b=await chromium.launch({args:process.env.CHROME_ARGS?[process.env.CHROME_ARGS]:[],executablePath:process.env.PW_CHROME||undefined});
  const ctx=await b.newContext({viewport:{width:1280,height:900},deviceScaleFactor:2});const p=await ctx.newPage();
  const c=await ctx.newCDPSession(p);await c.send('Network.enable');await c.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:+mbit*125000,uploadThroughput:250000});
  const t0=Date.now(),res=[];p.on('requestfinished',async r=>{const t=Date.now()-t0;try{const s=await r.sizes();res.push([t,Math.round(s.responseBodySize/1024),r.url().replace(url,'').slice(-60)])}catch(e){}});
  await p.goto(url,{waitUntil:'commit'});let last='';
  for(let i=0;i<100;i++){await p.waitForTimeout(150);
    const f=p.frames().find(x=>/chat\/desktop/.test(x.url()));let s='no frame';
    try{const h=await p.evaluate(()=>{const r=document.querySelector('#comp-kh08gc5c').getBoundingClientRect();return [r.width,r.height].map(x=>Math.round(x))});
      const q=f&&await f.evaluate(()=>{const e=document.querySelector('[data-hook=minimized-chat]');if(!e)return null;const r=e.getBoundingClientRect();return [r.right,r.bottom].map(x=>Math.round(x)).concat(document.fonts.status,getComputedStyle(document.querySelector('[data-hook=input-wrapper]')).display)});
      s='frame '+h+' button right,bottom '+q;}catch(e){}
    if(s!==last){console.log(Date.now()-t0,'ms',s);last=s}}
  res.sort((a,b)=>a[0]-b[0]);console.log('requests',res.length,'total KB',res.reduce((n,r)=>n+r[1],0));console.log(res.filter(r=>r[1]>100||/woff|html|\.js|impress/.test(r[2])).map(r=>r.join('  ')).join('\n'));
  await b.close();})();
