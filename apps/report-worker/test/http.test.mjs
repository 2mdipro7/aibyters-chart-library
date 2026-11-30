import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import http from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
const token='test-token-'+ 'x'.repeat(32), port=18979, base=`http://127.0.0.1:${port}`;
test('HTTP auth, malformed and oversized requests',async()=>{
 const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,AIBYTERS_REPORT_TOKEN:token,PORT:String(port)},stdio:'ignore'});
 try {
  let up=false; for(let i=0;i<50;i++){try{const health=await fetch(base+'/health'); const body=await health.json(); assert.equal(typeof body.assets_ready,'boolean'); assert.equal(body.renderer_unverified,true); assert.equal('ready' in body,false); up=true;break;}catch{await delay(100);}} assert.ok(up);
  let r=await fetch(base+'/v1/render',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}); assert.equal(r.status,401);
  r=await fetch(base+'/v1/render',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:'{'}); assert.equal(r.status,400);
  r=await fetch(base+'/v1/render',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:' '.repeat(1048577)});assert.equal(r.status,413);
  r=await fetch(base+'/v1/render',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:'{}'});assert.equal(r.status,400);
  const slow=http.request(base+'/v1/render',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`,'Transfer-Encoding':'chunked'}});slow.on('error',()=>{});slow.write('{'); await delay(100);
  r=await fetch(base+'/v1/render',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:'{}'});assert.equal(r.status,429);
  slow.destroy(); await delay(150); r=await fetch(base+'/v1/render',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:'{}'});assert.equal(r.status,400);
 } finally {child.kill();}
});
