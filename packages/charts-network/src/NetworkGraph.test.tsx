import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { NetworkGraph } from './NetworkGraph';
import { ChordDiagram } from './ChordDiagram';
const nodes=[{id:'a',label:'A'},{id:'b',label:'B'}], links=[{source:'a',target:'b'},{source:'a',target:'a'}];
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
afterEach(()=>vi.unstubAllGlobals());
it('settles static layouts in the DOM with reproducible finite positions and no RAF',()=>{
 const raf=vi.fn();vi.stubGlobal('requestAnimationFrame',raf);
 const host=document.createElement('div'); const root=createRoot(host); const settled=vi.fn(()=>expect(host.querySelector('svg')?.getAttribute('data-render-state')).toBe('settled'));
 act(()=>root.render(<NetworkGraph title="Graph" nodes={nodes} links={links} animate={false} onSettled={settled}/>));
 const positions=[...host.querySelectorAll('svg g')].map(g=>g.getAttribute('transform'));
 expect(positions).toHaveLength(2); expect(host.innerHTML).not.toMatch(/NaN|Infinity/);expect(raf).not.toHaveBeenCalled(); expect(settled).toHaveBeenCalledTimes(1);
 act(()=>root.render(<NetworkGraph title="Graph" nodes={[...nodes]} links={[...links]} animate={false} onSettled={settled}/>));
 expect([...host.querySelectorAll('svg g')].map(g=>g.getAttribute('transform'))).toEqual(positions);expect(settled).toHaveBeenCalledTimes(2);
 act(()=>root.unmount());
});
it('respects reduced motion and cancels an animated mount on unmount',()=>{
 const raf=vi.fn(()=>17),cancel=vi.fn(); vi.stubGlobal('requestAnimationFrame',raf); vi.stubGlobal('cancelAnimationFrame',cancel);vi.stubGlobal('matchMedia',()=>({matches:true}));
 const host=document.createElement('div'); const root=createRoot(host);
 act(()=>root.render(<NetworkGraph title="Graph" nodes={nodes} links={links}/>));expect(raf).not.toHaveBeenCalled();expect(host.querySelector('svg')?.getAttribute('data-render-state')).toBe('settled');
 vi.stubGlobal('matchMedia',()=>({matches:false}));
 act(()=>root.render(<NetworkGraph title="Graph" nodes={nodes} links={links} seed={2}/>));expect(raf).toHaveBeenCalledTimes(1);act(()=>root.unmount());expect(cancel).toHaveBeenCalledWith(17);
});
it('rejects node and link budgets before starting simulation',()=>{
 const raf=vi.fn();vi.stubGlobal('requestAnimationFrame',raf);
 const host=document.createElement('div'),root=createRoot(host);
 for(const props of [{nodes:Array.from({length:301},(_,i)=>({id:String(i),label:String(i)})),links:[]},{nodes,links:Array.from({length:2001},()=>links[0])}]) {
 act(()=>root.render(<NetworkGraph title="Oversized" {...props}/>));expect(host.querySelector('[role="alert"]')?.textContent).toContain('limit');expect(host.querySelector('svg')).toBeNull();
 }
 expect(raf).not.toHaveBeenCalled();act(()=>root.unmount());
});
it('bounds chord matrices and handles zero totals without invalid geometry',()=>{
 const markup=renderToStaticMarkup(<ChordDiagram title="Oversized" matrix={Array.from({length:101},()=>[])} labels={[]}/>);expect(markup).toContain('100 groups');
 expect(renderToStaticMarkup(<ChordDiagram title="Zero" matrix={[[0]]} labels={['A']}/>)).not.toMatch(/NaN|Infinity/);
 expect(renderToStaticMarkup(<ChordDiagram title="Ragged" matrix={[[1,2]]} labels={['A']}/>)).toContain('square');
});
