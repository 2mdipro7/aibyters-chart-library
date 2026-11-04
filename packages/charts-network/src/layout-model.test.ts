import { describe, expect, it } from 'vitest';
import { layoutDependencyTree, seededRandom, MAX_TREE_NODES, type TreeInput } from './layout-model';
describe('bounded linear tree layout', () => {
 it('visits a wide level once and preserves sibling positions', () => {
  let reads = 0;
  const children = Array.from({length: 1500}, (_,i) => ({get name() { reads++; return String(i); }}));
  const {nodes,edges} = layoutDependencyTree({name:'root',children}, 'horizontal');
  expect(reads).toBe(1500); expect(nodes).toHaveLength(1501); expect(edges).toHaveLength(1500);
  expect(nodes[1].y).toBeCloseTo(400 / 3000); expect(nodes[1500].y).toBeCloseTo(400 * 1499.5 / 1500);
 });
 it('handles a deep chain without recursion and rejects oversized trees', () => {
  const root: TreeInput = {name:'0'}; let leaf = root;
  for(let i=1;i<MAX_TREE_NODES;i++) { const child={name:String(i)}; leaf.children=[child]; leaf=child; }
  expect(layoutDependencyTree(root,'vertical').nodes).toHaveLength(MAX_TREE_NODES);
  leaf.children=[{name:'excess'}]; expect(()=>layoutDependencyTree(root,'vertical')).toThrow(/limit/);
 });
 it('rejects cycles and repeated object identities', () => {
  const root: TreeInput = {name:'root'}; root.children=[root];
  expect(()=>layoutDependencyTree(root,'horizontal')).toThrow(/cycles/);
  const child={name:'child'}; expect(()=>layoutDependencyTree({name:'root',children:[child,child]},'horizontal')).toThrow(/shared/);
 });
 it('makes a reproducible seed without global randomness',()=>{
  const first=seededRandom(1), second=seededRandom(1), other=seededRandom(2);
  const values=Array.from({length:20},()=>first()); expect(values).toEqual(Array.from({length:20},()=>second()));
  expect(values).not.toEqual(Array.from({length:20},()=>other()));
 });
});
