// Genuine Desk interaction helpers; source and saved-dashboard data remain server-side.
import {spawn} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {readChromePort} from './chrome-port.mjs';

export async function openBuilderBrowser({sessionId,waitTimeoutMs=30000,commandTimeoutMs=30000}={}) {
  const base=process.env.FRAPPE_TEST_URL??'http://127.0.0.1:8008';
  const password=process.env.FRAPPE_TEST_PASSWORD;
  if(!password&&!sessionId)throw Error('Set FRAPPE_TEST_PASSWORD for the disposable site');
  const output=resolve('visual/frappe-builder');mkdirSync(output,{recursive:true});
  const profile=mkdtempSync(join(tmpdir(),'aibyters-builder-'));
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  const readyUntil=Date.now()+30000;let ready=false;
  while(Date.now()<readyUntil){try{const ping=await fetch(base+'/api/method/ping',{signal:AbortSignal.timeout(5000)});if(ping.ok){ready=true;break;}}catch{}await pause(200);}
  if(!ready)throw Error('Frappe test server is not ready');
  let sid=sessionId;
  if(!sid){
    const login=await fetch(base+'/api/method/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usr:'Administrator',pwd:password})});
    if(!login.ok)throw Error('Test login failed: '+login.status);
    sid=login.headers.getSetCookie().find(c=>c.startsWith('sid='))?.split(';')[0].slice(4);
  }
  if(!sid)throw Error('Test session missing');
  const browser=spawn(process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new','--no-first-run',...(process.env.CI?['--no-sandbox']:[]),'--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
  const port=await readChromePort(profile).catch(error=>{browser.kill();throw error;});
  const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let seq=0,dialogResponse=null;const pending=new Map(),exceptions=[];
  socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Page.javascriptDialogOpening'&&dialogResponse!==null)send('Page.handleJavaScriptDialog',{accept:dialogResponse});if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(Error(m.error.message)):p?.resolve(m.result);}};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(pending.delete(id))reject(Error('CDP timeout: '+method));},commandTimeoutMs).unref();});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
  const screenshot=async name=>{await evaluate('document.fonts.ready.then(()=>true)');await pause(400);const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(output,name),Buffer.from(r.data,'base64'));};
  const wait=async(expression,label=expression)=>{const deadline=Date.now()+waitTimeoutMs;while(Date.now()<deadline){if(await evaluate(expression))return;await pause(150);}await screenshot('builder-failure.png');throw Error('Timeout: '+label+'\n'+await evaluate('document.body.innerText.slice(-6500)'));};
  const click=async text=>{await evaluate(`(()=>{const e=[...document.querySelectorAll('.db button')].find(x=>x.textContent.trim()===${JSON.stringify(text)});if(!e||e.disabled)throw Error('Button unavailable: '+${JSON.stringify(text)});e.click();})()`);await pause(80);};
  const set=async(label,value,occurrence=0)=>{await evaluate(`(()=>{const label=[...document.querySelectorAll('.db-field')].filter(x=>x.firstElementChild?.textContent===${JSON.stringify(label)})[${occurrence}];const e=label?.querySelector('input,select');if(!e)throw Error('Control missing: '+${JSON.stringify(label)});const v=${JSON.stringify(value)};if(e.multiple){for(const o of e.options)o.selected=v.includes(o.value);}else{const proto=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,v);}e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);await pause(80);};
  const reload=async()=>{const before=await evaluate('performance.timeOrigin');await send('Page.reload',{ignoreCache:true});await wait(`performance.timeOrigin!==${before} && document.readyState!=='loading'`,'new document after reload');};
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
  await send('Network.setCookie',{name:'sid',value:sid,url:base,httpOnly:true});
  await send('Emulation.setDeviceMetricsOverride',{width:1700,height:1300,deviceScaleFactor:1,mobile:false});
  return {base,output,send,evaluate,wait,click,set,screenshot,pause,reload,exceptions,handleDialogs(accept){dialogResponse=accept;},close(){socket.close();browser.kill();}};
}
