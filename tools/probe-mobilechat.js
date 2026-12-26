// Phone chat opened mid-page: which DOM attributes change, does the page still scroll, geometry of the layers.
// node probe-mobilechat.js <url> <screenshot>
const {chromium,devices}=require('playwright');const [url,shot]=process.argv.slice(2);
(async()=>{const b=await chromium.launch({args:process.env.CHROME_ARGS?[process.env.CHROME_ARGS]:[],executablePath:process.env.PW_CHROME||undefined});
  const p=await (await b.newContext(devices['iPhone 13'])).newPage();await p.goto(url,{waitUntil:'load'});await p.waitForTimeout(6000);
  for(let y=0;y<=2400;y+=200){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(40);}await p.waitForTimeout(300);
  const snap=()=>p.evaluate(()=>Object.fromEntries([document.documentElement,...document.querySelectorAll('body,[id]')].map(e=>[e.id||e.tagName,(e.className.baseVal??e.className)+' | '+(e.getAttribute('style')||'')])));
  const geo=()=>p.evaluate(()=>JSON.stringify({scrollY,inner:[innerWidth,innerHeight],bodyOv:getComputedStyle(document.body).overflow+'/'+getComputedStyle(document.documentElement).overflow+'/'+getComputedStyle(document.body).position,els:['comp-kh08gc5c','comp-kh08gc5c-pinned-layer','BACK_TO_TOP_BUTTON','QUICK_ACTION_BAR','SITE_HEADER'].map(i=>{const e=document.getElementById(i);if(!e)return i;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return [i,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),c.position,c.zIndex,c.visibility,c.opacity]})}));
  const a=await snap();console.log('before',await geo());await p.locator('#dynamicAction-QUICK_ACTION_BAR-0').click();await p.waitForTimeout(2500);
  const z=await snap();for(const k in z)if(a[k]!==z[k]&&!/motion|^comp-(?!kh08)/.test(k))console.log('CHANGED',k,'\n   ',a[k],'\n  ->',z[k]);
  console.log('after',await geo());console.log('topmost at arrow/center/bottom',await p.evaluate(()=>[[280,innerHeight-90],[160,200],[160,innerHeight-5]].map(([x,y])=>{const e=document.elementFromPoint(x,y);return e.id||e.tagName+'.'+e.className})));
  await p.screenshot({path:shot});await p.evaluate(()=>scrollBy(0,300));await p.waitForTimeout(300);console.log('scroll while open',await p.evaluate(()=>scrollY));await b.close();})();
