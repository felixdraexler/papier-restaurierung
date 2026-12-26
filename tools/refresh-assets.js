// Re-downloads every Wix image exactly as Chrome receives it on the live Wix site (all device profiles) and
// overwrites the matching file in docs/assets when the bytes differ. Wix re-encodes images over time.
// node refresh-assets.js   (CHROME_ARGS may map the domain to Wix while DNS already points elsewhere)
const {chromium,devices}=require('playwright');const fs=require('fs'),crypto=require('crypto'),path=require('path');
const docs=path.join(__dirname,'..','docs','assets'),cache=process.env.HOME+'/data/papier-restaurierung/cache';
const profiles=[{viewport:{width:1280,height:900}},{viewport:{width:1280,height:900},deviceScaleFactor:2},devices['Galaxy Tab S4'],devices['iPhone 13']];
(async()=>{const b=await chromium.launch({args:process.env.CHROME_ARGS?[process.env.CHROME_ARGS]:[],executablePath:process.env.PW_CHROME||undefined});
  const bodies=new Map();
  for(const o of profiles){const ctx=await b.newContext(o);
    ctx.on('response',async r=>{const u=r.url();if(!/^https:\/\/static\.wixstatic\.com\/media\//.test(u)||r.status()!==200)return;try{bodies.set(decodeURIComponent(u),[await r.body(),r.headers()['content-type']||'']);}catch(e){}});
    for(const p of ['','impressum','agb','datenschutz']){const pg=await ctx.newPage();await pg.goto('https://www.papier-restaurierung.at/'+p,{waitUntil:'load'});await pg.waitForTimeout(2000);
      const h=await pg.evaluate(()=>document.body.scrollHeight);for(let y=0;y<h;y+=300){await pg.evaluate(y=>scrollTo(0,y),y);await pg.waitForTimeout(80);}await pg.waitForTimeout(2500);await pg.close();}
    await ctx.close();}
  await b.close();
  const files=fs.readdirSync(docs);let upd=0,same=0,none=0;
  for(const [u,[body,type]] of bodies){const k=crypto.createHash('sha1').update(u).digest('hex');const f=files.find(x=>x.startsWith(k.slice(0,16)+'.'));
    if(!f){none++;continue;}
    if(Buffer.compare(fs.readFileSync(path.join(docs,f)),body)){fs.writeFileSync(path.join(docs,f),body);fs.writeFileSync(`${cache}/${k}`,body);fs.writeFileSync(`${cache}/${k}.type`,type);upd++;}else same++;}
  console.log(bodies.size,'images seen | updated',upd,'unchanged',same,'not in copy',none);
})();
