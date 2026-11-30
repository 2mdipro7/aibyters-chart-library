// Actual Premium field binding; entitlement is provisioned/restored by the test harness.
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openBuilderBrowser} from './builder-browser.mjs';
const b=await openBuilderBrowser();
const report={checks:[],exceptions:b.exceptions,passed:false};
const panel=title=>`[...document.querySelectorAll('.db-panel')].find(p=>p.querySelector('h2').textContent===${JSON.stringify(title)})`;
const check=async(name,expression)=>{if(!await b.evaluate(expression))throw Error(name);report.checks.push(name);};
try {
  await b.send('Page.navigate',{url:b.base+'/app/aibyters-dashboard-builder'});
  await b.wait('!!window.frappe?.call');
  // Frappe keeps site configuration in process memory for up to 60 seconds.
  for(let attempt=0;attempt<80;attempt++){
    const ready=await b.evaluate(`frappe.call({method:'aibyters_charts.api.get_catalog'}).then(r=>r.message.plan==='premium')`);
    if(ready)break;
    if(attempt===79)throw Error('Temporary Premium entitlement was not observed');
    await b.pause(1000);
  }
  await b.reload();
  await b.wait(`!![...document.querySelectorAll('.db-field')].find(e=>e.firstElementChild.textContent==='Dashboard title')`);
  await b.set('Dashboard title','Materials research & process quality');
  await b.set('Description','48 stored measurements · candidate screening, distributions and process stability');
  const add=async(kind,title)=>{
    await b.click('+ Add panel');
    await b.wait(`!!document.querySelector('.db-form option[value="${kind}"]:not(:disabled)')`);
    await b.set('Panel title',title);await b.set('Chart type',kind);await b.set('Width','6');await b.set('Height (px)','420');
    await b.set('Source DocType','AI Byters Research Record');
    await b.wait(`document.querySelector('.db-form')?.textContent.includes('Strength')`);
  };
  const preview=async(title)=>{
    await b.click('Preview panel');await b.wait(`${panel(title)}?.textContent.includes('48 source rows read')`);
    await check(title+' renders from 48 DocType records',`${panel(title)}.querySelectorAll('svg').length>0 && !${panel(title)}.textContent.includes('could not be rendered')`);
  };
  await add('volcano','Candidate screening');
  await b.set('Log₂ effect','log2_effect');await b.set('−log₁₀ adjusted p','neg_log10_p');await b.set('Id (optional)','candidate');await b.set('Name (optional)','candidate');
  await b.set('−log₁₀ adjusted p threshold','1.3');await b.set('Absolute log₂ effect threshold','1');await preview('Candidate screening');
  await add('violin','Strength by formulation');await b.set('Group','experiment');await b.set('Value','strength');await b.set('Bandwidth','0.3');await preview('Strength by formulation');
  await add('control','Process stability');await b.set('Time','sample_index');await b.set('Value','strength');await b.set('Mean','53');await b.set('Lower control limit','49');await b.set('Upper control limit','57');await preview('Process stability');
  await add('box_plot','Formulation spread');await b.set('Group','experiment');await b.set('Value','strength');await preview('Formulation spread');
  await b.click('Save dashboard');
  await b.wait(`frappe.get_route()[0]==='aibyters-dashboard-builder' && !!frappe.get_route()[1] && frappe.get_route()[1]!=='new' && document.querySelector('.db-status')?.textContent.includes('Saved') && document.querySelector('.db-notice')?.textContent==='Dashboard saved.'`);
  const name=await b.evaluate('frappe.get_route()[1]');report.savedName=name;
  const run=await b.evaluate(`frappe.call({method:'aibyters_charts.dashboard_api.run_dashboard',args:{name:${JSON.stringify(name)}}}).then(r=>r.message)`);
  if(run.results.some(r=>r.error||r.result.frame.rows.length!==48))throw Error('Advanced panel persisted execution differs');
  const volcano=run.results[0].result;
  if(volcano.spec.presentation.pThreshold!==1.3||volcano.frame.rows[0].log2_effect!==0)throw Error('Volcano units or thresholds differ');
  report.checks.push('All four saved advanced panels retain bindings, thresholds and 48 records');
  await b.click('View dashboard');await b.send('Emulation.setDeviceMetricsOverride',{width:1700,height:1500,deviceScaleFactor:1,mobile:false});
  await b.screenshot('frappe-bound-research.png');
  await b.reload();await b.wait(`document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
  await check('Premium route reload queries all advanced panels again',`document.querySelectorAll('.db-meta').length===4 && !document.querySelector('.db-error')`);
  await b.click('View dashboard');await b.send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await b.pause(300);
  await check('Advanced dashboard fits mobile without overflow',`document.documentElement.scrollWidth<=innerWidth+2 && [...document.querySelectorAll('.db-panel')].every(p=>p.scrollWidth<=p.clientWidth+2)`);
  await b.screenshot('frappe-bound-research-mobile.png');
  if(b.exceptions.length)throw Error(b.exceptions.join('\n'));report.passed=true;
}catch(error){report.error=error.stack??String(error);await b.screenshot('premium-failure.png').catch(()=>{});process.exitCode=1;}
finally{writeFileSync(join(b.output,'premium-validation.json'),JSON.stringify(report,null,2));b.close();}
console.log(JSON.stringify(report,null,2));
