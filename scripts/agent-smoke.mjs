// Real Chrome smoke of the built Agent Studio and five export formats; no browser dependency.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (!existsSync(chrome)) throw new Error('Set CHROME_PATH to run the browser smoke.');
const dist = join(root, 'apps/playground/dist');
const output = join(root, 'visual/agent-studio'); mkdirSync(output, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'aibyters-agent-smoke-'));
const downloads = join(profile, 'downloads'); mkdirSync(downloads);
const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://host').pathname;
  const path = resolve(dist, `.${decodeURIComponent(pathname)}`);
  if (pathname !== '/' && !path.startsWith(dist + '/') && !path.startsWith(dist + '\\')) { response.writeHead(403).end(); return; }
  const file = pathname === '/' ? join(dist, 'index.html') : path;
  if (!existsSync(file)) { response.writeHead(404).end(); return; }
  response.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[extname(file)] ?? 'application/octet-stream');
  response.end(readFileSync(file));
});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let child, socket;
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  child = spawn(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await pause(100);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0; const pending = new Map(); const exceptions = [];
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (!message.id) return;
    const pair = pending.get(message.id); pending.delete(message.id);
    if (message.error) pair?.reject(new Error(message.error.message)); else pair?.resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const sequence = ++id; pending.set(sequence, { resolve, reject });
    socket.send(JSON.stringify({ id: sequence, method, params }));
    setTimeout(() => { if (pending.delete(sequence)) reject(new Error(`CDP timed out: ${method}`)); }, 20000).unref();
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const until = async (expression, label) => {
    for (let i = 0; i < 200; i++) { if (await evaluate(expression)) return; await pause(100); }
    throw new Error(`Timed out waiting for ${label}`);
  };
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/#/ai/studio` });
  await until(`Boolean(document.querySelector('select[aria-label="Visualization"]'))`, 'studio mount');
  for (let index = 0; index < 5; index++) {
    await evaluate(`(() => { const select = document.querySelector('select[aria-label="Visualization"]'); select.value = '${index}'; select.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    await pause(400);
    const content = await evaluate(`document.querySelector('details pre').textContent`);
    if (!content.includes('"spec"')) throw new Error('Missing agent request');
    if (index === 3) {
      const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(output, 'scorecard.png'), Buffer.from(screenshot.data, 'base64'));
    }
  }
  // Calendar is selected: tests capture of a rich HTML chart, not just a standalone SVG.
  for (const format of ['SVG', 'PNG', 'DOCX', 'PDF', 'XLSX']) {
    await evaluate(`Array.from(document.querySelectorAll('button')).find(button => button.textContent === '${format}').click()`);
    await until(`document.querySelector('[role="status"]').textContent !== 'Preparing export…'`, `${format} export`);
    const status = await evaluate(`document.querySelector('[role="status"]').textContent`);
    if (status !== `${format} ready`) throw new Error(`${format}: ${status}`);
    for (let i = 0; i < 50 && !readdirSync(downloads).some(file => file.endsWith('.' + format.toLowerCase())); i++) await pause(100);
    const name = readdirSync(downloads).find(file => file.endsWith('.' + format.toLowerCase()));
    if (!name) throw new Error(`${format}: no downloaded file`);
    const bytes = readFileSync(join(downloads, name));
    if (bytes.length < 100) throw new Error(`${format}: empty file`);
    if (format === 'PDF' && bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('Bad PDF');
    if (['DOCX', 'XLSX'].includes(format) && bytes.subarray(0, 2).toString() !== 'PK') throw new Error(`Bad ${format}`);
    if (format === 'PNG') {
      const data = `data:image/png;base64,${bytes.toString('base64')}`;
      const opaque = await evaluate(`(async () => { const image = new Image(); image.src = ${JSON.stringify(data)}; await image.decode(); const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height; const context = canvas.getContext('2d'); context.drawImage(image, 0, 0); const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data; let count = 0; for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) count++; return count / (pixels.length / 4); })()`);
      if (opaque < 0.03) throw new Error('PNG is blank/transparent: offscreen capture failed.');
    }
    writeFileSync(join(output, name), bytes);
  }
  if (exceptions.length) throw new Error(exceptions.join('\n'));
  console.log('PASS: all five PN samples render; SVG, PNG, DOCX, PDF and XLSX download from real Chrome.');
  console.log(`Artifacts: ${output}`);
} finally {
  socket?.close(); child?.kill(); server.close();
  await pause(500);
  const expectedRoot = resolve(tmpdir());
  if (dirname(profile) === expectedRoot && profile.startsWith(join(expectedRoot, 'aibyters-agent-smoke-'))) {
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may retain locks briefly. */ }
  }
}
