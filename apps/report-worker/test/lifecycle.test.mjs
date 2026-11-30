import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {createJobSlot,observeChild,terminateTree} from '../lifecycle.mjs';

test('slot remains owned through cleanup; late completion cannot release a later job',async()=>{
 const slot=createJobSlot(),first=slot.acquire();let complete;const pending=new Promise(r=>complete=r);
 assert.equal(first.finish(()=>pending),true);assert.equal(slot.acquire(),null);assert.equal(first.finish(),false);
 complete();await delay(0);const second=slot.acquire();assert.ok(second);assert.equal(first.finish(),false);assert.equal(slot.acquire(),null);second.finish();assert.ok(slot.acquire());
});
test('cleanup failure leaves worker busy',async()=>{
 const slot=createJobSlot(),job=slot.acquire();job.finish(()=>Promise.reject(Error('failed')));await delay(0);assert.equal(slot.acquire(),null);
});
for(const reason of ['timeout','disconnect']) test(`${reason} kills a live child tree before slot release`,{timeout:15000},async()=>{
 const slot=createJobSlot(), job=slot.acquire();
 const child=fork(new URL('./fixtures/tree.mjs',import.meta.url),[],{detached:process.platform!=='win32',stdio:['ignore','ignore','ignore','ipc']});
 const closed=observeChild(child);const [{pid}]=await once(child,'message');
 const event=reason==='timeout'?new Promise(resolve=>setTimeout(resolve,20)):Promise.resolve();
 await event;
 let cleanupError;let done;
 const cleanupDone=new Promise(resolve=>{done=resolve;});
 assert.equal(job.finish(()=>{const p=terminateTree(child,closed);p.then(done,error=>{cleanupError=error;done();});return p;}),true);
 assert.equal(slot.acquire(),null);
 await cleanupDone;if(cleanupError)throw cleanupError;
 try { process.kill(pid,0); assert.fail('Descendant survived cleanup'); } catch(error) { if(error.code!=='ESRCH') throw error; }
 await delay(0);const next=slot.acquire();assert.ok(next);next.finish();
});
