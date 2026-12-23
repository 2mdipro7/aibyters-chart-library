// Isolated charts.localhost only: exercises real Desk UI against the test fixtures.
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openBuilderBrowser} from './builder-browser.mjs';
const b=await openBuilderBrowser(), report={checks:[],screenshots:[],exceptions:b.exceptions,passed:false};
let name, otherName, fixtureSource, fixtureRole, fixtureUser;const recordNames=[];let createdRole=false,createdUser=false,createdSource=false;
// A rejected frappe.call carries the XHR; surface the server's message instead of "Object".
const api=(method,args={})=>b.evaluate(`frappe.call({method:${JSON.stringify(method)},args:${JSON.stringify(args)},type:'POST'}).then(r=>r.message,e=>{throw Error(${JSON.stringify(method)}+' failed: '+String(e?.responseText??e?.message??JSON.stringify(e)).slice(0,1500))})`);
const check=async(label,expression)=>{if(!await b.evaluate(expression))throw Error(label);report.checks.push(label)};
const photo=async filename=>{await b.screenshot(filename);report.screenshots.push(filename)};
const panel={id:'enterprise_test',title:'Enterprise test total',description:'',kind:'metric',source_doctype:'',context_fields:{date:'observed_on'},encodings:{value:'measure_0'},width:6,height:260,query:{mode:'aggregate',filters:[],group_by:[],measures:[{field:'amount',operation:'sum',label:'Revenue'}]},options:{color:'#54d9b0',legend:true,decimals:0,prefix:'',suffix:''},presentation:{}};
try{
 await b.send('Page.navigate',{url:b.base+'/app/aibyters-dashboard-builder'});
 await b.wait(`!!window.frappe && !!document.querySelector('.db')`);
 const tag=Date.now().toString(36);fixtureSource=`AI Byters Enterprise ${tag}`;fixtureRole=`Enterprise Viewer ${tag}`;fixtureUser=`enterprise-${tag}@example.invalid`;
 await api('frappe.client.insert',{doc:{doctype:'Role',role_name:fixtureRole,desk_access:1}});createdRole=true;
 await api('frappe.client.insert',{doc:{doctype:'User',email:fixtureUser,first_name:'Enterprise test viewer',enabled:1,user_type:'System User',send_welcome_email:0,new_password:process.env.FRAPPE_TEST_PASSWORD,roles:[{role:'Desk User'},{role:fixtureRole}]}});createdUser=true;
 await api('frappe.client.insert',{doc:{doctype:'DocType',name:fixtureSource,module:'AI Byters Charts',custom:1,autoname:'field:label',fields:[{fieldname:'label',label:'Label',fieldtype:'Data',reqd:1},{fieldname:'amount',label:'Revenue',fieldtype:'Currency'},{fieldname:'category',label:'Category',fieldtype:'Data'},{fieldname:'observed_on',label:'Observation date',fieldtype:'Date'}],permissions:[{role:'System Manager',read:1,write:1,create:1,delete:1},{role:fixtureRole,read:1}]}});createdSource=true;
 for(const [label,amount,observed_on] of [['One',125000,'2026-01-15'],['Two',175000,'2026-01-15'],['Three',75000,'2026-01-15'],['Four',525000,'2026-02-15']]){const record=await api('frappe.client.insert',{doc:{doctype:fixtureSource,label,amount,observed_on,...(label==='One'?{}:{category:'Assigned'})}});recordNames.push(record.name)}
 panel.source_doctype=fixtureSource;
 const d=await api('aibyters_charts.dashboard_api.save_dashboard',{config:{version:1,title:'Disposable enterprise browser test',description:'',theme:'dark',panels:[panel]}});name=d.name;const category={...panel,id:'category_test',title:'Category labels',kind:'bar',encodings:{y:'group_0',x:['measure_0']},query:{...panel.query,group_by:[{field:'category',interval:'none'}]}};const months={...category,id:'month_test',title:'Month labels',kind:'line',encodings:{x:'group_0',y:['measure_0']},query:{...category.query,group_by:[{field:'observed_on',interval:'month'}]}};const other=await api('aibyters_charts.dashboard_api.save_dashboard',{config:{version:1,title:'Disposable enterprise race test',description:'',theme:'dark',panels:[category,months]}});otherName=other.name;
 await b.evaluate(`frappe.set_route('aibyters-dashboard-builder',${JSON.stringify(name)})`);
 await b.wait(`document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
 await check('Initial aggregate shows all four fixture records',`document.querySelector('.db-panel').textContent.replaceAll(',','').includes('900000')`);
 // Hold the real sharing response until after navigating away; a stale response must not change the next dashboard's rights.
 await b.evaluate(`window.__originalCall=frappe.call;frappe.call=function(options){const result=window.__originalCall.apply(this,arguments);if(options.method==='aibyters_charts.sharing_api.set_access')return result.then(r=>new Promise(resolve=>{window.__accessRelease=()=>resolve({...r,message:{...r.message,can_edit:false}})}));return result};true`);
 await b.click('Manage access & revisions');await b.wait(`!!document.querySelector('.db-access[open]')`);
 await b.evaluate(`(()=>{const input=document.querySelector('.db-access input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(fixtureUser)});input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.db-access form').requestSubmit()})()`);
 await b.wait(`typeof window.__accessRelease==='function'`);
 await b.evaluate(`document.querySelector('[aria-label="Close access dialog"]').click();frappe.set_route('aibyters-dashboard-builder',${JSON.stringify(otherName)});true`);
 await b.wait(`frappe.get_route()[1]===${JSON.stringify(otherName)} && document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
 await b.wait(`[...document.querySelectorAll('.db-panel')].find(p=>p.querySelector('h2')?.textContent==='Category labels')?.textContent.replaceAll(' ','').includes('Notspecified')`);
 await b.wait(`[...document.querySelectorAll('.db-panel')].find(p=>p.querySelector('h2')?.textContent==='Month labels')?.textContent.replaceAll(' ','').includes('Jan2026')`);
 await check('Missing category and monthly groups have readable chart labels',`(()=>{const panels=[...document.querySelectorAll('.db-panel')];return panels.find(p=>p.querySelector('h2')?.textContent==='Category labels')?.textContent.replaceAll(' ','').includes('Notspecified') && panels.find(p=>p.querySelector('h2')?.textContent==='Month labels')?.textContent.replaceAll(' ','').includes('Jan2026')})()`);
 await photo('enterprise-labels.png');
 await b.evaluate(`(()=>{for(const p of document.querySelectorAll('.db-panel'))p.querySelector('.db-data summary')?.click()})()`);
 await check('Category and date source values remain unchanged in the table',`(()=>{const p=[...document.querySelectorAll('.db-panel')];return [...p[0].querySelectorAll('tbody tr')].some(r=>r.cells[0]?.textContent==='') && p[1].querySelector('tbody')?.textContent.includes('2026-01-01')})()`);
 await b.evaluate(`window.__accessRelease();frappe.call=window.__originalCall;true`);await b.pause(200);
 await check('Late sharing response cannot change another dashboard rights',`!document.querySelector('.db-status').textContent.includes('View only') && ![...document.querySelectorAll('.db button')].find(x=>x.textContent==='Save dashboard').disabled`);
 // Hold the second real response to observe the first panel, then cancel before releasing it.
 await b.evaluate(`window.__originalCall=frappe.call;window.__panelCalls=0;frappe.call=function(o){const r=window.__originalCall.apply(this,arguments);if(o.method==='aibyters_charts.dashboard_api.run_panel'&&o.args.name===${JSON.stringify(otherName)}){window.__panelCalls++;if(window.__panelCalls===2)return r.then(v=>new Promise(resolve=>window.__panelRelease=()=>resolve(v)))}return r};true`);
 await b.click('Refresh data');await b.wait(`typeof window.__panelRelease==='function' && document.querySelector('.db-notice')?.textContent.includes('1 of 2')`);
 await check('Progressive refresh exposes the first result while the second is pending',`document.querySelectorAll('.db-data').length===1 && !![...document.querySelectorAll('.db button')].find(x=>x.textContent==='Cancel refresh') && document.querySelector('.db-context input').disabled`);
 await b.click('Cancel refresh');await b.evaluate(`window.__panelRelease();frappe.call=window.__originalCall;true`);await b.pause(200);
 await check('Cancel clears partial results and ignores the late response',`document.querySelectorAll('.db-data').length===0 && window.__panelCalls===2 && document.querySelector('.db-notice').textContent.includes('Refresh cancelled')`);
 // Change route while a panel response is held; the late response must not reach the new dashboard.
 await b.evaluate(`window.__originalCall=frappe.call;frappe.call=function(o){const r=window.__originalCall.apply(this,arguments);if(o.method==='aibyters_charts.dashboard_api.run_panel'&&o.args.name===${JSON.stringify(otherName)})return r.then(v=>new Promise(resolve=>window.__navRelease=()=>resolve(v)));return r};true`);
 await b.click('Refresh data');await b.wait(`typeof window.__navRelease==='function'`);
 await b.evaluate(`frappe.set_route('aibyters-dashboard-builder',${JSON.stringify(name)});true`);await b.wait(`frappe.get_route()[1]===${JSON.stringify(name)} && document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
 await b.evaluate(`window.__navRelease();frappe.call=window.__originalCall;true`);await b.pause(200);
 await check('A late panel response after navigation is ignored',`document.querySelectorAll('.db-panel').length===1 && document.querySelector('.db-panel h2').textContent==='Enterprise test total' && document.querySelectorAll('.db-data').length===1`);
 await b.set('From date','2026-01-01');await b.set('To date','2026-01-31');
 await check('Changing context clears previously rendered data',`!document.querySelector('.db-data')`);
 await b.click('Refresh data');await b.wait(`document.querySelector('.db-panel')?.textContent.includes('3 source rows read')`);
 await check('Inclusive date filters return January fixture total',`document.querySelector('.db-panel').textContent.replaceAll(',','').includes('375000')`);
 await b.evaluate(`document.querySelector('.db-data summary').click()`);
 await check('Source, completeness and applied date filters are visible',`(()=>{const d=document.querySelector('.db-data details');return d.textContent.includes(${JSON.stringify(fixtureSource)}) && d.textContent.includes('Complete') && d.textContent.includes('2026-01-01') && d.textContent.includes('2026-01-31')})()`);
 await check('Accessible returned-data table has caption, column headers and a row',`!!document.querySelector('.db-data details[open] table caption') && !!document.querySelector('.db-data th[scope=col]') && document.querySelectorAll('.db-data tbody tr').length===1`);
 await b.evaluate(`window.__csvText='';window.__oldCreate=URL.createObjectURL;URL.createObjectURL=b=>{b.text().then(t=>window.__csvText=t);return window.__oldCreate(b)};document.querySelector('.db-data button').click();true`);
 await b.wait(`window.__csvText.includes('375000')`);report.checks.push('CSV download contains the returned January value');
 await photo('enterprise-data.png');
 await b.set('From date','2027-01-01');await b.set('To date','2027-01-31');await b.click('Refresh data');
 await b.wait(`document.querySelector('.db-panel')?.textContent.includes('0 source rows read')`);
 await check('No matching records replace previous data',`!document.querySelector('.db-panel').textContent.replaceAll(',','').includes('375000')`);
 await b.set('From date','');await b.set('To date','');
 await b.click('Manage access & revisions');await b.wait(`!!document.querySelector('.db-access[open]')`);
 await b.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await b.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await b.wait(`!document.querySelector('.db-access') && document.activeElement?.textContent==='Manage access & revisions'`);
 await check('Escape closes dialog and returns focus to its trigger',`document.activeElement?.textContent==='Manage access & revisions'`);
 await b.send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await b.pause(300);
 await check('Dashboard controls fit narrow viewport',`document.documentElement.scrollWidth<=innerWidth+2`);await photo('enterprise-mobile.png');
 // A bound company filter without a mapping must be rejected for this panel.
 await b.set('Company','Test company');await b.click('Refresh data');
 await b.wait(`document.querySelector('.db-panel')?.textContent.includes('Map the company context field')`);
 await check('Missing binding is visible and no previous table remains',`document.querySelector('.db-panel').textContent.includes('Missing panel mapping: company') && !document.querySelector('.db-data')`);
 const viewer=fixtureUser;
 {
   await b.send('Emulation.setDeviceMetricsOverride',{width:1400,height:1000,deviceScaleFactor:1,mobile:false});
   const latest=await api('aibyters_charts.dashboard_api.get_dashboard',{name});
   await api('aibyters_charts.sharing_api.set_access',{name,user:viewer,access:'view',modified:latest.modified});
   const sourceDoc=await api('frappe.client.get',{doctype:'DocType',name:fixtureSource});
   const adminSid=(await b.send('Network.getCookies',{urls:[b.base]})).cookies.find(c=>c.name==='sid')?.value;
   const csrf=await b.evaluate('frappe.csrf_token');
   const adminPost=async(method,args)=>{const r=await fetch(b.base+'/api/method/'+method,{method:'POST',headers:{'Content-Type':'application/json','Cookie':`sid=${adminSid}`,'X-Frappe-CSRF-Token':csrf},body:JSON.stringify(args)});if(!r.ok)throw Error(`Administrative fixture update failed (${r.status})`);const body=await r.json();if(body.exc)throw Error('Administrative fixture update failed');return body.message};
   const login=await fetch(b.base+'/api/method/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usr:viewer,pwd:process.env.FRAPPE_TEST_PASSWORD})});
   if(!login.ok)throw Error('Viewer login failed');const sid=login.headers.getSetCookie().find(c=>c.startsWith('sid='))?.split(';')[0].slice(4);if(!sid)throw Error('Viewer session missing');
   await b.send('Network.setCookie',{name:'sid',value:sid,url:b.base,httpOnly:true});await b.send('Page.navigate',{url:b.base+'/app/aibyters-dashboard-builder/'+name});
   await b.wait(`document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
   await check('Shared viewer cannot edit, save or delete',`document.querySelector('.db-status').textContent.includes('View only') && [...document.querySelectorAll('.db button')].find(x=>x.textContent==='Save dashboard').disabled && [...document.querySelectorAll('.db button')].find(x=>x.textContent==='Delete dashboard').disabled && !document.querySelector('.db-editor')`);
   await b.set('From date','2026-01-01');await b.set('To date','2026-01-31');await b.click('Refresh data');await b.wait(`document.querySelector('.db-panel')?.textContent.includes('3 source rows read')`);
   await check('Viewer runtime filters do not mark the dashboard dirty',`!document.querySelector('.db-status').textContent.includes('Unsaved')`);await photo('enterprise-viewer.png');
   sourceDoc.permissions=sourceDoc.permissions.filter(p=>p.role!==fixtureRole);await adminPost('frappe.client.save',{doc:sourceDoc});
   await b.click('Refresh data');await b.wait(`document.querySelector('.db-notice')?.textContent.includes('access changed')`);
   await check('Revoked source permissions clear prior returned data',`!document.querySelector('.db-data') && !document.querySelector('.db-panel').textContent.replaceAll(',','').includes('375000')`);
   const latestAdmin=await adminPost('aibyters_charts.dashboard_api.get_dashboard',{name});await adminPost('aibyters_charts.sharing_api.set_access',{name,user:viewer,access:'remove',modified:latestAdmin.modified});
   await b.click('Refresh data');await b.wait(`!document.querySelector('.db-data') && document.querySelector('.db-notice')?.textContent && !document.querySelector('.db-notice').textContent.includes('Refreshing')`);
   await check('Revoked dashboard access clears data and keeps edit controls disabled',`document.querySelector('.db-status').textContent.includes('View only') && !document.querySelector('.db-editor') && !document.querySelector('.db-data')`);

 }
 if(b.exceptions.length)throw Error(b.exceptions.join('\n'));report.passed=true;
}catch(error){report.error=error.stack??String(error);await photo('enterprise-failure.png').catch(()=>{});process.exitCode=1;}
finally{
 if(name){try{const login=await fetch(b.base+'/api/method/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usr:'Administrator',pwd:process.env.FRAPPE_TEST_PASSWORD})});const sid=login.headers.getSetCookie().find(c=>c.startsWith('sid='))?.split(';')[0].slice(4);await b.send('Network.setCookie',{name:'sid',value:sid,url:b.base,httpOnly:true});await b.send('Page.navigate',{url:b.base+'/app/aibyters-dashboard-builder'});await b.wait(`!!window.frappe && !!document.querySelector('.db')`);const latest=await api('aibyters_charts.dashboard_api.get_dashboard',{name});await api('aibyters_charts.dashboard_api.delete_dashboard',{name,modified:latest.modified});if(otherName){const other=await api('aibyters_charts.dashboard_api.get_dashboard',{name:otherName});await api('aibyters_charts.dashboard_api.delete_dashboard',{name:otherName,modified:other.modified})}}catch(e){report.cleanupError=String(e);process.exitCode=1;}}
 try{for(const n of recordNames)await api('frappe.client.delete',{doctype:fixtureSource,name:n});if(createdSource)await api('frappe.client.delete',{doctype:'DocType',name:fixtureSource});if(createdUser)await api('frappe.client.delete',{doctype:'User',name:fixtureUser});if(createdRole)await api('frappe.client.delete',{doctype:'Role',name:fixtureRole});}catch(e){report.cleanupError=(report.cleanupError||'')+' Fixture cleanup: '+String(e);process.exitCode=1;}
 if(report.cleanupError||b.exceptions.length){report.passed=false;process.exitCode=1;}
 writeFileSync(join(b.output,'enterprise-validation.json'),JSON.stringify(report,null,2));b.close();
}
console.log(JSON.stringify(report,null,2));
