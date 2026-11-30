import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const directory='aibyters_charts/public/vendor/';
for(const name of ['aibyters-charts.js','aibyters-charts.css','aibyters-theme.css','catalog.json','LICENSE','THIRD_PARTY_NOTICES.txt','build-info.json']){
  if(!existsSync(directory+name))throw Error(`Missing packaged chart asset: ${name}. Contributors: run node scripts/build-frappe-assets.mjs.`);
}
const metadata=JSON.parse(readFileSync(directory+'build-info.json','utf8'));
const bytes=readFileSync(directory+'aibyters-charts.js');
if(createHash('sha256').update(bytes).digest('hex')!==metadata.sha256)throw Error('Chart asset checksum mismatch');
const client=JSON.parse(readFileSync(directory+'catalog.json','utf8'));
const server=JSON.parse(readFileSync('aibyters_charts/chart_catalog.json','utf8'));
if(JSON.stringify(client)!==JSON.stringify(server)||new Set(server.kinds.map(k=>k.kind)).size!==69)throw Error('Server/client catalog mismatch');
console.log('Verified packaged chart assets: 69 chart types. No pnpm build required by Bench.');
