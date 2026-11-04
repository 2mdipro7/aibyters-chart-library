/** Node 22.18+; node scripts/benchmark-native-layout.mjs. Pure computation, excludes SVG/React/browser capture. */
import { performance } from 'node:perf_hooks';
import { rankGraph } from '../packages/spec/src/governance-model.ts';
import { layoutDependencyTree } from '../packages/charts-network/src/layout-model.ts';
import { groupScatterRows } from '../packages/charts-bi/src/internal/groupScatterRows.ts';
import { heatmapCellCount } from '../packages/charts-ds/src/internal/cell-budget.ts';
function measure(name, size, fn) {
 for(let i=0;i<5;i++) fn(); const runs=[];
 for(let i=0;i<30;i++) {const start=performance.now(); fn();runs.push(performance.now()-start);}
 runs.sort((a,b)=>a-b);return {name,size,p50_ms:+runs[15].toFixed(3),p95_ms:+runs[28].toFixed(3)};
}
const output=[];
for(const size of [1000,4000,8000]) {
 const edges=Array.from({length:size},(_,i)=>({source:'root',target:String(i)}));
 const rows=Array.from({length:size},(_,i)=>({group:String(i),x:String(i),y:String(i)}));
 output.push(measure('rankGraph star',size,()=>rankGraph(edges)),measure('scatter unique groups',size,()=>groupScatterRows(rows,'group')),measure('sparse heatmap budget',size,()=>heatmapCellCount(rows)));
}
for(const size of [100,1000,1999]) {const tree={name:'root',children:Array.from({length:size},(_,i)=>({name:String(i)}))};output.push(measure('dependency wide level',size,()=>layoutDependencyTree(tree,'horizontal')));}
console.log(JSON.stringify({node:process.version,iterations:30,warmups:5,scope:'Pure models only; timings are descriptive, never pass/fail thresholds.',results:output},null,2));
