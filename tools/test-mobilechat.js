// Phone chat: full-screen mode mid-page, simulated iOS keyboard (visualViewport), contact form, closing.
// Nothing is sent. node test-mobilechat.js <base> <outdir>
const {chromium,devices}=require('playwright');const [base,out]=process.argv.slice(2);let bad=0;
const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,x)};
(async()=>{const b=await chromium.launch({executablePath:process.env.PW_CHROME||undefined});const ctx=await b.newContext(devices['iPhone 13']);
  await ctx.addInitScript(()=>{if(window.top!==window)return;const v=new EventTarget();v.offsetTop=0;v.kb=0;Object.defineProperty(v,'height',{get:()=>innerHeight-v.kb});Object.defineProperty(v,'width',{get:()=>innerWidth});Object.defineProperty(window,'visualViewport',{value:v,configurable:true});window.kb=(h,o)=>{v.kb=h;v.offsetTop=o;v.dispatchEvent(new Event('resize'))}});
  const p=await ctx.newPage();p.on('pageerror',e=>ok('page error',false,e.message));await p.goto(base,{waitUntil:'load'});await p.waitForTimeout(1500);
  for(let y=0;y<=2400;y+=200){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(40);}
  await p.locator('#dynamicAction-QUICK_ACTION_BAR-0').click();await p.waitForTimeout(700);await p.screenshot({path:out+'/open.png'});
  const f=p.frames().find(x=>/chat\/mobile/.test(x.url()));
  const rect=()=>p.evaluate(()=>{const r=document.getElementById('comp-kh08gc5c').getBoundingClientRect();return [r.top,r.height].map(Math.round)+''});
  await p.evaluate(()=>scrollBy(0,500));await p.waitForTimeout(100);ok('page cannot scroll',await p.evaluate(()=>scrollY)===0);
  ok('arrow not above chat',await p.evaluate(()=>document.elementFromPoint(280,350).tagName)==='IFRAME');
  await f.locator('[data-hook="input"]').fill('Test');await p.evaluate(()=>kb(270,40));await p.waitForTimeout(300);
  ok('fits above keyboard',await rect()==='40,'+(await p.evaluate(()=>innerHeight)-270),await rect());
  const vis=s=>f.evaluate(s=>{const r=document.querySelector(s).getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1},s);
  ok('text keeps its size',await f.evaluate(()=>getComputedStyle(document.querySelector('[data-hook="chat-widget"]')).zoom)==='1');
  ok('header visible',await vis('[data-hook="close-button"]'));ok('input visible',await vis('[data-hook="input"]'));await p.screenshot({path:out+'/keyboard.png'});
  await f.locator('[data-hook="send-button"]').click();await p.waitForTimeout(400);
  for(const n of ['name','email']){await f.locator(`input[name=${n}]`).click();await p.waitForTimeout(150);ok(n+' field visible',await vis(`input[name=${n}]`));}
  await p.screenshot({path:out+'/form-keyboard.png'});await p.evaluate(()=>kb(0,0));await p.waitForTimeout(300);await p.screenshot({path:out+'/form.png'});
  await f.locator('[data-hook="close-button"]').click();await p.waitForTimeout(400);
  ok('back at old position',await p.evaluate(()=>scrollY)===2400,await p.evaluate(()=>scrollY));ok('chat button back',await p.locator('#dynamicAction-QUICK_ACTION_BAR-0').isVisible());
  await p.locator('#dynamicAction-QUICK_ACTION_BAR-0').click();await p.waitForTimeout(400);ok('reopens',(await rect()).startsWith('0,'));
  console.log(bad?bad+' FAILED':'all passed');await b.close();process.exit(bad?1:0);})();
