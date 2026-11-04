import { expect,it,vi } from 'vitest';
import { rankGraph } from './governance-model';
it('does not copy growing adjacency arrays for a wide star',()=>{
 const edges=Array.from({length:8000},(_,i)=>({source:'root',target:String(i)}));
 // Iterating the same adjacency once in Kahn traversal is linear; spreading it on every append is not.
 const iterator=Array.prototype[Symbol.iterator]; let visits=0;
 const spy=vi.spyOn(Array.prototype,Symbol.iterator).mockImplementation(function(this:unknown[]) {
  const base=iterator.call(this);
  const next = base.next.bind(base);
  base.next = () => {const item=next(); if(!item.done) visits++; return item;};
  return base;
 });
 let ranks; try {ranks=rankGraph(edges);} finally {spy.mockRestore();}
 expect(ranks?.size).toBe(8001); expect(ranks?.get('7999')).toBe(1); expect(visits).toBeLessThan(15*edges.length);
});
