import {fork} from 'node:child_process';
import {writeFile,mkdir} from 'node:fs/promises';
import {validate} from '../validation.mjs';
const base={description:'Fictional orders',source_doctype:'Order',width:12,height:400,query:{mode:'records',filters:[],group_by:[],measures:[]},options:{color:'#209f88',legend:true,decimals:0,prefix:'',suffix:''},presentation:{}};
const panels=[{...base,id:'count',title:'Order count',kind:'metric',encodings:{value:'amount'}},{...base,id:'bar',title:'Orders by category',kind:'bar',encodings:{y:'category',x:'amount'}}];
const results=panels.map((p,i)=>({id:p.id,result:{spec:{kind:p.kind,title:p.title,encodings:p.encodings},frame:{fields:i?[{key:'category',label:'Category',type:'string'},{key:'amount',label:'Amount',type:'number'}]:[{key:'amount',label:'Count',type:'number'}],rows:i?[{category:'Alpha',amount:4},{category:'Beta',amount:7}]:[{amount:11}]},warnings:[],plan:'public',row_count:i?2:1,metadata:{source_doctype:'Order',filters:[],context:{},fetched_at:'2026-01-01T00:00:00Z',query_engine:'records',complete:true}}}));
const snapshot={snapshot_version:1,name:'fictional',modified:'2026-01-01',config:{version:1,title:'Fictional report',description:'Example',theme:'light',panels},context:{},results,started_at:'2026-01-01T00:00:00Z',completed_at:'2026-01-01T00:01:00Z',consistency:'bounded_observation_interval',stored:false,snapshot_id:'sha256:'+'a'.repeat(64)};
await mkdir(new URL('../../../visual/report-worker/',import.meta.url),{recursive:true});
for(const format of ['docx','pdf','xlsx','pptx']){
 if(!validate({format,snapshot}))throw Error('fixture invalid');
 const result=await new Promise((resolve,reject)=>{const c=fork(new URL('../render.mjs',import.meta.url),[],{serialization:'advanced',stdio:['ignore','inherit','inherit','ipc']});c.on('message',resolve);c.on('error',reject);c.send({format,snapshot});});
 if(!result.ok)throw Error(`${format} failed: ${result.code}`);await writeFile(new URL(`../../../visual/report-worker/fixture.${format}`,import.meta.url),result.bytes);console.log(format,result.bytes.length,result.bytes.subarray(0,4).toString('hex'));
}
