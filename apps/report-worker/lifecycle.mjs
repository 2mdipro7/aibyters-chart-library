import { spawn } from 'node:child_process';

// A cleanup failure deliberately leaves the slot occupied: the process tree is not known to be gone.
export function createJobSlot() {
 let owner = null;
 return {
  acquire() {
   if (owner) return null;
   const job = {done:false}; owner=job;
   return {
    finish(cleanup) {
     if (job.done) return false;
     job.done=true;
     if (!cleanup) { if (owner===job) owner=null; return true; }
     let pending;
     try { pending=cleanup(); } catch { return true; }
     Promise.resolve(pending).then(()=>{if(owner===job) owner=null;},()=>{});
     return true;
    }
   };
  }
 };
}

// Subscribe immediately after fork so close cannot be missed during cleanup.
export function observeChild(child) {
 return new Promise(resolve => child.once('close',resolve));
}
export async function terminateTree(child,closed) {
 if (!child.pid) { await closed; return; }
 if (process.platform==='win32') {
  const code = await new Promise((resolve,reject)=>{
   const killer=spawn('taskkill',['/pid',String(child.pid),'/t','/f'],{stdio:'ignore',windowsHide:true});
   killer.once('error',reject); killer.once('close',resolve);
  });
  if (code!==0) throw Error('Could not confirm process-tree termination');
 } else {
  try {process.kill(-child.pid,'SIGKILL');}
  catch(error) { if (error.code!=='ESRCH') throw error; }
 }
 await closed;
 if (process.platform!=='win32') {
  const deadline=Date.now()+5000;
  while (true) {
   try { process.kill(-child.pid,0); }
   catch(error) { if (error.code==='ESRCH') break; throw error; }
   if (Date.now()>=deadline) throw Error('Could not confirm process-group termination');
   await new Promise(resolve=>setTimeout(resolve,25));
  }
 }
}
