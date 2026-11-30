import http from 'node:http';
import { fork } from 'node:child_process';
import { createJobSlot, observeChild, terminateTree } from './lifecycle.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { auth, validate } from './validation.mjs';
const token=process.env.AIBYTERS_REPORT_TOKEN || '';
if (token.length<32) throw new Error('AIBYTERS_REPORT_TOKEN must contain at least 32 characters');
const port=Number(process.env.PORT || 8790), host=process.env.AIBYTERS_REPORT_BIND || '127.0.0.1';
if (!Number.isInteger(port) || port<1 || port>65535) throw new Error('Invalid PORT');
const script=fileURLToPath(new URL('./render.mjs',import.meta.url));
const slot=createJobSlot();
const reply=(res,status,error)=>{if (!res.destroyed && !res.writableEnded) {res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error}));}};
function assetsReady() { try {return readFileSync(new URL('../../aibyters_charts/public/vendor/aibyters-charts.js',import.meta.url),'utf8').includes('renderSnapshotPanel');} catch {return false;} }
const server=http.createServer((req,res)=>{
 if(req.method==='GET' && req.url==='/health') {const assets_ready=assetsReady();res.writeHead(assets_ready?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({assets_ready,renderer_unverified:true,formats:['docx','pdf','xlsx','pptx']}));}
 if(req.method!=='POST' || req.url!=='/v1/render') return reply(res,404,'Not found');
 if(!auth(req.headers.authorization,token)) return reply(res,401,'Unauthorized');
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) return reply(res,415,'Expected JSON');
 const job=slot.acquire(); if(!job) return reply(res,429,'Worker busy');
 let chunks=[], size=0, settled=false, child, closed, timer, bodyTimer;
 function finish() {if(settled)return false;settled=true;clearTimeout(timer);clearTimeout(bodyTimer);job.finish(child?()=>terminateTree(child,closed):null);return true;}
 bodyTimer=setTimeout(()=>{if(finish()){reply(res,408,'Request timed out');req.destroy();}},30000);
 req.on('aborted',()=>{finish();});
 res.on('close',()=>{if(!res.writableEnded)finish();});
 req.on('error',()=>{finish();});
 req.on('data',chunk=>{size+=chunk.length;if(size>1048576){chunks=[];if(finish())reply(res,413,'Request too large'); req.resume();}else if(!settled)chunks.push(chunk);});
 req.on('end',()=>{
  if(settled)return; clearTimeout(bodyTimer); let data; try {data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{finish();return reply(res,400,'Invalid request');} chunks=[];
  if(!validate(data)){finish();return reply(res,400,'Invalid request');}
  try {child=fork(script,[],{detached:process.platform!=='win32',stdio:['ignore','ignore','ignore','ipc'],serialization:'advanced',env:{...process.env,AIBYTERS_REPORT_TOKEN:''}});} catch {finish();return reply(res,500,'Render failed');}
  closed=observeChild(child);
  timer=setTimeout(()=>{if(finish())reply(res,504,'Render timed out');},90000);
  child.on('error',()=>{if(finish())reply(res,500,'Render failed');});
  child.on('exit',()=>{if(finish())reply(res,500,'Render failed');});
  child.on('message',m=>{if(!finish())return;if(!m || m.ok!==true || !Buffer.isBuffer(m.bytes) || m.bytes.length>20971520 || !/^[a-zA-Z0-9._-]+$/.test(m.filename || '') || !String(m.filename).endsWith('.'+data.format) || m.mime!==({docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pdf:'application/pdf',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})[data.format]) return reply(res,422,m?.code==='pdf_font'?'PDF font does not support the report text; configure a suitable licensed font':'Render failed'); res.writeHead(200,{'Content-Type':m.mime,'Content-Disposition':`attachment; filename="${m.filename}"`,'Content-Length':m.bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(m.bytes);});
  child.send(data, err=>{if(err && finish())reply(res,500,'Render failed');});
 });
});
server.requestTimeout=30000; server.headersTimeout=15000;
server.listen(port,host);
