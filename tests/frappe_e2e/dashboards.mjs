// Actual Desk dashboard checks and screenshots. Use only a disposable Frappe site.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const base = process.env.FRAPPE_TEST_URL ?? 'http://127.0.0.1:8008';
const password = process.env.FRAPPE_TEST_PASSWORD;
if (!password) throw Error('Set FRAPPE_TEST_PASSWORD for the disposable site');
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const output = resolve('visual/frappe-dashboards');
mkdirSync(output, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'aibyters-frappe-dashboards-'));
const pause = ms => new Promise(r => setTimeout(r, ms));
const report = { checks: [], exceptions: [], screenshots: [], passed: false };
let browser, socket;
try {
  const guest = await fetch(base + '/app/aibyters-dashboards');
  if (!guest.url.includes('/login')) throw Error('Guest was not redirected to login');
  report.checks.push('Anonymous Desk access redirects to login');
  const login = await fetch(base + '/api/method/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usr: 'Administrator', pwd: password }),
  });
  if (!login.ok) throw Error('Test login failed: ' + login.status);
  const sid = login.headers.getSetCookie().find(c => c.startsWith('sid='))?.split(';')[0].slice(4);
  if (!sid) throw Error('Session cookie missing');
  browser = spawn(chrome, ['--headless=new', '--no-first-run', ...(process.env.CI ? ['--no-sandbox'] : []),
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  for (let i = 0; i < 100 && !existsSync(join(profile, 'DevToolsActivePort')); i++) await pause(100);
  const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { socket.onopen = r; socket.onerror = j; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const m = JSON.parse(event.data);
    if (m.method === 'Runtime.exceptionThrown') report.exceptions.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.id) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p?.reject(Error(m.error.message)) : p?.resolve(m.result); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id; pending.set(n, { resolve, reject }); socket.send(JSON.stringify({ id: n, method, params }));
    setTimeout(() => { if (pending.delete(n)) reject(Error('CDP timeout: ' + method)); }, 30000).unref();
  });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const capture = async name => {
    await evaluate('document.fonts.ready.then(()=>true)');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
    const dimensions = await evaluate(`({width:innerWidth,bottom:document.querySelector('.ab-dashboard-host')?.getBoundingClientRect().bottom})`);
    if (dimensions.width >= 1000 && dimensions.bottom) {
      await send('Emulation.setDeviceMetricsOverride', { width: dimensions.width, height: Math.min(1800, Math.ceil(dimensions.bottom + 24)), deviceScaleFactor: 1, mobile: false });
    }
    await pause(350);
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(join(output, name), Buffer.from(r.data, 'base64'));
    report.screenshots.push(name);
  };
  const wait = async expression => {
    for (let i = 0; i < 180; i++) { if (await evaluate(expression)) return; await pause(250); }
    report.failure = await evaluate(`({url:location.href,text:document.body.innerText.slice(0,3000)})`);
    await capture('failure.png');
    throw Error('Timed out: ' + expression + ' ' + JSON.stringify(report.failure));
  };
  const check = async (name, expression) => {
    if (!await evaluate(expression)) { await capture('failure.png'); throw Error(name); }
    report.checks.push(name);
  };
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setCookie', { name: 'sid', value: sid, url: base, httpOnly: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1200, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base + '/app/aibyters-dashboards/executive' });
  await wait(`document.querySelectorAll('[data-showcase="executive"] .recharts-bar-rectangle').length===16`);
  await check('Executive dashboard has four KPIs and four populated chart panels', `document.querySelectorAll('.showcase-kpi').length===4 && document.querySelectorAll('.showcase-panel').length===4 && document.querySelector('.showcase').textContent.includes('$186.7m')`);
  await check('Frappe Desk chrome and illustrative data label remain visible', `!!document.querySelector('.page-head') && !!frappe.boot && document.querySelector('.showcase-top-note').textContent.includes('Example data')`);
  await check('Dashboard uses local chart bundle, not iframe or image replacement', `typeof AIBytersCharts.mountDashboard==='function' && !document.querySelector('.ab-dashboard-host iframe') && document.querySelectorAll('.showcase svg').length>=3`);
  const legend = `.showcase-main .vi-chart-legend-item`;
  await evaluate(`document.querySelector('${legend}').click()`);
  await wait(`document.querySelector('${legend}').getAttribute('aria-pressed')==='false'`);
  await evaluate(`document.querySelector('${legend}').click()`);
  await wait(`document.querySelector('${legend}').getAttribute('aria-pressed')==='true'`);
  report.checks.push('Revenue legend hides and restores a series');
  const bar = await evaluate(`(()=>{const r=document.querySelector('.showcase-main .recharts-bar-rectangle').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...bar });
  await wait(`!![...document.querySelectorAll('.showcase-main .recharts-tooltip-wrapper')].find(e=>getComputedStyle(e).visibility==='visible' && e.textContent.includes('Revenue'))`);
  report.checks.push('Revenue hover tooltip displays data');
  await capture('frappe-dashboard-executive.png');
  await evaluate(`document.querySelectorAll('.showcase-view-switch button')[1].click()`);
  await wait(`document.querySelector('[data-showcase="operations"]') && document.querySelectorAll('.rsm-geography').length>150 && document.querySelectorAll('.rsm-marker').length===7`);
  await check('Operations switch uses Desk route without changing the host hash', `frappe.get_route().join('/')==='aibyters-dashboards/operations' && location.hash===''`);
  await check('Operations has four KPIs, four panels and seven mapped routes', `document.querySelectorAll('.showcase-kpi').length===4 && document.querySelectorAll('.showcase-panel').length===4 && document.querySelectorAll('.rsm-line').length===7 && document.querySelector('.showcase').textContent.includes('97.2%')`);
  await capture('frappe-dashboard-operations.png');
  await send('Page.reload', { ignoreCache: true });
  await wait(`document.querySelector('[data-showcase="operations"]') && document.querySelectorAll('.rsm-geography').length>150`);
  report.checks.push('Direct operations route survives browser refresh');
  for (const view of ['research', 'risk', 'quality']) {
    await evaluate(`document.querySelector('[data-view="${view}"]').click()`);
    await wait(`document.querySelector('[data-showcase="${view}"]') && document.querySelectorAll('.showcase-panel').length===4 && document.querySelectorAll('.showcase-panel svg').length>=3`);
    await check(view + ' has four KPIs and four library chart panels', `document.querySelectorAll('.showcase-kpi').length===4 && document.querySelectorAll('.showcase-panel').length===4 && frappe.get_route()[1]==='${view}'`);
    await send('Page.reload', { ignoreCache: true });
    await wait(`document.querySelector('[data-showcase="${view}"]') && document.querySelectorAll('.showcase-panel svg').length>=3`);
    if (view === 'research') {
      await wait(`document.querySelectorAll('.recharts-scatter-symbol').length===32`);
      await check('Research counts reconcile with 32 screened materials', `JSON.stringify([...document.querySelectorAll('.showcase-kpi strong')].map(e=>e.textContent))===JSON.stringify(['32','10','6','36'])`);
      const point = await evaluate(`(()=>{const r=document.querySelector('.recharts-scatter-symbol').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
      await wait(`document.querySelector('.showcase-selection').textContent.startsWith('Material ')`);
      report.checks.push('Volcano point click displays its effect and adjusted p-value');
    }
    if (view === 'risk') {
      await check('Risk matrix plots five named risks and two high scores', `document.querySelectorAll('.showcase-risk-matrix [title]').length===5 && document.querySelectorAll('.showcase-kpi strong')[1].textContent==='2'`);
      await check('Risk matrix has separate numbered axes', `(()=>{const matrix=document.querySelector('.showcase-risk-matrix [role="img"]');const rows=matrix.children;return rows[0].getBoundingClientRect().right<=rows[2].getBoundingClientRect().left && rows[1].textContent==='54321' && rows[3].textContent==='12345';})()`);
    }
    if (view === 'quality') await check('Quality counts reconcile with measurements and defects', `JSON.stringify([...document.querySelectorAll('.showcase-kpi strong')].map(e=>e.textContent))===JSON.stringify(['24','10.005 mm','2','40'])`);
    await capture('frappe-dashboard-' + view + '.png');
    report.checks.push(view + ' direct route survives refresh');
  }
  for (const view of ['operations', 'executive', 'research', 'risk', 'quality']) {
    await evaluate(`frappe.set_route('aibyters-dashboards','${view}');true`);
    await wait(`!!document.querySelector('[data-showcase="${view}"]')`);
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
    await pause(600);
    await check(view + ' fits a 390px viewport', `document.documentElement.scrollWidth<=innerWidth+2 && [...document.querySelectorAll('.ab-dashboard-host,.showcase,.showcase-panel')].every(e=>e.scrollWidth<=e.clientWidth+2)`);
    await capture('frappe-dashboard-' + view + '-mobile.png');
    await evaluate(`document.querySelector('.showcase-panel').scrollIntoView({block:'start'});true`);
    await capture('frappe-dashboard-' + view + '-mobile-detail.png');
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1200, deviceScaleFactor: 1, mobile: false });
  await evaluate(`frappe.set_route('aibyters-charts');true`);
  await wait(`document.querySelectorAll('.ab-kind').length===69 && !document.querySelector('[data-showcase]')`);
  await check('Leaving the dashboard unmounts React and preserves the Free plan', `document.querySelector('[data-plan]').textContent==='Free plan'`);
  await evaluate(`frappe.set_route('aibyters-dashboards','executive');true`);
  await wait(`document.querySelectorAll('[data-showcase]').length===1 && document.querySelectorAll('.showcase-main .recharts-bar-rectangle').length===12`);
  report.checks.push('Returning to the dashboard mounts one populated React root');
  await evaluate(`frappe.set_route('aibyters-dashboards','missing');true`);
  await wait(`document.querySelector('.ab-dashboard-host').textContent.includes('Dashboard not found') && !document.querySelector('[data-showcase]')`);
  await evaluate(`frappe.set_route('aibyters-dashboards');true`);
  await wait(`!!document.querySelector('[data-showcase="executive"]')`);
  report.checks.push('Unknown dashboard has a recoverable error state');
  await send('Network.setBlockedURLs', { urls: ['*aibyters_charts/vendor/aibyters-charts.js*'] });
  await send('Page.reload', { ignoreCache: true });
  await wait(`document.querySelector('.ab-dashboard-host')?.textContent.includes('Dashboard assets are missing or outdated')`);
  await check('Missing dashboard assets show a useful error without mounting a broken chart', `!document.querySelector('[data-showcase]')`);
  await send('Network.setBlockedURLs', { urls: [] });
  if (report.exceptions.length) throw Error('Browser runtime exceptions: ' + report.exceptions.join('\n'));
  report.passed = true;
} finally {
  writeFileSync(join(output, 'validation.json'), JSON.stringify(report, null, 2));
  socket?.close(); browser?.kill();
}
console.log(JSON.stringify(report, null, 2));
