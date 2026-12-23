// Requires an isolated Frappe test site and FRAPPE_TEST_PASSWORD. No production credentials.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readChromePort } from './chrome-port.mjs';
const base=process.env.FRAPPE_TEST_URL??'http://127.0.0.1:8008';
const password=process.env.FRAPPE_TEST_PASSWORD;
if(!password)throw Error('Set FRAPPE_TEST_PASSWORD for the disposable site');
const chrome=process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe';
const output=resolve('visual/frappe-smoke');mkdirSync(output,{recursive:true});
const profile=mkdtempSync(join(tmpdir(),'aibyters-frappe-'));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let processHandle,socket; const report={checks:[],errors:[]};
try{
 const login=await fetch(base+'/api/method/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usr:'Administrator',pwd:password})});
 if(!login.ok)throw Error('Test login failed '+login.status);
 const sid=login.headers.getSetCookie().find(c=>c.startsWith('sid='))?.split(';')[0].slice(4);if(!sid)throw Error('Session missing');
 processHandle=spawn(chrome,['--headless=new','--no-first-run',...(process.env.CI?['--no-sandbox']:[]),'--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
 // Chrome can take longer than a fixed wait on a busy runner; poll until the port is written.
 const port=await readChromePort(profile);const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
 let id=0;const pending=new Map();socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')report.errors.push(m.params.exceptionDetails.text);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(Error(m.error.message)):p?.resolve(m.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))reject(Error('CDP timeout '+method));},30000).unref();});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const wait=async(expression)=>{for(let i=0;i<180;i++){if(await evaluate(expression))return;await pause(250);}report.failure=await evaluate(`({url:location.href,text:document.body.innerText.slice(0,1500)})`);const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(join(output,'failure.png'),Buffer.from(r.data,'base64'));throw Error('Timed out: '+expression+' '+JSON.stringify(report.failure));};
 await send('Runtime.enable');await send('Network.enable');await send('Network.setCookie',{name:'sid',value:sid,url:base,httpOnly:true});await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:base+'/app/aibyters-charts'});
 await wait(`document.querySelectorAll('.ab-kind').length===69`);report.checks.push('69-kind authenticated Desk gallery');
 if(!await evaluate(`document.querySelector('[data-plan]').textContent==='Free plan'`))throw Error('Expected Free plan');
 report.checks.push('Default Free plan');
 if(!await evaluate(`[...document.querySelectorAll('.ab-tier')].filter(e=>e.textContent==='Free').length===28 && document.querySelector('[data-tier-summary]').textContent.includes('41')`))throw Error('Expanded Free catalog mismatch');
 report.checks.push('28 Free chart types and 41 Premium types shown from server catalog');
 await evaluate(`(()=>{const w=frappe.pages['aibyters-charts']; window.abtest=Object.values(frappe.pages).find(p=>p.aibyters_studio)?.aibyters_studio;return true;})()`);
 // Page wrappers are DOM nodes stored by Frappe's pageview. Find the live wrapper rather than guessing its registry shape.
 await evaluate(`window.abtest=[...document.querySelectorAll('.page-container')].map(e=>e.aibyters_studio).find(Boolean);true`);
 await wait(`!!window.abtest`);
 await evaluate(`abtest.kind='bar';abtest.drawCatalog();abtest.source.set_value('AI Byters Demo Record');true`);
 await wait(`abtest.fields?.some(f=>f.fieldname==='amount')`);
 await evaluate(`document.querySelector('[data-role=y]').value='label';document.querySelector('[data-role=x]').value='amount';abtest.perform('preview')`);
 await wait(`document.querySelectorAll('.ab-preview .recharts-bar-rectangle').length===3`);report.checks.push('Permission-backed native bar chart renders 3 real fixture rows');
 await evaluate(`abtest.q('#ab-title').value='Regional revenue';abtest.perform('save')`);await wait(`!!abtest.savedName`);report.checks.push('Save chart');
 await evaluate(`abtest.q('#ab-saved').value=abtest.savedName;abtest.loadSaved()`);await wait(`document.querySelectorAll('.ab-preview .recharts-bar-rectangle').length===3`);report.checks.push('Reload saved chart');
 const shot=async name=>{await evaluate('document.fonts.ready.then(()=>true)');const {cssContentSize}=await send('Page.getLayoutMetrics');const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:cssContentSize.width,height:Math.min(cssContentSize.height,6000),scale:1}});writeFileSync(join(output,name),Buffer.from(r.data,'base64'));};
 await shot('desk-desktop.png');
 await evaluate(`document.querySelector('.ab-preview').scrollIntoView({block:'center'});true`);await pause(250);await shot('chart-desktop.png');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await pause(500);await shot('desk-mobile.png');
 await evaluate(`document.querySelector('.ab-preview').scrollIntoView({block:'center'});true`);await pause(250);await shot('chart-mobile.png');
 const overflow=await evaluate(`document.documentElement.scrollWidth>innerWidth+2||[...document.querySelectorAll('.ab-studio,.ab-preview')].some(e=>e.scrollWidth>e.clientWidth+2)`);if(overflow)throw Error('Mobile overflow');report.checks.push('Mobile has no horizontal overflow');
 await evaluate(`abtest.kind='histogram';abtest.drawCatalog();abtest.drawEncodings();document.querySelector('[data-role=value]').value='amount';abtest.perform('preview')`);
 await wait(`abtest.result?.spec.kind==='histogram' && document.querySelectorAll('.ab-preview .recharts-bar-rectangle').length>0`);report.checks.push('Newly Free histogram renders source records without Premium');
 await evaluate(`abtest.kind='volcano';abtest.drawEncodings();abtest.drawCatalog();true`);if(!await evaluate(`abtest.q('[data-preview]').disabled`))throw Error('Premium UI unlocked');report.checks.push('Premium UI remains locked');
 if(report.errors.length)throw Error('Browser runtime exceptions');report.passed=true;
}finally{writeFileSync(join(output,'validation.json'),JSON.stringify(report,null,2));socket?.close();processHandle?.kill();}
console.log(JSON.stringify(report,null,2));
