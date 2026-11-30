export type PanelRunResponse<T> =
 | {name:string;modified:string;id:string;status:'complete';result:T;fetched_at:string}
 | {name:string;id:string;status:'invalidated'|'error';error:{code:string;message:string;retryable:false}};
export type ProgressiveOutcome = {status:'complete'|'cancelled'|'invalidated';failed:number;fetchedAt?:string;message?:string};
/** Run one request at a time. The caller owns the generation and state cleanup. */
export async function runProgressivePanels<T>({name,modified,ids,isCurrent,run,onResult,onError,onProgress}:{name:string;modified:string;ids:string[];isCurrent:()=>boolean;run:(id:string)=>Promise<PanelRunResponse<T>>;onResult:(id:string,result:T)=>void;onError:(id:string,message:string)=>void;onProgress:(done:number,total:number)=>void}):Promise<ProgressiveOutcome>{
 let failed=0,fetchedAt:string|undefined;
 for(let i=0;i<ids.length;i++){
  if(!isCurrent())return {status:'cancelled',failed};
  let response:PanelRunResponse<T>;
  try{response=await run(ids[i]);}catch{return isCurrent()?{status:'invalidated',failed,message:'Refresh stopped because access or the request could not be verified. Reload the page and try again.'}:{status:'cancelled',failed};}
  if(!isCurrent())return {status:'cancelled',failed};
  if(!response||response.name!==name||response.id!==ids[i]||(response.status==='complete'&&response.modified!==modified))return {status:'invalidated',failed,message:'The saved dashboard changed. Reload the page before refreshing.'};
  if(response.status==='invalidated')return {status:'invalidated',failed,message:'The dashboard or your access changed. Reload the page before refreshing.'};
  if(response.status==='error'){failed++;onError(ids[i],response.error?.message||'Panel could not be loaded.');}
  else if(response.status==='complete'){fetchedAt=response.fetched_at;onResult(ids[i],response.result);}
  else return {status:'invalidated',failed,message:'The refresh response could not be verified. Reload the page and try again.'};
  onProgress(i+1,ids.length);
 }
 return isCurrent()?{status:'complete',failed,fetchedAt}:{status:'cancelled',failed};
}
