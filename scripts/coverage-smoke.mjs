// Headless Chrome smoke against the built playground. Node22+; no browser automation dependency.
// PLAYGROUND_DIST, COVERAGE_SMOKE_OUTPUT, CHROME_PATH can override defaults.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dist=resolve(process.env.PLAYGROUND_DIST??join(root,'apps/playground/dist'));
const output=resolve(process.env.COVERAGE_SMOKE_OUTPUT??join(root,'visual/agent-coverage'));
const chrome=process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe';
if(!existsSync(chrome)||!existsSync(join(dist,'index.html'))) throw Error('Chrome and built playground dist are required; build the playground first or set CHROME_PATH / PLAYGROUND_DIST.');
mkdirSync(output,{recursive:true});
const profile=mkdtempSync(join(tmpdir(),'aibyters-coverage-smoke-'));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const report={startedAt:new Date().toISOString(),dist,expectedCount:69,results:[],exceptions:[],passed:false};
const server=createServer((request,response)=>{
 try {
  const pathname=new URL(request.url,'http://host').pathname;
  const path=pathname==='/'?join(dist,'index.html'):resolve(dist,`.${decodeURIComponent(pathname)}`);
  if(!path.startsWith(dist+sep)){response.writeHead(403).end();return;}
  if(!existsSync(path)){response.writeHead(404).end();return;}
  response.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'})[extname(path)]??'application/octet-stream');response.end(readFileSync(path));
 }catch{response.writeHead(400).end();}
});
let child,socket;
try {
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 child=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
 const portFile=join(profile,'DevToolsActivePort');
 for(let i=0;i<100&&!existsSync(portFile);i++)await pause(100);
 if(!existsSync(portFile))throw Error('Chrome did not expose its debugging port.');
 const port=readFileSync(portFile,'utf8').split('\n')[0];
 const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
 socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
 let id=0;const pending=new Map();
 socket.onmessage=event=>{const message=JSON.parse(event.data);if(message.method==='Runtime.exceptionThrown')report.exceptions.push(message.params.exceptionDetails.exception?.description??message.params.exceptionDetails.text);if(!message.id)return;const pair=pending.get(message.id);pending.delete(message.id);if(message.error)pair?.reject(Error(message.error.message));else pair?.resolve(message.result);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const sequence=++id;pending.set(sequence,{resolve,reject});socket.send(JSON.stringify({id:sequence,method,params}));setTimeout(()=>{if(pending.delete(sequence))reject(Error(`CDP timed out: ${method}`));},20000).unref();});
 const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);return result.result.value;};
 const until=async(expression,label,timeout=30000)=>{const start=Date.now();while(Date.now()-start<timeout){if(await evaluate(expression))return;await pause(100);}throw Error(`Timed out waiting for ${label}`);};
 await send('Runtime.enable');await send('Page.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/#/ai/coverage`});
 await until(`Boolean(document.querySelector('#coverage-results'))`,'coverage page mount');
 await evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Run coverage').click()`);
 const start=Date.now();let previous=-1;
 while(Date.now()-start<180000){
  const snapshot=await evaluate(`(()=>{const pre=document.querySelector('#coverage-results');return {status:pre.parentElement.querySelector('[role="status"]').textContent,results:JSON.parse(pre.textContent)};})()`);
  report.results=snapshot.results;
  if(snapshot.results.length!==previous){previous=snapshot.results.length;console.log(`Coverage ${previous}/69: ${snapshot.status}`);}
  if(snapshot.status==='Complete')break;
  await pause(500);
 }
 const status=await evaluate(`document.querySelector('#coverage-results').parentElement.querySelector('[role="status"]').textContent`);
 if(status!=='Complete')throw Error(`Coverage did not complete within180seconds; last status: ${status}`);
 writeFileSync(join(output,'results.json'),JSON.stringify(report.results,null,2));
 report.count=report.results.length;report.failures=report.results.filter(result=>!result.passed);
 if(report.count!==69)throw Error(`Expected69 examples, received${report.count}.`);
 if(new Set(report.results.map(result=>result.kind)).size!==69)throw Error('Coverage returned duplicate example kinds.');
 if(report.failures.length)throw Error(`${report.failures.length} examples failed: ${report.failures.map(result=>result.kind+': '+result.error).join('; ')}`);
 if(report.exceptions.length)throw Error(report.exceptions.join('\n'));
 report.passed=true;console.log(`PASS:69/69 examples captured through the real browser adapter. Artifacts: ${output}`);
}catch(error){report.error=error.stack??String(error);console.error(report.error);process.exitCode=1;}
finally{
 report.finishedAt=new Date().toISOString();writeFileSync(join(output,'validation.json'),JSON.stringify(report,null,2));socket?.close();child?.kill();server.close();await pause(500);
 const expectedRoot=resolve(tmpdir());if(dirname(profile)===expectedRoot&&profile.startsWith(join(expectedRoot,'aibyters-coverage-smoke-'))){try{rmSync(profile,{recursive:true,force:true});}catch{}}
}
