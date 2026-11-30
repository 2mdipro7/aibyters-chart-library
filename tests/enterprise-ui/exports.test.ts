// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,createElement} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {DashboardExports,readReport} from '../../aibyters_charts/frontend/DashboardExports';

const deferred=()=>{let resolve!:(value:any)=>void;const promise=new Promise<any>(r=>{resolve=r});return {promise,resolve}};
const status=(state:string)=>({job:'job-1',status:state,progress:state==='ready'?100:0,message:state,expires_at:'later'});
let node:HTMLDivElement,root:Root;
beforeEach(()=>{vi.useFakeTimers();(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;node=document.createElement('div');document.body.append(node);root=createRoot(node)});
afterEach(async()=>{await act(async()=>root.unmount());node.remove();vi.useRealTimers();vi.restoreAllMocks()});
const error=(e:unknown)=>e instanceof Error?e.message:String(e);
async function render(call:any,name='one'){await act(async()=>root.render(createElement(DashboardExports,{name,modified:'v1',context:{},disabled:false,dirty:false,call,textError:error})))}
async function click(label:string){const button=[...node.querySelectorAll('button')].find(b=>b.textContent===label);expect(button).toBeTruthy();expect(button!.disabled).toBe(false);await act(async()=>button!.click())}

describe('report job lifecycle',()=>{
 it('cancels a late creation response after navigation without displaying its result',async()=>{
  const pending=deferred();const call=vi.fn((method:string)=>method.endsWith('get_status')?Promise.resolve({enabled:true}):method.endsWith('request_export')?pending.promise:Promise.resolve(status('cancelled')));
  await render(call);await click('Create report');await render(call,'two');
  await act(async()=>pending.resolve(status('queued')));
  expect(call).toHaveBeenCalledWith('export_api.cancel_export',{job:'job-1'},true);
  expect(node.textContent).not.toContain('Download report');expect(node.textContent).not.toContain('Cancel report');
 });
 it('ignores an in-flight poll after cancellation',async()=>{
  const poll=deferred();const call=vi.fn((method:string)=>method.endsWith('get_status')?Promise.resolve({enabled:true}):method.endsWith('request_export')?Promise.resolve(status('queued')):method.endsWith('get_export')?poll.promise:Promise.resolve(status('cancelled')));
  await render(call);await click('Create report');await act(async()=>{vi.advanceTimersByTime(2000)});await click('Cancel report');
  await act(async()=>poll.resolve(status('ready')));
  expect(node.textContent).toContain('cancelled');expect(node.textContent).not.toContain('Download report');
 });
 it('recovers polling after a network failure and shows a ready result',async()=>{
  let polls=0;const call=vi.fn((method:string)=>method.endsWith('get_status')?Promise.resolve({enabled:true}):method.endsWith('request_export')?Promise.resolve(status('queued')):++polls===1?Promise.reject(Error('Network unavailable')):Promise.resolve(status('ready')));
  await render(call);await click('Create report');await act(async()=>{vi.advanceTimersByTime(2000)});
  expect(node.textContent).toContain('Network unavailable');await click('Refresh report status');expect(node.textContent).toContain('Download report');
 });
});

const response=(chunks:Uint8Array[],type='application/pdf',length?:string)=>{
 let index=0;const cancel=vi.fn(async()=>{});return {ok:true,headers:{get:(name:string)=>name==='Content-Type'?type:name==='Content-Length'?length??null:null},body:{getReader:()=>({read:async()=>index<chunks.length?{done:false,value:chunks[index++]}:{done:true},cancel})}} as unknown as Response;
};
describe('bounded report downloads',()=>{
 it('accepts valid bytes and rejects a login/error page or wrong signature',async()=>{
  const good=new TextEncoder().encode('%PDF-1.7\n');expect((await readReport(response([good]),'pdf')).size).toBe(good.length);
  await expect(readReport(response([good],'text/html'),'pdf')).rejects.toThrow('could not be downloaded');
  await expect(readReport(response([new TextEncoder().encode('<html>')]),'pdf')).rejects.toThrow('invalid');
 });
 it('bounds both declared and actual streamed size',async()=>{
  await expect(readReport(response([],'application/pdf',String(20*1024*1024+1)),'pdf')).rejects.toThrow('limit');
  const bytes=new Uint8Array(1024*1024);await expect(readReport(response(Array(21).fill(bytes)),'pdf')).rejects.toThrow('limit');
 });
});
