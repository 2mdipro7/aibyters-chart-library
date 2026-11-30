// Capture actual running dashboard examples. Start pnpm dev first; requires Node 24 and Chrome.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';

const base = process.env.SHOWCASE_URL ?? 'http://127.0.0.1:5173';
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const output = resolve(process.env.SHOWCASE_SCREENSHOT_DIR ?? 'docs/images');
const evidence = resolve('visual/dashboard-showcase');
mkdirSync(output, {recursive: true});
mkdirSync(evidence, {recursive: true});
const profile = mkdtempSync(join(tmpdir(), 'aibyters-dashboard-'));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const report = {checks: [], exceptions: [], screenshots: [], passed: false};
let child, socket;
try {
  child = spawn(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check', ...(process.env.CI ? ['--no-sandbox'] : []), '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], {windowsHide: true, stdio: 'ignore'});
  for (let attempt = 0; attempt < 100 && !existsSync(join(profile, 'DevToolsActivePort')); attempt++) await pause(100);
  const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') report.exceptions.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (!message.id) return;
    const pair = pending.get(message.id); pending.delete(message.id);
    message.error ? pair?.reject(Error(message.error.message)) : pair?.resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const sequence = ++id; pending.set(sequence, {resolve, reject}); socket.send(JSON.stringify({id: sequence, method, params}));
    setTimeout(() => { if (pending.delete(sequence)) reject(Error(`CDP timeout: ${method}`)); }, 30000).unref();
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const until = async (expression, description) => {
    for (let attempt = 0; attempt < 180; attempt++) { if (await evaluate(expression)) return; await pause(250); }
    throw Error(`Timeout: ${description}; ${await evaluate('document.body.innerText.slice(0,1000)')}`);
  };
  const screenshot = async path => {
    await evaluate('document.fonts.ready.then(()=>true)');
    const {cssContentSize} = await send('Page.getLayoutMetrics');
    const shot = await send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true, clip: {x: 0, y: 0, width: cssContentSize.width, height: Math.min(cssContentSize.height, 6000), scale: 1}});
    writeFileSync(path, Buffer.from(shot.data, 'base64'));
  };
  await send('Page.enable'); await send('Runtime.enable');
  for (const view of ['executive', 'operations', 'research', 'risk', 'quality']) {
    await send('Emulation.setDeviceMetricsOverride', {width: 1600, height: 1200, deviceScaleFactor: 1.5, mobile: false});
    await send('Page.navigate', {url: `${base}/#/showcase?view=${view}`});
    await until(`document.querySelector('[data-showcase="${view}"]') && document.querySelectorAll('.showcase-panel').length===4 && document.querySelectorAll('.showcase-panel svg').length>=3`, `${view} dashboard charts`);
    if (view === 'operations') await until(`document.querySelectorAll('.rsm-geography').length>5`, 'geographic map geometry');
    await pause(1000);
    if (await evaluate('document.documentElement.scrollWidth>innerWidth+2')) throw Error(`${view}: desktop horizontal overflow`);
    const desktop = join(output, `dashboard-${view}.png`);
    await screenshot(desktop); report.screenshots.push(desktop);
    report.checks.push(`${view}: populated chart dashboard and desktop width`);
    await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 900, deviceScaleFactor: 1, mobile: false});
    await send('Page.reload');
    await until(`document.querySelector('[data-showcase="${view}"]') && document.querySelectorAll('.showcase-panel').length===4 && document.querySelectorAll('.showcase-panel svg').length>=3`, `${view} mobile charts`);
    if (view === 'operations') await until(`document.querySelectorAll('.rsm-geography').length>5`, 'mobile geographic map');
    await pause(1000);
    if (await evaluate('document.documentElement.scrollWidth>innerWidth+2')) throw Error(`${view}: mobile horizontal overflow`);
    // Narrow-width layout is checked here; README captures use the desktop viewport.
    report.checks.push(`${view}: 390px responsive viewport`);
  }
  await evaluate(`Array.from(document.querySelectorAll('button,a')).find(e=>e.textContent.trim()==='Executive').click();true`);
  await until(`!!document.querySelector('[data-showcase="executive"]')`, 'Executive tab');
  report.checks.push('Dashboard view switch');
  await send('Page.navigate', {url: `${base}/#/bi/line`});
  await until(`document.querySelector('.app-layout .recharts-surface') && !document.querySelector('[data-showcase]')`, 'existing chart route');
  report.checks.push('Existing playground chart route preserved');
  if (report.exceptions.length) throw Error(report.exceptions.join('\n'));
  report.passed = true;
} catch (error) {
  report.error = error.stack ?? String(error); process.exitCode = 1;
} finally {
  writeFileSync(join(evidence, 'validation.json'), JSON.stringify(report, null, 2));
  socket?.close(); child?.kill();
  await pause(500);
  // Remove only the verified task-specific temporary Chrome profile.
  if (dirname(profile) === resolve(tmpdir()) && profile.startsWith(join(resolve(tmpdir()), 'aibyters-dashboard-'))) {
    try { rmSync(profile, {recursive: true, force: true}); } catch { /* Chrome can briefly retain its profile. */ }
  }
}
console.log(JSON.stringify(report, null, 2));
