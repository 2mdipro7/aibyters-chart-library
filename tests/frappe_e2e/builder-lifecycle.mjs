// Verify destructive transitions, stale saves and source changes in the real Desk shell.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openBuilderBrowser} from './builder-browser.mjs';
const b=await openBuilderBrowser(),report={checks:[],exceptions:b.exceptions,passed:false};
const name=JSON.parse(readFileSync(join(b.output,'validation.json'),'utf8')).savedName;
const api=(method,args={})=>b.evaluate(`frappe.call({method:'aibyters_charts.dashboard_api.${method}',args:${JSON.stringify(args)},type:'POST'}).then(r=>r.message)`);
const check=async(label,expression)=>{if(!await b.evaluate(expression))throw Error(label);report.checks.push(label);};
try{
 await b.send('Page.navigate',{url:b.base+'/app/aibyters-dashboard-builder/'+name});
 await b.wait(`document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
 await b.set('Description','Unsaved operator change');b.handleDialogs(false);await b.click('New');
 await check('Cancel New preserves draft and saved route',`document.querySelector('.db-intro p').textContent==='Unsaved operator change' && frappe.get_route()[1]===${JSON.stringify(name)}`);
 await b.evaluate(`frappe.set_route('aibyters-dashboards','risk')`);await b.pause(600);
 await check('Cancel Desk navigation restores dashboard with unsaved changes',`frappe.get_route()[0]==='aibyters-dashboard-builder' && document.querySelector('.db-intro p').textContent==='Unsaved operator change'`);
 b.handleDialogs(true);await b.click('New');await b.wait(`frappe.get_route().length===1 && document.querySelectorAll('.db-panel').length===0`);
 await b.reload();await b.wait(`document.querySelector('.db-status')?.textContent.includes('New draft')`);
 report.checks.push('New clears saved route and stays blank after reload');
 await b.wait(`!![...document.querySelectorAll('.db-field select option')].find(o=>o.value===${JSON.stringify(name)})`);
 await b.set('Open saved dashboard',name);await b.wait(`document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
 await b.evaluate(`document.querySelector('[aria-label="Edit Active revenue by region"]').click()`);
 await b.wait(`document.querySelector('.db-form')?.textContent.includes('Revenue')`);await b.set('Source DocType','AI Byters Demo Record');
 await check('Changing source clears only the changed panel result',`![...document.querySelectorAll('.db-panel')].find(p=>p.querySelector('h2').textContent==='Active revenue by region').querySelector('svg') && [...document.querySelectorAll('.db-panel')].find(p=>p.querySelector('h2').textContent==='Total revenue').textContent.includes('900,000')`);
 await b.click('New');await b.set('Open saved dashboard',name);await b.wait(`document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
 const saved=await api('get_dashboard',{name});await api('save_dashboard',{name,modified:saved.modified,config:{...saved.config,description:'Concurrent server change'}});
 await b.set('Description','Stale operator change');await b.click('Save dashboard');
 await b.wait(`document.querySelector('.db-notice')?.textContent.includes('reload before saving')`);
 const current=await api('get_dashboard',{name});if(current.config.description!=='Concurrent server change')throw Error('Stale save overwrote server');
 report.checks.push('Conflicting save shows a readable error and preserves server version');
 await b.evaluate('frappe.hide_msgprint()');await b.click('New');
 const copy=await api('save_dashboard',{config:{...saved.config,title:'Disposable lifecycle dashboard'}});
 await b.evaluate(`frappe.set_route('aibyters-dashboard-builder',${JSON.stringify(copy.name)})`);
 await b.wait(`document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
 await b.click('Delete dashboard');await b.wait(`frappe.get_route().length===1 && document.querySelector('.db-notice')?.textContent.includes('Dashboard deleted')`);
 if((await api('list_dashboards')).some(d=>d.name===copy.name))throw Error('Delete retained document');
 report.checks.push('Delete removes saved configuration and clears its route');
 // Restore the reviewed screenshot dashboard's description without touching records.
 const latest=await api('get_dashboard',{name});await api('save_dashboard',{name,modified:latest.modified,config:saved.config});
 if(b.exceptions.length)throw Error(b.exceptions.join('\n'));report.passed=true;
}catch(error){report.error=error.stack??String(error);await b.screenshot('lifecycle-failure.png').catch(()=>{});process.exitCode=1;}
finally{writeFileSync(join(b.output,'lifecycle-validation.json'),JSON.stringify(report,null,2));b.close();}
console.log(JSON.stringify(report,null,2));
