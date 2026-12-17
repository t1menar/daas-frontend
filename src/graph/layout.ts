import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs';

export type LayoutNode = {
  id: string;
  width: number;
  height: number;
};

export type LayoutEdge = {
  id: string;
  source: string;
  target: string;
};

export type PlacedNode = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export async function layoutGraph(nodes: LayoutNode[], edges: LayoutEdge[]): Promise<PlacedNode[]> {
  if (nodes.length === 0) {
    return [];
  }

  const known = new Map(nodes.map((node) => [node.id, node]));
  // Ребро на отсутствующий узел не отправляем в ELK: пустой и битый граф не должны падать.
  const safeEdges = edges.filter((edge) => known.has(edge.source) && known.has(edge.target));
  const root: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
    },
    children: nodes.map((node) => ({
      id: node.id,
      width: node.width,
      height: node.height,
    })),
    edges: safeEdges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };

  const laid = await new ELK().layout(root);
  return (laid.children ?? []).flatMap((child) => {
    const source = known.get(child.id);
    if (source === undefined) {
      return [];
    }
    return [
      {
        id: child.id,
        x: child.x ?? 0,
        y: child.y ?? 0,
        width: child.width ?? source.width,
        height: child.height ?? source.height,
      },
    ];
  });
}
