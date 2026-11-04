import {renderToStaticMarkup} from 'react-dom/server';
import {it,expect,vi} from 'vitest';
import {HeatmapChart} from './HeatmapChart';
it('rejects sparse expansion before cell formatting or SVG geometry',()=>{
 const formatter=vi.fn(String);const data=Array.from({length:101},(_,i)=>({x:String(i),y:String(i),value:i}));
 const markup=renderToStaticMarkup(<HeatmapChart title="Sparse" data={data} valueFormatter={formatter}/>);
 expect(markup).toContain('10,201');expect(markup).toContain('Aggregate categories');expect(formatter).not.toHaveBeenCalled();expect(markup).not.toContain('Heatmap,');
});
