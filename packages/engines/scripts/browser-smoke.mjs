// Real SVG smoke without an automation dependency. Run after `pnpm build:library`.
// CHROME_PATH may point at Chrome/Chromium on another operating system.
import { createServer } from 'node:http';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (!existsSync(chrome)) throw new Error('Set CHROME_PATH to a Chrome/Chromium executable to run this smoke check.');
const html = `<!doctype html><div id="chart"></div><pre id="result">pending</pre>
<script type="importmap">{"imports":{"echarts":"/echarts.js"}}</script>
<script type="module">
import { mountECharts } from '/adapter.js';
try {
  const host = document.getElementById('chart');
  const chart = await mountECharts(host, { animation: false, xAxis: { data: ['A', 'B'] }, yAxis: {}, series: [{type: 'bar', data: [10, 20]}] }, {width: 640, height: 360});
  if (!host.querySelector('svg')) throw new Error('No native SVG rendered');
  const svg = chart.exportImage('svg');
  if (!svg.startsWith('data:image/svg+xml')) throw new Error('No SVG export');
  chart.update({ animation: false, series: [{type: 'pie', data: [{name: 'Pass', value: 75}, {name: 'Review', value: 25}]}] });
  chart.resize(500, 300);
  if (!host.querySelector('svg')) throw new Error('SVG lost after update');
  chart.dispose();
  if (host.querySelector('svg')) throw new Error('Dispose left rendered SVG');
  document.getElementById('result').textContent = 'ENGINE_SVG_SMOKE_PASSED';
} catch (error) { document.getElementById('result').textContent = 'ENGINE_SVG_SMOKE_FAILED: ' + error.message; }
</script>`;
const routes = new Map([
  ['/adapter.js', join(root, 'dist/index.js')],
  ['/echarts.js', join(root, 'node_modules/echarts/dist/echarts.esm.js')],
]);
const server = createServer((request, response) => {
  const file = routes.get(request.url);
  if (request.url === '/') { response.setHeader('Content-Type', 'text/html'); response.end(html); }
  else if (file) { response.setHeader('Content-Type', 'text/javascript'); response.end(readFileSync(file)); }
  else { response.statusCode = 404; response.end(); }
});
const profile = mkdtempSync(join(tmpdir(), 'aibyters-engine-smoke-'));
try {
  await new Promise((accept) => server.listen(0, '127.0.0.1', accept));
  const port = server.address().port;
  const output = await new Promise((accept, reject) => {
    const child = spawn(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--dump-dom', '--virtual-time-budget=5000', `http://127.0.0.1:${port}/`], { windowsHide: true });
    let stdout = '', stderr = '';
    child.stdout.on('data', (data) => { stdout += data; });
    child.stderr.on('data', (data) => { stderr += data; });
    const timeout = setTimeout(() => { child.kill(); reject(new Error('Chrome smoke check timed out')); }, 25000);
    child.on('error', reject);
    child.on('close', () => { clearTimeout(timeout); accept({ stdout, stderr }); });
  });
  if (!output.stdout.includes('<pre id="result">ENGINE_SVG_SMOKE_PASSED</pre>')) throw new Error(output.stdout.match(/ENGINE_SVG_SMOKE_FAILED[^<]*/)?.[0] ?? output.stderr);
  console.log('PASS: real Chrome ECharts SVG mount, export, update, resize and disposal');
} finally {
  server.close();
  // Only remove the exact temp directory created above, under the OS temp root.
  if (dirname(profile) === resolve(tmpdir()) && profile.startsWith(join(resolve(tmpdir()), 'aibyters-engine-smoke-'))) {
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may briefly retain its profile on Windows. */ }
  }
}
