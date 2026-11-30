// Create, bind and customize a dashboard through actual Desk controls.
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openBuilderBrowser} from './builder-browser.mjs';
const b=await openBuilderBrowser();
const report={checks:[],exceptions:b.exceptions,passed:false};
const check=async(name,expression)=>{if(!await b.evaluate(expression))throw Error(name);report.checks.push(name);};
const panelText=title=>`[...document.querySelectorAll('.db-panel')].find(p=>p.querySelector('h2').textContent===${JSON.stringify(title)})?.textContent`;
const api=async(method,args={})=>b.evaluate(`frappe.call({method:${JSON.stringify(method)},args:${JSON.stringify(args)},type:'POST'}).then(r=>r.message)`);
let savedName;
try {
  await b.send('Page.navigate',{url:b.base+'/app/aibyters-dashboard-builder/new/research'});
  await b.wait(`document.querySelectorAll('.db-panel').length===8`);
  await check('Research template starts with eight unbound panels and no example values',`![...document.querySelectorAll('.db-panel')].some(p=>p.querySelector('svg')) && document.querySelector('.db-status').textContent.includes('New draft')`);
  await b.click('New');
  await b.set('Dashboard title','Revenue and risk overview');
  await b.set('Description','Live DocType records · regional performance and exposure');

  const add=async(kind,title,width=6)=>{
    await b.click('+ Add panel');
    await b.wait(`!![...document.querySelectorAll('.db-field')].find(e=>e.firstElementChild.textContent==='Chart type')?.querySelector('option[value="${kind}"]')`);
    await b.set('Panel title',title);await b.set('Chart type',kind);await b.set('Width',String(width));if(kind==='metric')await b.set('Height (px)','180');
    await b.set('Source DocType','AI Byters Dashboard Record');
    await b.wait(`document.querySelector('.db-form')?.textContent.includes('Revenue')`);
  };
  const summarize=async(group,operation='sum',measure='amount')=>{
    await b.set('Data mode','aggregate');
    if(group){await b.click('+ Add group');await b.set('Group 1',group);}
    await b.click('+ Add measure');await b.set('Measure 1',operation);
    if(operation!=='count')await b.set('Numeric field',measure);
    await b.set('Measure label',operation==='count'?'Accounts':'Revenue');
  };
  const preview=async(title)=>{await b.click('Preview panel');await b.wait(`${panelText(title)}?.includes('source rows read')`);};

  await add('metric','Total revenue',4);await summarize();await b.set('Value','measure_0');await b.set('Prefix','$');await b.set('Decimal places','0');await preview('Total revenue');
  await check('Revenue metric totals six permission-filtered source rows',`${panelText('Total revenue')}?.replaceAll(',', '').includes('900000') && ${panelText('Total revenue')}?.includes('6 source rows read')`);
  await add('metric','Accounts reviewed',4);await summarize(null,'count');await b.set('Value','measure_0');await b.set('Decimal places','0');await preview('Accounts reviewed');
  await add('metric','Average account revenue',4);await summarize(null,'avg');await b.set('Value','measure_0');await b.set('Prefix','$');await b.set('Decimal places','0');await preview('Average account revenue');
  await check('Editing another panel preserves previously loaded results',`${panelText('Total revenue')}?.replaceAll(',', '').includes('900000') && ${panelText('Average account revenue')}?.replaceAll(',', '').includes('150000')`);

  await add('bar','Active revenue by region',8);await summarize('region');await b.set('Value',['measure_0']);await b.set('Category','group_0');
  await b.click('+ Add filter');await b.set('Filter 1 field','status');await b.set('Value','Active');await b.set('Prefix','$');await b.set('Decimal places','0');await b.set('Color','#5bbbd0');await b.set('Height (px)','340');await preview('Active revenue by region');
  await check('Typed filter and grouped sum render three regional bars',`[...document.querySelectorAll('.db-panel')].find(p=>p.querySelector('h2').textContent==='Active revenue by region').querySelectorAll('.recharts-bar-rectangle').length===3`);
  await add('histogram','Account revenue distribution',4);await b.set('Value','amount');await b.set('Number of bins','5');await b.set('Height (px)','340');await preview('Account revenue distribution');
  await add('risk_matrix','Account risk landscape',8);await b.set('Name','label');await b.set('Id (optional)','risk_id');await b.set('Likelihood','likelihood');await b.set('Impact','impact');await b.set('Height (px)','460');await preview('Account risk landscape');
  await check('Free risk matrix renders six named source records',`[...document.querySelectorAll('.db-panel')].find(p=>p.querySelector('h2').textContent==='Account risk landscape').querySelectorAll('[title]').length===6`);
  await add('donut','Regional revenue mix',4);await summarize('region');await b.set('Name','group_0');await b.set('Value','measure_0');await b.set('Height (px)','460');await preview('Regional revenue mix');
  await b.click('Save dashboard');await b.wait(`frappe.get_route()[0]==='aibyters-dashboard-builder' && frappe.get_route()[1] && frappe.get_route()[1]!=='new' && document.querySelector('.db-status').textContent.includes('Saved')`);
  savedName=await b.evaluate(`frappe.get_route()[1]`);
  const saved=await api('aibyters_charts.dashboard_api.get_dashboard',{name:savedName});
  if(saved.config.panels.length!==7||saved.config.panels[3].query.filters[0].value!=='Active'||saved.config.panels[3].options.color!=='#5bbbd0')throw Error('Saved typed configuration differs');
  report.checks.push('Seven panels, field bindings, filter and color persisted through API');
  const run=await api('aibyters_charts.dashboard_api.run_dashboard',{name:savedName});
  const bar=run.results.find(r=>r.id===saved.config.panels[3].id).result;
  if(bar.frame.rows.reduce((n,r)=>n+r.measure_0,0)!==535000)throw Error('Grouped filtered revenue must total535000');
  report.checks.push('Grouped revenue exactly reconciles with filtered database records');
  await b.click('View dashboard');await b.send('Emulation.setDeviceMetricsOverride',{width:1700,height:1700,deviceScaleFactor:1,mobile:false});
  await b.screenshot('frappe-bound-dashboard.png');
  await b.reload();await b.wait(`document.querySelector('.db-notice')?.textContent.includes('Dashboard loaded and refreshed')`);
  await check('Saved route survives refresh and automatically reloads live data',`document.querySelectorAll('.db-panel').length===7 && ${panelText('Total revenue')}?.replaceAll(',', '').includes('900000')`);
  await b.click('View dashboard');
  await api('frappe.client.set_value',{doctype:'AI Byters Dashboard Record',name:'Account 1',fieldname:'amount',value:126000});
  await b.click('Refresh data');
  // A first-panel value is visible before the remaining progressive requests finish.
  await b.wait(`document.querySelector('.db-notice')?.textContent==='Dashboard refreshed.'`);
  await check('Completed refresh includes the changed revenue value',`${panelText('Total revenue')}?.replaceAll(',', '').includes('901000')`);
  report.checks.push('Refresh reflects an actual changed DocType record');
  await api('frappe.client.set_value',{doctype:'AI Byters Dashboard Record',name:'Account 1',fieldname:'amount',value:125000});
  await b.click('Refresh data');await b.wait(`document.querySelector('.db-notice')?.textContent==='Dashboard refreshed.'`);
  await check('Completed refresh restores the original source total',`${panelText('Total revenue')}?.replaceAll(',', '').includes('900000')`);
  await b.click('Edit dashboard');await b.set('Theme','light');
  await check('Changing the theme keeps live panel results',`document.querySelector('.db--light') && ${panelText('Total revenue')}?.replaceAll(',', '').includes('900000')`);
  await b.set('Theme','dark');
  await b.evaluate(`document.querySelector('[aria-label="Edit Active revenue by region"]').click()`);
  await b.wait(`document.querySelector('.db-editor-title h2')?.textContent==='Active revenue by region'`);
  await b.screenshot('frappe-dashboard-builder.png');
  await b.send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await b.pause(400);
  await check('Builder fits a 390px viewport',`document.documentElement.scrollWidth<=innerWidth+2 && [...document.querySelectorAll('.db,.db-panel,.db-editor')].every(e=>e.scrollWidth<=e.clientWidth+2)`);
  await b.screenshot('frappe-dashboard-builder-mobile.png');
  await b.click('View dashboard');await check('Bound dashboard fits a 390px viewport',`document.documentElement.scrollWidth<=innerWidth+2`);
  await b.screenshot('frappe-bound-dashboard-mobile.png');
  if(b.exceptions.length)throw Error(b.exceptions.join('\n'));
  report.passed=true;
} catch(error){report.error=error.stack??String(error);await b.screenshot('builder-failure.png').catch(()=>{});process.exitCode=1;}
finally{if(savedName)await api('frappe.client.set_value',{doctype:'AI Byters Dashboard Record',name:'Account 1',fieldname:'amount',value:125000}).catch(()=>{});report.savedName=savedName;writeFileSync(join(b.output,'validation.json'),JSON.stringify(report,null,2));b.close();}
console.log(JSON.stringify(report,null,2));
