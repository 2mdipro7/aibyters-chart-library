import { build, mergeConfig } from 'vite';
import { mkdir, readFile, writeFile, copyFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
// Reuse the embed configuration without adding a second renderer implementation.
const { loadConfigFromFile } = await import('vite');
const loaded = await loadConfigFromFile({ command: 'build', mode: 'production' }, resolve('packages/embed/vite.config.ts'));
if (!loaded) throw Error('Embed config missing');
const destination = resolve('aibyters_charts/public/vendor');
await mkdir(destination, { recursive: true });
const notices = {name:'bundled-third-party-notices', async generateBundle(){
  const roots=new Set();
  for(const id of this.getModuleIds()){
    const normalized=id.replaceAll('\\','/');const marker='/node_modules/';const at=normalized.lastIndexOf(marker);if(at<0)continue;
    const rest=normalized.slice(at+marker.length).split('/');const count=rest[0].startsWith('@')?2:1;
    roots.add(normalized.slice(0,at+marker.length)+rest.slice(0,count).join('/'));
  }
  const sections=[];
  for(const root of [...roots].sort()){
    try{const pkg=JSON.parse(await readFile(root+'/package.json','utf8'));const files=(await readdir(root)).filter(f=>/^(licen[sc]e|notice|copying)(\.|$)/i.test(f));
      const texts=await Promise.all(files.map(f=>readFile(root+'/'+f,'utf8').catch(()=>'')));
      sections.push(`${pkg.name}@${pkg.version}\nLicense: ${JSON.stringify(pkg.license??'See upstream package')}\n${texts.join('\n')}`);
    }catch{ /* Virtual modules and generated helpers do not have independent packages. */ }
  }
  this.emitFile({type:'asset',fileName:'THIRD_PARTY_NOTICES.txt',source:sections.join('\n\n----------------------------------------\n\n')});
}};
await build(mergeConfig(loaded.config, {
  configFile: false,
  plugins: [notices],
  resolve: { alias: { '@aibyters/charts-geo': resolve('packages/charts-geo/src/index.ts') } },
  build: { outDir: destination, emptyOutDir: true, lib: { entry: resolve('aibyters_charts/frontend/index.tsx') } },
}));
await copyFile(resolve('packages/theme/dist/index.css'), resolve(destination, 'aibyters-theme.css'));
await copyFile(resolve('LICENSE'), resolve(destination, 'LICENSE'));
await copyFile(resolve(destination, 'catalog.json'), resolve('aibyters_charts/chart_catalog.json'));
const bytes = await readFile(resolve(destination, 'aibyters-charts.js'));
await writeFile(resolve(destination, 'build-info.json'), JSON.stringify({ version: '0.1.0', sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }, null, 2) + '\n');
console.log('Frappe assets packaged with the canonical chart catalog.');
