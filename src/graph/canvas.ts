import type { Graph } from '../api/types.ts';
import { collapsePairEdges, decorateEdges, type FlowEdge } from './edges.ts';
import { layoutGraph, orthogonalRoute, type PlacedNode } from './layout.ts';
import { databaseParentId, nodeBox, toCanvasNodes, type CanvasNode } from './nodes.ts';

export type CanvasModel = {
  nodes: CanvasNode[];
  edges: FlowEdge[];
  elkInvoked: boolean;
};

function absoluteBox(
  node: PlacedNode,
  byId: Map<string, PlacedNode>,
): { x: number; y: number; width: number; height: number } {
  if (node.parentId === undefined) {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  }
  const parent = byId.get(node.parentId);
  const origin = parent === undefined ? { x: 0, y: 0 } : absoluteBox(parent, byId);
  return {
    x: origin.x + node.x,
    y: origin.y + node.y,
    width: node.width,
    height: node.height,
  };
}

export async function buildCanvas(graph: Graph): Promise<CanvasModel> {
  if (graph.nodes.length === 0) {
    return { nodes: [], edges: [], elkInvoked: false };
  }
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const pairs = collapsePairEdges(graph.nodes, graph.edges);
  try {
    const laid = await layoutGraph(
      graph.nodes.map((node) => {
        const box = nodeBox(node);
        const parentId = databaseParentId(node, byId);
        return {
          id: node.id,
          width: box.width,
          height: box.height,
          ...(parentId === null ? {} : { parentId }),
        };
      }),
      pairs.map((pair) => ({ id: pair.id, source: pair.source, target: pair.target })),
    );
    const placedById = new Map(laid.nodes.map((node) => [node.id, node]));
    const routes = laid.edges.map((edge) => {
      if (edge.points.length >= 2) {
        return edge;
      }
      const source = placedById.get(edge.source);
      const target = placedById.get(edge.target);
      if (source === undefined || target === undefined) {
        return edge;
      }
      return {
        ...edge,
        points: orthogonalRoute(absoluteBox(source, placedById), absoluteBox(target, placedById)),
      };
    });
    return {
      nodes: toCanvasNodes(graph.nodes, laid.nodes),
      edges: decorateEdges(pairs, routes),
      elkInvoked: laid.elkInvoked,
    };
  } catch {
    return {
      nodes: toCanvasNodes(graph.nodes, []),
      edges: decorateEdges(pairs, []),
      elkInvoked: false,
    };
  }
}
