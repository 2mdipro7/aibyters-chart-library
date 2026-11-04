// Headless Chrome smoke against the built playground. Node22+; no browser automation dependency.
// PLAYGROUND_DIST, STORY_SMOKE_OUTPUT, CHROME_PATH can override defaults.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dist=resolve(process.env.PLAYGROUND_DIST??join(root,'apps/playground/dist'));
const output=resolve(process.env.STORY_SMOKE_OUTPUT??join(root,'visual/story-smoke'));
const chrome=process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe';
if(!existsSync(chrome)||!existsSync(join(dist,'index.html'))) throw Error('Chrome and built playground dist are required; build the playground first or set CHROME_PATH / PLAYGROUND_DIST.');
mkdirSync(output,{recursive:true});
const profile=mkdtempSync(join(tmpdir(),'aibyters-story-smoke-'));
const downloads=join(profile,'downloads');mkdirSync(downloads);
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const report={startedAt:new Date().toISOString(),dist,checks:[],downloads:[],screenshots:[],exceptions:[],passed:false};
const check=(name,details={})=>report.checks.push({name,pass:true,...details});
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
 const select=async(index,value)=>{await evaluate(`(()=>{const node=document.querySelectorAll('.story-toolbar select')[${index}];node.value=${JSON.stringify(value)};node.dispatchEvent(new Event('change',{bubbles:true}));})()`);};
 const scene=async(index)=>{await evaluate(`document.querySelectorAll('.aibyters-story nav button')[${index}].click()`);await until(`document.querySelectorAll('.aibyters-story nav button')[${index}]?.getAttribute('aria-current')==='true'`,'scene selection');await until(`document.querySelector('.aibyters-story article [data-agent-visualization]')&&!document.querySelector('.aibyters-story [data-chart-pending="true"]')`,'chart mount');await pause(500);};
 const visualSnapshot=()=>evaluate(`(()=>{
  const article=document.querySelector('.aibyters-story article');
  const selected=Array.from(document.querySelectorAll('.aibyters-story nav button')).findIndex(button=>button.getAttribute('aria-current')==='true');
  const spec=JSON.parse(document.querySelector('.story-contract pre').textContent).scenes[selected];
  const hosts=Array.from(article?.querySelectorAll('[data-agent-visualization]')??[]);
  const painted=element=>{const box=element.getBoundingClientRect(),style=getComputedStyle(element);return box.width>0&&box.height>0&&style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)>0&&style.fill!=='transparent'&&style.fill!=='rgba(0, 0, 0, 0)';};
  return {scene:spec.id,pending:!!article?.querySelector('[data-chart-pending="true"],[data-render-state="rendering"],[data-render-state="settling"]'),charts:spec.visualizations.map((visual,index)=>{
   const host=hosts[index];if(!host)return {kind:visual.spec.kind,ready:false,missing:true};
   const bars=Array.from(host.querySelectorAll('.recharts-bar-rectangle path,.recharts-bar-rectangle rect')).filter(painted).length;
   const lines=Array.from(host.querySelectorAll('.recharts-line-curve')).filter(path=>path.getAttribute('d')?.length>5&&painted(path)).length;
   const geographies=Array.from(host.querySelectorAll('.rsm-geography')).filter(path=>path.getAttribute('d')?.length>5&&painted(path)).length;
   const bubbles=Array.from(host.querySelectorAll('.rsm-marker circle')).filter(painted).length;
   const meters=Array.from(host.querySelectorAll('[role="meter"]')).filter(meter=>painted(meter)&&meter.querySelector('div')?.getBoundingClientRect().width>0).length;
   const kind=visual.spec.kind;const expectedBars=kind==='bar'?visual.frame.rows.length*(Array.isArray(visual.spec.encodings.x)?visual.spec.encodings.x.length:1):kind==='waterfall'?visual.frame.rows.length:0;
   const ready=kind==='bar'||kind==='waterfall'?bars>=expectedBars:kind==='line'?lines>=1:kind==='bubble_map'?geographies>=100&&bubbles===visual.frame.rows.length:kind==='governance_scorecard'?meters===visual.frame.rows.length:false;
   return {kind,title:visual.spec.title,bars,expectedBars,lines,geographies,bubbles,meters,ready};
  })};
 })()`);
 const readyForScreenshot=async()=>{
  await evaluate('document.fonts.ready.then(()=>true)');
  const start=Date.now();let snapshot;
  do {snapshot=await visualSnapshot();if(!snapshot.pending&&snapshot.charts.length>0&&snapshot.charts.every(chart=>chart.ready))break;await pause(100);}while(Date.now()-start<30000);
  if(snapshot.pending||!snapshot.charts.length||snapshot.charts.some(chart=>!chart.ready))throw Error('Screenshot chart geometry not ready: '+JSON.stringify(snapshot));
  await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  snapshot=await visualSnapshot();if(snapshot.pending||snapshot.charts.some(chart=>!chart.ready))throw Error('Chart geometry disappeared before screenshot: '+JSON.stringify(snapshot));
  return snapshot;
 };
 const screenshot=async(name)=>{const readiness=await readyForScreenshot();const metrics=await send('Page.getLayoutMetrics');const size=metrics.cssContentSize??metrics.contentSize;const image=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:size.width,height:Math.min(size.height,12000),scale:1}});const bytes=Buffer.from(image.data,'base64');if(bytes.length<1000)throw Error('Screenshot unexpectedly blank/small.');writeFileSync(join(output,name),bytes);report.screenshots.push({file:name,bytes:bytes.length,readiness});};
 const noOverflow=async(label)=>{const dimensions=await evaluate(`(()=>{const s=document.querySelector('.story-stage');return {viewport:innerWidth,document:document.documentElement.scrollWidth,story:s.scrollWidth,storyClient:s.clientWidth};})()`);if(dimensions.document>dimensions.viewport+2||dimensions.story>dimensions.storyClient+2)throw Error(`${label}: horizontal overflow ${JSON.stringify(dimensions)}`);check(label,dimensions);};
 await send('Runtime.enable');await send('Page.enable');
 await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/#/ai/story`});
 await until(`document.querySelectorAll('.aibyters-story nav button').length===4`,'four scene story mount');
 const headlines=[];
 for(let index=0;index<4;index++){
  await scene(index);const headline=await evaluate(`document.querySelector('.aibyters-story article h2').textContent`);if(!headline?.trim())throw Error(`Scene ${index} has no headline.`);headlines.push(headline);await noOverflow(`desktop scene ${index+1}`);await screenshot(`desktop-scene-${index+1}.png`);
 }
 if(new Set(headlines).size!==4)throw Error('Scene navigation did not update all four headlines.');check('four distinct scene headlines',{headlines});
 await scene(0);await select(0,'EMEA');await until(`document.querySelector('.aibyters-story article h2').textContent.includes('7.0')`,'EMEA seven point margin gap');
 const scoped=await evaluate(`JSON.parse(document.querySelector('.story-contract pre').textContent)`);
 if(scoped.scenes[0].visualizations[0].frame.rows.length!==1||scoped.scenes[0].visualizations[0].frame.rows[0].region!=='EMEA')throw Error('EMEA did not propagate to public story data.');check('EMEA headline and linked data',{headline:await evaluate(`document.querySelector('.aibyters-story article h2').textContent`)});
 await select(0,'All regions');await until(`JSON.parse(document.querySelector('.story-contract pre').textContent).scenes[0].visualizations[0].frame.rows.length===3`,'All regions restore');check('All regions restores three rows');
 const themeBefore=await evaluate(`getComputedStyle(document.querySelector('[data-agent-visualization]')).getPropertyValue('--vi-color-text-primary').trim()`);
 await select(1,'dark');await until(`JSON.parse(document.querySelector('.story-contract pre').textContent).theme==='dark'`,'dark theme contract');
 const themeAfter=await evaluate(`getComputedStyle(document.querySelector('[data-agent-visualization]')).getPropertyValue('--vi-color-text-primary').trim()`);
 if(!themeAfter||themeBefore===themeAfter)throw Error(`Theme CSS did not change: ${themeBefore} / ${themeAfter}`);check('theme updates contract and rendered CSS',{before:themeBefore,after:themeAfter});await screenshot('desktop-dark.png');await select(1,'pn');
 await until(`document.querySelectorAll('.aibyters-story .recharts-bar:first-of-type .recharts-bar-rectangle').length>=3||document.querySelectorAll('.aibyters-story .recharts-bar-rectangle').length>=6`,'clickable regional bars');
 await evaluate(`document.querySelector('.aibyters-story .recharts-bar-rectangle').scrollIntoView({block:'center'})`);await pause(200);
 const point=await evaluate(`(()=>{const bar=document.querySelectorAll('.aibyters-story .recharts-bar-rectangle')[1];const box=bar.getBoundingClientRect();return{x:box.x+box.width/2,y:box.y+box.height/2};})()`);
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
 await until(`document.querySelector('.story-toolbar select').value==='EMEA'&&document.querySelector('.aibyters-story article h2').textContent.includes('7.0')`,'region bar click updates linked story');check('native EMEA bar click updates selector and headline');
 await select(0,'All regions');await until(`document.querySelector('.story-toolbar select').value==='All regions'`,'All regions before exports');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 for(let index=0;index<4;index++){await scene(index);await evaluate('scrollTo(0,0)');await noOverflow(`mobile scene ${index+1}`);await screenshot(`mobile-scene-${index+1}.png`);}
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 await evaluate(`window.__storyDiagnostics=[];window.__storyDiagnosticTimer=setInterval(()=>{for(const host of document.querySelectorAll('body > div')){if(!host.style.left?.includes('-20000'))continue;const child=host.querySelector('[data-agent-visualization]');const record={text:child?.textContent?.slice(0,200),scrollWidth:host.scrollWidth,clientWidth:host.clientWidth,scrollHeight:host.scrollHeight,clientHeight:host.clientHeight,childHeight:child?.getBoundingClientRect().height};const key=JSON.stringify(record);if(window.__storyDiagnostics.at(-1)?.key!==key)window.__storyDiagnostics.push({...record,key});}},10)`);
 for(const format of ['DOCX','PDF','PPTX','XLSX']){
  await evaluate(`Array.from(document.querySelectorAll('.story-export button')).find(b=>b.textContent===${JSON.stringify(format)}).click()`);
  await until(`!document.querySelector('.story-export button').disabled` ,`${format} export completion`,180000);
  report.captureDiagnostics=await evaluate('window.__storyDiagnostics');const status=await evaluate(`document.querySelector('.story-status').textContent`);if(!status.startsWith(`${format} ready`))throw Error(`${format}: ${status}`);
  let filename;const start=Date.now();while(Date.now()-start<15000){filename=readdirSync(downloads).find(f=>f.toLowerCase().endsWith('.'+format.toLowerCase()));if(filename)break;await pause(100);}if(!filename)throw Error(`${format}: download missing.`);
  const bytes=readFileSync(join(downloads,filename));if(bytes.length<1000)throw Error(`${format}: artifact too small.`);
  const signature=format==='PDF'?'%PDF-':'PK';if(bytes.subarray(0,signature.length).toString()!==signature)throw Error(`${format}: invalid artifact signature.`);
  const entry=({DOCX:'word/document.xml',PPTX:'ppt/presentation.xml',XLSX:'xl/workbook.xml'})[format];if(entry&&!bytes.includes(Buffer.from(entry)))throw Error(`${format}: expected Office package entry is missing.`);
  writeFileSync(join(output,filename),bytes);report.downloads.push({format,file:filename,bytes:bytes.length,signature,packageEntry:entry});check(`${format} download verified`);
 }
 if(report.exceptions.length)throw Error(report.exceptions.join('\n'));check('no runtime exceptions');report.passed=true;console.log(`PASS: all four story scenes, scope/theme/chart interactions, four Office downloads and desktop/mobile overflow. Artifacts: ${output}`);
}catch(error){report.error=error.stack??String(error);console.error(report.error);process.exitCode=1;}
finally{
 report.finishedAt=new Date().toISOString();writeFileSync(join(output,'validation.json'),JSON.stringify(report,null,2));socket?.close();child?.kill();server.close();await pause(500);
 const expectedRoot=resolve(tmpdir());if(dirname(profile)===expectedRoot&&profile.startsWith(join(expectedRoot,'aibyters-story-smoke-'))){try{rmSync(profile,{recursive:true,force:true});}catch{}}
}
