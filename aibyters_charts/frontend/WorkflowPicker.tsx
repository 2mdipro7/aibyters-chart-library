import {useEffect,useState} from 'react';

type Workflow={id:string;title:string;source_doctype:string;panel_count:number};
export function WorkflowPicker({call,onSelect,disabled}:{call:(method:string,args?:Record<string,unknown>,post?:boolean)=>Promise<any>;onSelect:(id:string)=>void;disabled:boolean}){
 const [items,setItems]=useState<Workflow[]>([]);
 useEffect(()=>{let active=true;call('metric_api.list_workflows').then(r=>{if(active)setItems(r.workflows||[])}).catch(()=>{});return()=>{active=false}},[call]);
 if(!items.length)return null;
 return <label className="db-field"><span>Start a workflow</span><select value="" disabled={disabled} onChange={e=>{if(e.target.value)onSelect(e.target.value)}}><option value="">Choose a workflow</option>{items.map(w=><option key={w.id} value={w.id}>{w.title} · {w.panel_count} panels</option>)}</select><small>Uses records you can read. Review the draft before saving.</small></label>;
}
