import { timingSafeEqual } from 'node:crypto';
const formats = new Set(['docx','pdf','xlsx','pptx']);
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const keys = (x, allow) => obj(x) && Object.keys(x).every(k => allow.includes(k));
const text = (x, max = 300) => typeof x === 'string' && x.length > 0 && x.length <= max;
const date = x => text(x, 64) && Number.isFinite(Date.parse(x));
const scalar = x => x === null || typeof x === 'boolean' || typeof x === 'string' && x.length <= 4096 || typeof x === 'number' && Number.isFinite(x);
const safeValue = (x, depth=0) => depth <= 8 && (scalar(x) || Array.isArray(x) && x.length <= 1000 && x.every(v => safeValue(v,depth+1)) || obj(x) && Object.keys(x).length <= 100 && Object.entries(x).every(([k,v]) => k.length <= 200 && safeValue(v,depth+1)));
export function auth(header, token) { const value = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : ''; const a = Buffer.from(value), b = Buffer.from(token); return a.length === b.length && timingSafeEqual(a,b); }
export function validate(input) {
 if (!keys(input,['format','snapshot']) || !formats.has(input.format)) return false;
 const s=input.snapshot;
 if (!keys(s,['snapshot_version','name','modified','config','context','results','started_at','completed_at','consistency','stored','snapshot_id']) || s.snapshot_version!==1 || !text(s.name) || !text(s.modified,100) || !date(s.started_at) || !date(s.completed_at) || Date.parse(s.started_at)>Date.parse(s.completed_at) || s.consistency!=='bounded_observation_interval' || s.stored!==false || !/^sha256:[a-f0-9]{64}$/.test(s.snapshot_id)) return false;
 const c=s.config;
 if (!keys(c,['version','title','description','theme','context','panels']) || c.version!==1 || !text(c.title) || typeof c.description!=='string' || c.description.length>4096 || !['dark','light'].includes(c.theme) || !Array.isArray(c.panels) || c.panels.length<1 || c.panels.length>12 || !obj(s.context) || !safeValue(s.context) || !safeValue(c.context ?? {})) return false;
 if (!Array.isArray(s.results) || s.results.length!==c.panels.length) return false;
 const ids=new Set();
 for (const p of c.panels) {
  if (!keys(p,['id','title','description','kind','source_doctype','context_fields','encodings','width','height','query','options','presentation','metric']) || !text(p.id,100) || ids.has(p.id) || !text(p.title) || typeof p.description!=='string' || p.description.length>4096 || !text(p.kind,100) || !text(p.source_doctype,200) || !obj(p.encodings) || !keys(p.options,['color','legend','decimals','prefix','suffix']) || !keys(p.query,['mode','filters','group_by','measures']) || !obj(p.presentation) || !safeValue(p)) return false;
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(p.id) || ![3,4,6,8,12].includes(p.width) || !Number.isInteger(p.height) || p.height<180 || p.height>600 || !/^#[0-9a-f]{6}$/i.test(p.options.color) || typeof p.options.legend!=='boolean' || !Number.isInteger(p.options.decimals) || p.options.decimals<0 || p.options.decimals>6 || typeof p.options.prefix!=='string' || p.options.prefix.length>12 || typeof p.options.suffix!=='string' || p.options.suffix.length>12 || !Object.values(p.presentation).every(v=>typeof v==='string' || typeof v==='boolean' || typeof v==='number' && Number.isFinite(v)) || !Object.values(p.encodings).every(v=>typeof v==='string' || Array.isArray(v) && v.every(x=>typeof x==='string'))) return false;
  ids.add(p.id);
  const matches=s.results.filter(v=>v?.id===p.id); if (matches.length!==1 || !keys(matches[0],['id','result'])) return false;
  const r=matches[0].result;
  if (!keys(r,['spec','frame','warnings','plan','row_count','metadata']) || !keys(r.spec,['kind','title','encodings','presentation','description']) || r.spec.kind!==p.kind || r.spec.title!==p.title || JSON.stringify(r.spec.encodings)!==JSON.stringify(p.encodings) || JSON.stringify(r.spec.presentation ?? {})!==JSON.stringify(p.presentation) || !keys(r.frame,['fields','rows']) || !Array.isArray(r.frame.fields) || r.frame.fields.length<1 || r.frame.fields.length>100 || !Array.isArray(r.frame.rows) || r.frame.rows.length>1000 || !Array.isArray(r.warnings) || r.warnings.length || !Number.isSafeInteger(r.row_count) || r.row_count<0 || !text(r.plan,10000) || !keys(r.metadata,['metric','source_doctype','filters','context','fetched_at','query_engine','complete']) || r.metadata.complete!==true || r.metadata.source_doctype!==p.source_doctype || !date(r.metadata.fetched_at) || !['database','records'].includes(r.metadata.query_engine) || !Array.isArray(r.metadata.filters) || !obj(r.metadata.context) || !safeValue(r)) return false;
  const f=new Set(); for (const field of r.frame.fields) { if (!keys(field,['key','label','type']) || !text(field.key,200) || f.has(field.key) || !text(field.label,300) || !text(field.type,100)) return false; f.add(field.key); }
  if (!r.frame.rows.every(row => obj(row) && Object.keys(row).every(k=>f.has(k) && scalar(row[k])))) return false;
 }
 return true;
}
