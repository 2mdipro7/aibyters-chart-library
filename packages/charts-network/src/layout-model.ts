export const MAX_NETWORK_NODES = 300;
export const MAX_NETWORK_LINKS = 2_000;
export const MAX_TREE_NODES = 2_000;
export interface LayoutNode { name: string; depth: number; x: number; y: number; children?: LayoutNode[] }
export interface TreeInput { name: string; children?: TreeInput[] }
/** Iterative O(V+E) layout. Rejects cycles/shared nodes rather than recursing indefinitely. */
export function layoutDependencyTree(data: TreeInput, orientation: 'horizontal' | 'vertical', width = 800, height = 400) {
 const nodes: LayoutNode[] = [], edges: { source: LayoutNode; target: LayoutNode }[] = [];
 const levels: LayoutNode[][] = []; const seen = new Set<TreeInput>();
 const stack: { input: TreeInput; depth: number; parent?: LayoutNode }[] = [{ input: data, depth: 0 }];
 while (stack.length) {
  const { input, depth, parent } = stack.pop()!;
  if (seen.has(input)) throw new Error('Dependency tree must not contain cycles or shared nodes.');
  if (nodes.length >= MAX_TREE_NODES) throw new Error('Dependency tree exceeds the 2,000 node SVG limit.');
  seen.add(input);
  const node: LayoutNode = { name: input.name, depth, x: 0, y: 0, ...(input.children ? { children: [] } : {}) };
  nodes.push(node); (levels[depth] ??= []).push(node);
  if (parent) { parent.children!.push(node); edges.push({ source: parent, target: node }); }
  const children = input.children ?? [];
  if (children.length > MAX_TREE_NODES - nodes.length) throw new Error('Dependency tree exceeds the 2,000 node SVG limit.');
  for (let i = children.length - 1; i >= 0; i--) stack.push({ input: children[i], depth: depth + 1, parent: node });
 }
 for (const level of levels) level.forEach((node, index) => {
  const along = (node.depth + 0.5) / levels.length, across = (index + 0.5) / level.length;
  node.x = width * (orientation === 'horizontal' ? along : across);
  node.y = height * (orientation === 'horizontal' ? across : along);
 });
 return { nodes, edges };
}
/** Seeded PRNG makes equal graph inputs reproducible across mounts and exports. */
export function seededRandom(seed: number) {
 let state = seed >>> 0;
 return () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296; };
}
