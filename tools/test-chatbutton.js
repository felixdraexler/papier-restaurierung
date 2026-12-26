// Closed chat button must be fully visible on a cold, slow visit, also when the frame starts too narrow.
// node test-chatbutton.js <base>   (BROWSER=webkit for Safari's engine)
const pw=require('playwright');const base=process.argv[2];const eng=process.env.BROWSER||'chromium';let bad=0;
(async()=>{const b=await pw[eng].launch({executablePath:eng==='chromium'?process.env.PW_CHROME||undefined:undefined});
  const run=async(name,{css=0,font=0,js=0,narrow})=>{const p=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();const late=ms=>async r=>{await new Promise(x=>setTimeout(x,ms));await r.continue()};
    await p.route('**/assets/*.css',late(css));await p.route('**/assets/*.woff2',late(font));await p.route('**/chat.js',late(js));
    await p.goto(base,{waitUntil:'load'});const st=()=>p.evaluate(()=>{const h=document.getElementById('comp-kh08gc5c'),d=h.querySelector('iframe').contentDocument,m=d&&d.querySelector('[data-hook=minimized-chat]');if(!m||d.querySelectorAll('link[rel=stylesheet]').length>d.styleSheets.length)return null;const r=m.getBoundingClientRect(),w=h.getBoundingClientRect().width;return {w,left:r.left,right:w-r.right,open:d.querySelector('[data-hook=input-wrapper]').style.display!=='none'}});
    if(narrow)await p.evaluate(()=>{document.getElementById('comp-kh08gc5c').style.width='178px'});
    let s=null,same=0;for(let i=0;i<80&&same<8;i++){await p.waitForTimeout(250);const n=await st();const f=n&&await p.evaluate(()=>{const d=document.querySelector('#comp-kh08gc5c iframe').contentDocument;return d.readyState==='complete'&&d.fonts.status==='loaded'});same=f&&JSON.stringify(n)===JSON.stringify(s)?same+1:0;s=n;}const good=s&&!s.open&&Math.abs(s.left-10)<=1&&Math.abs(s.right-20)<=1;if(!good)bad++;console.log(good?'ok  ':'FAIL',eng,name,JSON.stringify(s));await p.close();};
  await Promise.all([run('fast',{}),run('slow styles',{css:1500}),run('slow font',{font:1500}),run('slow script',{js:1500}),run('all slow',{css:900,font:1800,js:300}),run('frame starts too narrow',{narrow:1,css:600})]);
  await b.close();process.exit(bad?1:0);})();
