import { expect,it } from 'vitest';
import {heatmapCellCount,MAX_HEATMAP_CELLS} from './cell-budget';
it('counts sparse Cartesian expansion instead of row count',()=>{
 const rows=Array.from({length:10000},(_,i)=>({x:String(i),y:String(i)})); expect(heatmapCellCount(rows)).toBe(100000000); expect(heatmapCellCount(rows)).toBeGreaterThan(MAX_HEATMAP_CELLS);
});
it('includes explicit axes and deduplicates categories',()=>{expect(heatmapCellCount([{x:'a',y:'b'}],['a','a','c'],['b','d'])).toBe(4);});
