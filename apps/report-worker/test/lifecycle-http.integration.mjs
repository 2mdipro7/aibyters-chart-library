import {mkdtemp,copyFile,writeFile,readFile,unlink,rmdir,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const here=fileURLToPath(new URL('..',import.meta.url));
const root=await mkdtemp(join(tmpdir(),'aibyters-lifecycle-test-'));
const marker=join(root,'pids.json');
const fixture=`import {spawn} from 'node:child_process'; import {writeFile} from 'node:fs/promises';
process.on('message',async ({snapshot})=>{if(snapshot.name==='success'){process.send({ok:true,bytes:Buffer.from('fixture artifact'),mime:'application/pdf',filename:'fixture.pdf'});setTimeout(()=>process.exit(0),15000);return;}
const c=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',windowsHide:true});await writeFile(process.env.AIBYTERS_TEST_CONTROL,JSON.stringify({parent:process.pid,descendant:c.pid}));setInterval(()=>{},1000);});`;
const result={platform:process.platform,deadline_seconds:90,tests:{},limitations:'Controlled renderer; Windows host only; no Chromium, Unix or Docker rendering tested.'};
const panel={id:'p1',title:'Orders',description:'',kind:'bar',source_doctype:'Order',encodings:{x:'name',y:'amount'},width:12,height:400,query:{mode:'records',filters:[],group_by:[],measures:[]},options:{color:'#123456',legend:false,decimals:0,prefix:'',suffix:''},presentation:{}};
const frameResult={spec:{kind:'bar',title:'Orders',encodings:panel.encodings},frame:{fields:[{key:'name',label:'Name',type:'string'},{key:'amount',label:'Amount',type:'number'}],rows:[{name:'Alpha',amount:4}]},warnings:[],plan:'free',row_count:1,metadata:{source_doctype:'Order',filters:[],context:{},fetched_at:'2026-01-01T00:00:00Z',query_engine:'records',complete:true}};
const snapshot={snapshot_version:1,name:'hang',modified:'2026-01-01',config:{version:1,title:'Example',description:'',theme:'light',panels:[panel]},context:{},results:[{id:'p1',result:frameResult}],started_at:'2026-01-01T00:00:00Z',completed_at:'2026-01-01T00:01:00Z',consistency:'bounded_observation_interval',stored:false,snapshot_id:'sha256:'+'a'.repeat(64)};
const token='integration-only-'+ 'z'.repeat(32);
const socket= createServer(); await new Promise((r,j)=>socket.listen(0,'127.0.0.1',r).once('error',j));const port=socket.address().port;await new Promise(r=>socket.close(r));
const base=`http://127.0.0.1:${port}`,headers={'content-type':'application/json',authorization:`Bearer ${token}`};
const request=(name,signal)=>fetch(base+'/v1/render',{method:'POST',headers,body:JSON.stringify({format:'pdf',snapshot:{...snapshot,name}}),signal});
async function readPids(){for(let i=0;i<100;i++){try{return JSON.parse(await readFile(marker,'utf8'));}catch{await delay(50);}}throw Error('Fixture did not start');}
async function gone(pid){for(let i=0;i<200;i++){try{process.kill(pid,0);}catch(e){if(e.code==='ESRCH')return;}await delay(50);}throw Error('Process survived cleanup');}
async function recovered(){for(let i=0;i<200;i++){const r=await fetch(base+'/v1/render',{method:'POST',headers,body:'{}'});if(r.status===400)return;assert.equal(r.status,429);await delay(50);}throw Error('Slot did not recover');}
let server;
try {
 for(const f of ['server.mjs','lifecycle.mjs','validation.mjs']) await copyFile(join(here,f),join(root,f));
 await writeFile(join(root,'render.mjs'),fixture);
 server=spawn(process.execPath,[join(root,'server.mjs')],{env:{...process.env,AIBYTERS_REPORT_TOKEN:token,AIBYTERS_TEST_CONTROL:marker,PORT:String(port)},stdio:'ignore',windowsHide:true});
 let up=false;for(let i=0;i<100;i++){try{await fetch(base+'/health');up=true;break;}catch{await delay(50);}}assert.ok(up,'server startup');
 const ok=await request('success');assert.equal(ok.status,200);assert.equal(await ok.text(),'fixture artifact');await recovered();result.tests.success={status:200,binary_reply:true,slot_recovered:true};
 const abort=new AbortController(),aborted=request('disconnect',abort.signal);const p1=await readPids();abort.abort();await aborted.catch(()=>{});await gone(p1.parent);await gone(p1.descendant);await recovered();result.tests.disconnect={parent_gone:true,descendant_gone:true,slot_recovered:true};await unlink(marker);
 const start=Date.now();const timed=request('timeout',AbortSignal.timeout(105000));const p2=await readPids();const timeoutResponse=await timed;const elapsed=Date.now()-start;assert.equal(timeoutResponse.status,504);assert.ok(elapsed>=89000&&elapsed<103000,`unexpected deadline: ${elapsed}`);await gone(p2.parent);await gone(p2.descendant);await recovered();result.tests.timeout={status:504,elapsed_ms:elapsed,parent_gone:true,descendant_gone:true,slot_recovered:true};
 const out=resolve(here,'../../visual/report-worker/lifecycle-http-result.json');await mkdir(resolve(here,'../../visual/report-worker'),{recursive:true});await writeFile(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
} finally {
 if(server) {server.kill();await Promise.race([new Promise(r=>server.once('close',r)),delay(3000)]);}
 for(const name of ['pids.json','server.mjs','lifecycle.mjs','validation.mjs','render.mjs']) await unlink(join(root,name)).catch(e=>{if(e.code!=='ENOENT')throw e;});
 await rmdir(root);
}
