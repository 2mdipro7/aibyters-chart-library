import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chartSource,reportSubtitle} from '../report-notes.mjs';
const context={branch:'Dhaka',from_date:'2026-01-01',to_date:'2026-12-31'};
const snapshot={config:{description:'Monthly report'},context,started_at:'2026-01-01T00:00:00Z',completed_at:'2026-12-31T12:00:00Z',snapshot_id:'sha256:abc'};
const panel={context_fields:{branch:'branch',date:'posting_date'},query:{filters:[{field:'status',operator:'in',value:['Open','Pending']},{field:'amount',operator:'>=',value:100}]}};
const result={row_count:568,metadata:{source_doctype:'CU Member',unit:'ignored',metric:{unit:'members',definition:'internal description'},fetched_at:'2026-12-31T12:00:00Z',context,filters:[['status','in',['Open','Pending']],['amount','>=',100],['branch','=','Dhaka'],['posting_date','>=','2026-01-01'],['posting_date','<','2027-01-01'],['region','!=','North']]}};
test('scope and source preserve business dates, units and independent filters',()=>{
 const subtitle=reportSubtitle(snapshot); assert.match(subtitle,/Branch: Dhaka; From: 2026-01-01; To: 2026-12-31/);assert.equal((subtitle.match(/sha256:abc/g)||[]).length,1);
 const source=chartSource(panel,result);assert.match(source,/CU Member · 568 source records read · Unit: members/);assert.match(source,/Status is one of “Open”, “Pending”/);assert.match(source,/Amount is at least 100/);assert.match(source,/Region is not “North”/);assert.doesNotMatch(source,/Posting date|branch|internal description|sha256/i);
});
test('empty context means current access scope',()=>{assert.match(reportSubtitle({...snapshot,context:{}}),/Scope: Current access scope/);});
test('source values remain literal text, with no interpretation',()=>{
 const malicious='<img src=x onerror=alert(1)>';const r=structuredClone(result);r.metadata.filters=[['member_name','like',malicious],['status','not in',['A','B']]];const p={query:{filters:[{},{}]}};
 const source=chartSource(p,r);assert.ok(source.includes(malicious));assert.match(source,/Status is not one of “A”, “B”/);
});

test('a panel context mismatch cannot suppress its applied filters',()=>{const r=structuredClone(result);r.metadata.context.branch='Chattogram';r.metadata.filters[2][2]='Chattogram';assert.match(chartSource(panel,r,context),/Branch is “Chattogram”/);});
