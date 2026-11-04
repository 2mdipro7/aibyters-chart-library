import { MAX_NETWORK_NODES, MAX_NETWORK_LINKS, seededRandom } from "./layout-model";
import { useEffect, useRef, useState, useMemo } from "react";
import { WidgetCard } from "@aibyters/layout";

export interface NetworkGraphProps {
  title: string;
  description?: string;
  nodes: Array<{ id: string; label: string; group?: number }>;
  links: Array<{ source: string; target: string; value?: number }>;
  colors?: string[];
  className?: string;
  /** Disable animation for deterministic static exports. Also respects reduced motion. */
  animate?: boolean;
  seed?: number;
  /** Called after the final layout has committed to the DOM. */
  onSettled?: () => void;
}

const defaultColors = [
  "#6366f1", "#06b6d4", "#22c55e", "#f59e0b", "#ef4444",
  "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#64748b"
];

interface NodeSim {
  id: string;
  label: string;
  group: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function NetworkGraph({
  title,
  description,
  nodes,
  links,
  colors = defaultColors,
  animate = true,
  seed = 1,
  onSettled,
  ...props
}: NetworkGraphProps) {
  
  const width = 800;
  const height = 400;
  
  const [simNodes, setSimNodes] = useState<NodeSim[]>([]);
  const reqRef = useRef<number>();
  const settledCallback = useRef(onSettled);
  settledCallback.current = onSettled;
  const [settled, setSettled] = useState(false);
  const overBudget = nodes.length > MAX_NETWORK_NODES || links.length > MAX_NETWORK_LINKS;
  const nodeById = useMemo(() => new Map(simNodes.map(node => [node.id, node])), [simNodes]);
  useEffect(() => { if (settled) settledCallback.current?.(); }, [settled, simNodes]);

  useEffect(() => {
    setSettled(false);
    if (overBudget) { setSimNodes([]); return; }
    const random = seededRandom(seed);
    // Seeded initial positions are stable for repeat exports.
    const initialNodes = nodes.map(n => ({
      ...n,
      group: n.group ?? 0,
      x: width / 2 + (random() - 0.5) * 100,
      y: height / 2 + (random() - 0.5) * 100,
      vx: 0,
      vy: 0
    }));

    const indexById = new Map(initialNodes.map((node, index) => [node.id, index]));
    const simLinks = links.map(l => ({
      ...l,
      sourceIndex: indexById.get(l.source) ?? -1,
      targetIndex: indexById.get(l.target) ?? -1
    })).filter(l => l.sourceIndex !== -1 && l.targetIndex !== -1);

    const currentNodes = initialNodes;
    let alpha = 1;

    const staticLayout = !animate || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const step = () => {
      alpha *= 0.95; // cooling factor

      // Repulsion (n^2)
      for (let i = 0; i < currentNodes.length; i++) {
        for (let j = i + 1; j < currentNodes.length; j++) {
          const dx = currentNodes[i].x - currentNodes[j].x;
          const dy = currentNodes[i].y - currentNodes[j].y;
          let distSq = dx * dx + dy * dy;
          if (distSq === 0) distSq = 0.01;
          const force = 1000 / distSq; // repulsion strength
          const fx = (dx / Math.sqrt(distSq)) * force * alpha;
          const fy = (dy / Math.sqrt(distSq)) * force * alpha;
          
          currentNodes[i].vx += fx;
          currentNodes[i].vy += fy;
          currentNodes[j].vx -= fx;
          currentNodes[j].vy -= fy;
        }
      }

      // Attraction (springs)
      for (const link of simLinks) {
        const source = currentNodes[link.sourceIndex];
        const target = currentNodes[link.targetIndex];
        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const dist = Math.max(0.0001, Math.sqrt(dx * dx + dy * dy));
        const force = (dist - 50) * 0.05 * alpha; // target distance 50, strength 0.05
        
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        source.vx += fx;
        source.vy += fy;
        target.vx -= fx;
        target.vy -= fy;
      }

      // Center gravity
      for (let i = 0; i < currentNodes.length; i++) {
        const dx = width / 2 - currentNodes[i].x;
        const dy = height / 2 - currentNodes[i].y;
        currentNodes[i].vx += dx * 0.02 * alpha;
        currentNodes[i].vy += dy * 0.02 * alpha;
      }

      // Apply velocity and damping
      for (let i = 0; i < currentNodes.length; i++) {
        currentNodes[i].vx *= 0.8; // friction
        currentNodes[i].vy *= 0.8;
        currentNodes[i].x += currentNodes[i].vx;
        currentNodes[i].y += currentNodes[i].vy;
      }

    };
    const tick = () => {
      step();
      setSimNodes([...currentNodes]);
      if (alpha > 0.01) reqRef.current = requestAnimationFrame(tick);
      else setSettled(true);
    };
    if (staticLayout) {
      while (alpha > 0.01) step();
      setSimNodes([...currentNodes]);
      setSettled(true);
    } else reqRef.current = requestAnimationFrame(tick);

    return () => {
      if (reqRef.current) cancelAnimationFrame(reqRef.current);
    };
  }, [nodes, links, seed, animate, overBudget]);

  if (overBudget) return <WidgetCard title={title} description={description} className={props.className}><p role="alert">Network graph exceeds the {MAX_NETWORK_NODES} node or {MAX_NETWORK_LINKS.toLocaleString()} link SVG limit. Aggregate the graph before rendering.</p></WidgetCard>;
  return (
    <WidgetCard title={title} description={description} className={props.className}>
      <div style={{ width: '100%', height: 300, overflow: 'hidden' }}>
        <svg data-render-state={settled ? "settled" : "rendering"} viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '100%' }}>
          {/* Links */}
          {links.map((link, i) => {
            const source = nodeById.get(link.source);
            const target = nodeById.get(link.target);
            if (!source || !target) return null;
            return (
              <line
                key={`link-${i}`}
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y}
                stroke="var(--vi-color-surface-border)"
                strokeWidth={Math.max(1, (link.value || 1) * 0.5)}
                opacity={0.6}
              />
            );
          })}
          
          {/* Nodes */}
          {simNodes.map(node => (
            <g key={node.id} transform={`translate(${node.x},${node.y})`}>
              <circle
                r={8}
                fill={colors[node.group % colors.length]}
                stroke="var(--vi-color-surface-card)"
                strokeWidth={2}
              />
              <text
                y={15}
                textAnchor="middle"
                fontSize={10}
                fill="var(--vi-color-text-primary)"
              >
                {node.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </WidgetCard>
  );
}
