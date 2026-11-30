const labels = {company:'Company',branch:'Branch',from_date:'From',to_date:'To'};
const humanize = value => String(value).replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim().replace(/^\w/, c=>c.toUpperCase());
const display = value => Array.isArray(value) ? value.map(display).join(', ') : typeof value==='string' ? `“${value}”` : String(value);
const operators = {'=':'is','!=':'is not','>':'is greater than','>=':'is at least','<':'is less than','<=':'is at most','in':'is one of','not in':'is not one of','like':'matches','not like':'does not match','is':'is'};
function nextDate(value) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
 const d = new Date(value+'T00:00:00Z');
 if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0,10)!==value) return null;
 d.setUTCDate(d.getUTCDate()+1); return d.toISOString().slice(0,10);
}
function isContextFilter(filter,panel,context) {
 if (!Array.isArray(filter) || filter.length!==3) return false;
 const [field,op,value]=filter, bindings=panel.context_fields || {};
 return Object.entries(context).some(([key,v])=>{
  const binding=key==='from_date'||key==='to_date'?'date':key;
  if (!bindings[binding] || bindings[binding]!==field) return false;
  if (key==='from_date') return op==='>=' && value===v;
  if (key==='to_date') return op==='<=' && value===v || op==='<' && value===nextDate(v);
  return (key==='company'||key==='branch') && op==='=' && value===v;
 });
}
export function reportSubtitle(snapshot) {
 const context=Object.entries(snapshot.context).map(([key,value])=>`${labels[key] || humanize(key)}: ${String(value)}`).join('; ') || 'Current access scope';
 return [snapshot.config.description,`Scope: ${context}`,`Observed ${snapshot.started_at} to ${snapshot.completed_at} (bounded observation interval)`,`Snapshot: ${snapshot.snapshot_id}`].filter(Boolean).join(' · ');
}
export function chartSource(panel,result,snapshotContext=result.metadata.context || {}) {
 const metadata=result.metadata;
 const context=Object.fromEntries(Object.entries(snapshotContext).filter(([key,value])=>metadata.context?.[key]===value));
 const explicitCount=Array.isArray(panel.query?.filters)?panel.query.filters.length:0;
 const filters=metadata.filters.filter((f,i)=>i<explicitCount || !isContextFilter(f,panel,context)).map(f=>{
  if (!Array.isArray(f) || f.length!==3) throw Error('Invalid source filter');
  return `${humanize(f[0])} ${operators[f[1]] || f[1]} ${display(f[2])}`;
 });
 const parts=[metadata.source_doctype,`${result.row_count} source records read`];
 if (metadata.metric?.unit) parts.push(`Unit: ${metadata.metric.unit}`);
 if (filters.length) parts.push(`Filters: ${filters.join('; ')}`);
 parts.push(`Refreshed: ${metadata.fetched_at}`);
 return parts.join(' · ');
}
