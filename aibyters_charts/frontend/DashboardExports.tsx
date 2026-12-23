import {useEffect,useRef,useState} from 'react';
import type {DashboardContext} from './dashboard-types';

type Format='docx'|'pdf'|'xlsx'|'pptx';
type Job={job:string;status:string;progress:number;message:string;expires_at:string};
type Call=(method:string,args?:Record<string,unknown>,post?:boolean)=>Promise<any>;
const mime:Record<Format,string>={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pdf:'application/pdf',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
const active=(job:Job|null)=>!!job&&['queued','running','cancelling'].includes(job.status);

/** Read bounded bytes before constructing a browser download. */
export async function readReport(response:Response,format:Format):Promise<Blob>{
 if(!response.ok||response.headers.get('Content-Type')?.split(';')[0]!==mime[format])
  throw new Error('The report could not be downloaded. Refresh its status and try again; access or source values may have changed.');
 const maximum=20*1024*1024;
 if(Number(response.headers.get('Content-Length')||0)>maximum)throw new Error('Report exceeds the download limit.');
 const reader=response.body?.getReader();
 if(!reader)throw new Error('Report download is unavailable in this browser.');
 const chunks:Uint8Array[]= [];let bytes=0;
 try{while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.length;if(bytes>maximum)throw new Error('Report exceeds the download limit.');chunks.push(next.value);}}
 catch(error){await reader.cancel().catch(()=>{});throw error;}
 const all=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}
 const signature=new TextDecoder().decode(all.subarray(0,5));
 if(!(format==='pdf'?signature==='%PDF-':all[0]===80&&all[1]===75&&all[2]===3&&all[3]===4))throw new Error('Report file is invalid.');
 return new Blob([all],{type:mime[format]});
}

export function DashboardExports({name,modified,context,disabled,dirty,call,textError}:{name:string;modified:string;context:DashboardContext;disabled:boolean;dirty:boolean;call:Call;textError:(error:unknown)=>string}){
 const [enabled,setEnabled]=useState<boolean|null>(null),[format,setFormat]=useState<Format>('docx'),[job,setJob]=useState<Job|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[pollFailed,setPollFailed]=useState(false);
 const generation=useRef(0),currentJob=useRef<Job|null>(null),timer=useRef<ReturnType<typeof setTimeout>>(),download=useRef<AbortController|null>(null),jobFormat=useRef<Format>('docx');
 const binding=JSON.stringify([name,modified,context]);
 useEffect(()=>{
  const token=++generation.current;setJob(null);currentJob.current=null;setBusy(false);setMessage('');setPollFailed(false);setEnabled(null);
  call('export_api.get_status').then(status=>{if(token===generation.current)setEnabled(status.enabled===true)}).catch(()=>{if(token===generation.current)setEnabled(false)});
  return()=>{generation.current++;clearTimeout(timer.current);download.current?.abort();const pending=currentJob.current;currentJob.current=null;if(active(pending))void call('export_api.cancel_export',{job:pending!.job},true).catch(()=>{});};
 },[binding,call]);
 const adopt=(next:Job,token:number)=>{
  if(token!==generation.current)return;
  if(!next||typeof next.job!=='string'||!['queued','running','ready','failed','cancelled','expired','cancelling'].includes(next.status))throw new Error('Export status could not be verified.');
  clearTimeout(timer.current);currentJob.current=next;setJob(next);setMessage(next.message||'');setPollFailed(false);
  if(active(next))timer.current=setTimeout(async()=>{try{adopt(await call('export_api.get_export',{job:next.job}),token)}catch(error){if(token===generation.current){setMessage(textError(error));setBusy(false);setPollFailed(true);}}},2000);
 };
 const start=async()=>{
  const token=generation.current;setBusy(true);setMessage('Preparing report…');jobFormat.current=format;
  try{const next=await call('export_api.request_export',{name,modified,format,context},true);if(token!==generation.current){if(next?.job)void call('export_api.cancel_export',{job:next.job},true).catch(()=>{});return;}adopt(next,token);}
  catch(error){if(token===generation.current)setMessage(textError(error));}
  finally{if(token===generation.current)setBusy(false);}
 };
 const cancel=async()=>{if(!job)return;const token=++generation.current;setBusy(true);clearTimeout(timer.current);try{adopt(await call('export_api.cancel_export',{job:job.job},true),token)}catch(error){if(token===generation.current){setMessage(textError(error));setPollFailed(true);}}finally{if(token===generation.current)setBusy(false)}};
 const save=async()=>{
  if(!job)return;const token=generation.current;const controller=new AbortController();download.current=controller;setBusy(true);setMessage('Checking current access and source values…');
  try{
   const response=await fetch('/api/method/aibyters_charts.export_api.download_export',{method:'POST',credentials:'same-origin',signal:controller.signal,headers:{'Content-Type':'application/json','X-Frappe-CSRF-Token':(window as any).frappe?.csrf_token||''},body:JSON.stringify({job:job.job})});
   const blob=await readReport(response,jobFormat.current);if(token!==generation.current)return;
   const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`AI_Byters_Report.${jobFormat.current}`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage('Download started.');
  }catch(error){if(token===generation.current){setMessage(textError(error));try{adopt(await call('export_api.get_export',{job:job.job}),token)}catch{setJob(null);currentJob.current=null;}}}
  finally{if(token===generation.current){setBusy(false);download.current=null;}}
 };
 return <section className="db-exports" aria-label="Document reports"><div><strong>Management report</strong><p>{enabled===false?'Document exports are not enabled for this site.':dirty?'Save layout changes before creating a report.':'Create a report from the saved layout and current filters. Keep this dashboard open while it is prepared.'}</p></div>
  <div className="db-export-actions"><label>File format<select aria-label="Report file format" value={format} disabled={!enabled||busy||active(job)} onChange={event=>setFormat(event.target.value as Format)}><option value="docx">Word (.docx)</option><option value="pdf">PDF</option><option value="xlsx">Excel (.xlsx)</option><option value="pptx">PowerPoint (.pptx)</option></select></label>
   <button type="button" disabled={!enabled||disabled||dirty||busy||active(job)} onClick={start}>Create report</button>
   {active(job)&&<button type="button" disabled={busy||job?.status==='cancelling'} onClick={cancel}>Cancel report</button>}
   {pollFailed&&job&&<button type="button" disabled={busy} onClick={async()=>{const token=generation.current;try{adopt(await call('export_api.get_export',{job:job.job}),token)}catch(error){if(token===generation.current)setMessage(textError(error))}}}>Refresh report status</button>}
   {job?.status==='ready'&&<button type="button" disabled={busy||disabled} onClick={save}>Download report</button>}
  </div>{message&&<div role="status" aria-live="polite">{message}{active(job)&&<progress aria-label="Report progress" max={100} value={Math.max(0,Math.min(100,Number(job?.progress)||0))}/>}</div>}
 </section>;
}
