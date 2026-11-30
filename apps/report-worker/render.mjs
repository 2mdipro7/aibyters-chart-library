import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { exportChartDocument } from '@aibyters/documents';
import { chartSource, reportSubtitle } from './report-notes.mjs';
const vendor=new URL('../../aibyters_charts/public/vendor/',import.meta.url);
const asset=async name=>readFile(new URL(name,vendor),'utf8');
// Keep the child alive briefly after delivery so the parent can terminate its process tree.
const sendResult=message=>{setTimeout(()=>process.exit(0),15000);process.send(message);};
process.on('message',async ({format,snapshot})=>{
 let browser, stage='assets';
 try {
  const [script,css,theme]=await Promise.all(['aibyters-charts.js','aibyters-charts.css','aibyters-theme.css'].map(asset));
  stage='browser';browser=await chromium.launch({headless:true,chromiumSandbox:true});
  const context=await browser.newContext({viewport:{width:720,height:420},deviceScaleFactor:2,serviceWorkers:'block'});
  await context.route('**/*',route=>route.abort());
  const page=await context.newPage(); let failure=false;
  page.on('pageerror',()=>{failure=true;});
  await page.setContent('<!doctype html><html><head></head><body style="margin:0"><div id="chart" style="width:720px;height:420px;overflow:hidden;padding:20px;box-sizing:border-box"></div></body></html>');
  await page.addStyleTag({content:theme}); await page.addStyleTag({content:css}); await page.addStyleTag({content:'.vi-export-button { visibility: hidden !important; } #chart .vi-kpi-value { font-size: 48px !important; }'}); await page.addScriptTag({content:script});
  const charts=[];
  for (const panel of snapshot.config.panels) {
   stage='chart';
   const result=snapshot.results.find(item=>item.id===panel.id).result;
   const captureHeight=panel.kind==='metric'?156:420;
   await page.evaluate(({panel,result,theme,captureHeight})=>{document.documentElement.dataset.theme=theme;document.body.className=theme;document.body.style.backgroundColor=theme==='dark'?'#102629':'#ffffff';const old=document.getElementById('chart');const target=old.cloneNode(false);target.style.height=captureHeight+'px';target.style.backgroundColor=theme==='dark'?'#102629':'#ffffff';old.replaceWith(target);window.__reportPlan=null;if(typeof window.AIBytersCharts?.renderSnapshotPanel!=='function')throw Error('Renderer unavailable');window.AIBytersCharts.renderSnapshotPanel(target,{panel,result,theme,height:Math.max(100,captureHeight-100),fontSize:14,onPlan:p=>{window.__reportPlan={component:p.component,warnings:p.warnings};}});},{panel,result,theme:snapshot.config.theme,captureHeight});
   await page.waitForFunction(()=>window.__reportPlan!==null,null,{timeout:10000});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await page.evaluate(()=>document.fonts.ready);
   // Legends add height outside some chart bodies. Preserve the chart's fixed
   // plotting height and grow only the capture canvas, within a print bound.
   for(let attempt=0;attempt<2;attempt++){
    const changed=await page.evaluate(()=>{const e=document.getElementById('chart');const required=e.scrollHeight;if(required>e.clientHeight&&required<=516){e.style.height=(required+4)+'px';return true;}return false;});
    if(!changed)break;
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   }
   const state=await page.evaluate(()=>{const e=document.getElementById('chart');const box=e.getBoundingClientRect();const outside=[...e.querySelectorAll('*')].some(el=>{const b=el.getBoundingClientRect();return b.width && b.height && (b.left<box.left-1 || b.right>box.right+1 || b.top<box.top-1 || b.bottom>box.bottom+1);});return {plan:window.__reportPlan,empty:!e.firstElementChild,height:e.clientHeight,overflow:e.scrollWidth>e.clientWidth || e.scrollHeight>e.clientHeight || outside};});
   if(failure || state.empty || !state.plan)throw Error('Unrepresentable chart');
   if(state.overflow){stage='layout';throw Error('Unrepresentable chart');}
   if(!Array.isArray(state.plan.warnings) || state.plan.warnings.length || state.plan.component==='DataTable'){stage='chart_plan';throw Error('Unrepresentable chart');}
   const png=await page.locator('#chart').screenshot({animations:'disabled'});
   const source=chartSource(panel,result,snapshot.context);
   charts.push({title:panel.title,caption:panel.description || undefined,source,frame:result.frame,png,width:1440,height:state.height*2});
  }
  await browser.close(); browser=undefined;
  stage='document';const pdfFont=process.env.AIBYTERS_REPORT_PDF_FONT ? new Uint8Array(await readFile(process.env.AIBYTERS_REPORT_PDF_FONT)) : undefined;
  const subtitle=reportSubtitle(snapshot);
  const artifact=await exportChartDocument({format,title:snapshot.config.title,subtitle,charts,pdfFont,pagination:'flow',includeData:format==='xlsx'});
  if(artifact.bytes.length>20971520)throw Error('Output too large');
  sendResult({ok:true,bytes:Buffer.from(artifact.bytes),mime:artifact.mimeType,filename:artifact.filename});
 } catch (error) {
  if(browser)await browser.close().catch(()=>{});
  const code=String(error?.message || '').includes('PDF font does not support')?'pdf_font':stage;
  sendResult({ok:false,code});
 }
});
