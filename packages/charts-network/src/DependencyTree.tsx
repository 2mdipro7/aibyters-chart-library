import { layoutDependencyTree } from "./layout-model";
import { useMemo } from "react";
import { WidgetCard } from "@aibyters/layout";

export interface DependencyTreeProps {
  title: string;
  description?: string;
  data: { name: string; children?: any[] };
  orientation?: 'vertical' | 'horizontal';
  colors?: string[];
  className?: string;
}

const defaultColors = [
  "#6366f1", "#06b6d4", "#22c55e", "#f59e0b", "#ef4444",
  "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#64748b"
];

interface TreeNode {
  name: string;
  depth: number;
  x: number;
  y: number;
  children?: TreeNode[];
}

export function DependencyTree({
  title,
  description,
  data,
  orientation = 'horizontal',
  colors = defaultColors,
  ...props
}: DependencyTreeProps) {

  const width = 800;
  const height = 400;

  const layout = useMemo(() => {
    try { return { ...layoutDependencyTree(data, orientation, width, height), error: undefined }; }
    catch (error) { return { nodes: [], edges: [], error: (error as Error).message }; }
  }, [data, orientation]);
  const { nodes, edges } = layout;
  if (layout.error) return <WidgetCard title={title} description={description} className={props.className}><p role="alert">{layout.error}</p></WidgetCard>;

  const getPath = (source: TreeNode, target: TreeNode) => {
    if (orientation === 'horizontal') {
      // Cubic bezier
      return `M ${source.x} ${source.y} C ${(source.x + target.x) / 2} ${source.y}, ${(source.x + target.x) / 2} ${target.y}, ${target.x} ${target.y}`;
    } else {
      return `M ${source.x} ${source.y} C ${source.x} ${(source.y + target.y) / 2}, ${target.x} ${(source.y + target.y) / 2}, ${target.x} ${target.y}`;
    }
  };

  return (
    <WidgetCard title={title} description={description} className={props.className}>
      <div style={{ width: '100%', height: 300, overflow: 'auto' }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '100%', minWidth: 600 }}>
          {edges.map((edge, i) => (
            <path
              key={`edge-${i}`}
              d={getPath(edge.source, edge.target)}
              fill="none"
              stroke="var(--vi-color-surface-border)"
              strokeWidth={1.5}
            />
          ))}
          {nodes.map((node, i) => (
            <g key={`node-${i}`} transform={`translate(${node.x},${node.y})`}>
              <circle
                r={6}
                fill={colors[node.depth % colors.length]}
                stroke="var(--vi-color-surface-card)"
                strokeWidth={2}
              />
              <text
                x={orientation === 'horizontal' ? (node.children ? -10 : 10) : 0}
                y={orientation === 'horizontal' ? 4 : (node.children ? -12 : 16)}
                textAnchor={orientation === 'horizontal' ? (node.children ? 'end' : 'start') : 'middle'}
                fontSize={12}
                fill="var(--vi-color-text-primary)"
              >
                {node.name}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </WidgetCard>
  );
}
