// Chat delivery against mocked services (nothing leaves the machine). BROWSER=webkit for Safari's engine.
// node test-delivery.js <base>
const pw=require('playwright');const base=process.argv[2];const eng=process.env.BROWSER||'chromium';let bad=0;
const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,c?'':x)};
(async()=>{const b=await pw[eng].launch({executablePath:eng==='chromium'?process.env.PW_CHROME||undefined:undefined});
  const run=async(name,{file,w3=true,fs=true},check)=>{const p=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();const calls=[];
    await p.route('https://api.web3forms.com/**',r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});calls.push(['w3',r.request().postData()]);r.fulfill({status:w3?200:500,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify({success:w3})})});
    await p.route('https://formsubmit.co/**',r=>{calls.push(['fs']);fs?r.fulfill({status:302,headers:{location:new URL('chat-sent.html',base).href}}):r.fulfill({contentType:'text/html',body:'needs Activation'})});
    await p.goto(base,{waitUntil:'load'});let f;for(let i=0;i<60&&!f;i++){await p.waitForTimeout(200);f=p.frames().find(x=>/chat\/desktop/.test(x.url()));}await f.waitForLoadState('load');
    await f.locator('[data-hook="minimized-chat"]').click();
    if(file)await f.locator('[data-hook="file-upload-input"]').setInputFiles({name:'bild.pdf',mimeType:'application/pdf',buffer:Buffer.from('x')});
    await f.locator('[data-hook="input"]').fill('Hallo Test');await f.locator('[data-hook="input"]').press('Enter');
    await f.locator('input[name=name]').fill('T');await f.locator('input[name=email]').fill('t@example.com');await f.locator('form button').click();await f.locator('#chat-messages-list').getByText(/Vielen Dank|konnte leider nicht gesendet/).waitFor({timeout:25000});await p.waitForTimeout(300);
    const t=await f.locator('#chat-messages-list').innerText();ok(name,check(calls,t),JSON.stringify([calls,t]));await p.close();};
  const n=c=>c.map(x=>x[0]).join();
  await Promise.all([
    run('text via Web3Forms',{},(c,t)=>n(c)==='w3'&&/Hallo Test/.test(c[0][1])&&/Vielen Dank/.test(t)),
    run('service refuses: error shown',{w3:false},(c,t)=>/konnte leider nicht gesendet/.test(t)&&!/Vielen Dank/.test(t)),
    // Playwright cannot mock redirects in WebKit
    eng==='webkit'?0:run('file via FormSubmit',{file:true},(c,t)=>c[0][0]==='fs'&&!n(c).includes('w3')&&/Vielen Dank/.test(t)&&!/Anhang/.test(t)),
    run('file service down: text sent, visitor told',{file:true,fs:false},(c,t)=>n(c)==='fs,w3'&&/bild\.pdf/.test(c[1][1])&&/Vielen Dank/.test(t)&&/Der Anhang/.test(t))]);
  console.log(eng,bad?bad+' FAILED':'all passed');await b.close();process.exit(bad?1:0);})();
