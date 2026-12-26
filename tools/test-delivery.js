// Chat delivery against a mocked Worker (nothing leaves the machine). BROWSER=webkit for Safari's engine.
// node test-delivery.js <base>
const pw=require('playwright');const base=process.argv[2];const eng=process.env.BROWSER||'chromium';let bad=0;
const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,c?'':x)};
const F=(name,mimeType,n=10)=>({name,mimeType,buffer:Buffer.alloc(n,65)});
(async()=>{const b=await pw[eng].launch({executablePath:eng==='chromium'?process.env.PW_CHROME||undefined:undefined});
  const run=async(name,{files=[],status=200,text='Hallo Test'},check)=>{const p=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();const calls=[];
    await p.route('https://chat.papier-restaurierung.workers.dev/**',r=>{calls.push((r.request().postDataBuffer()||Buffer.from('')).toString());r.fulfill({status,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:'{}'})});
    await p.goto(base,{waitUntil:'load'});let f;for(let i=0;i<60&&!f;i++){await p.waitForTimeout(200);f=p.frames().find(x=>/chat\/desktop/.test(x.url()));}await f.waitForLoadState('load');
    await f.locator('[data-hook="minimized-chat"]').click();for(const x of files){await f.locator('[data-hook="file-upload-input"]').setInputFiles(x);await p.waitForTimeout(100);}
    if(text){await f.locator('[data-hook="input"]').fill(text);await f.locator('[data-hook="input"]').press('Enter');}
    await f.locator('input[name=name]').fill('T');await f.locator('input[name=email]').fill('t@example.com');await f.locator('form button').click();
    await f.locator('#chat-messages-list').getByText(/Vielen Dank|konnte leider nicht gesendet/).waitFor({timeout:15000});const t=await f.locator('#chat-messages-list').innerText();
    ok(name,check(calls,t),JSON.stringify([calls.map(c=>c.slice(0,900)),t]));await p.close();};
  const thanks=/Vielen Dank/;
  await Promise.all([
    run('text',{},(c,t)=>c.length===1&&/Hallo Test/.test(c[0])&&/t@example\.com/.test(c[0])&&thanks.test(t)),
    run('text and two files',{files:[F('bild.jpg','image/jpeg'),F('plan.pdf','application/pdf')]},(c,t)=>(eng==='webkit'||(/bild\.jpg/.test(c[0])&&/plan\.pdf/.test(c[0])))&&thanks.test(t)),
    run('file only',{files:[F('plan.pdf','application/pdf')],text:''},(c,t)=>c.length===1&&thanks.test(t)),
    run('wrong type and too large are refused, rest is sent',{files:[F('x.exe','application/octet-stream'),F('gross.jpg','image/jpeg',10485761)]},(c,t)=>/kann hier nicht gesendet/.test(t)&&/zu groß/.test(t)&&!/x\.exe|gross\.jpg/.test(c[0])&&thanks.test(t)),
    run('service error is shown',{status:502},(c,t)=>/konnte leider nicht gesendet/.test(t)&&!thanks.test(t))]);
  console.log(eng,bad?bad+' FAILED':'all passed');await b.close();process.exit(bad?1:0);})();
