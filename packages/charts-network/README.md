# Native network visuals

NetworkGraph uses seeded initial positions (seed defaults to 1) so identical ordered inputs produce repeatable layouts. Animation remains enabled by default. Pass animate={false} for a bounded static solve; the operating system's reduced-motion preference also selects this mode. onSettled fires after final SVG geometry commits; data-render-state is rendering until then, then settled. Animated mounts cancel their pending frame on unmount or input change.

SVG budgets reject oversized input visibly, without silently discarding nodes or relationships:

- NetworkGraph: 300 nodes and 2,000 links; force simulation remains O(V² + E) per tick with about 90 bounded cooling ticks. ID maps make initialization and link rendering O(V + E).
- DependencyTree: 2,000 nodes, O(V + E) iterative layout. Cycles and shared object instances are rejected; provide separate objects for distinct tree occurrences.
- ChordDiagram: 100 groups, square finite nonnegative matrix. Dense matrix work remains O(V²); a zero total renders no invalid geometry.

Run node scripts/benchmark-native-layout.mjs from the workspace root with Node 22.18+ for repeatable warm pure-model timings. Browser, React, SVG and document-export costs are excluded. Timings are descriptive, not test thresholds.
