import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs';

export type LayoutNode = {
  id: string;
  width: number;
  height: number;
  parentId?: string | null;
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
  parentId?: string;
};

export type RoutePoint = {
  x: number;
  y: number;
};

export type RoutedEdge = {
  id: string;
  source: string;
  target: string;
  points: RoutePoint[];
};

export type LayoutResult = {
  nodes: PlacedNode[];
  edges: RoutedEdge[];
  elkInvoked: boolean;
};

type Box = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const rootLayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.padding': '[top=12,left=12,bottom=12,right=12]',
};

// Один движок и только layered: конструктор ELK по умолчанию регистрирует все алгоритмы.
let layeredEngine: InstanceType<typeof ELK> | undefined;

function elkEngine(): InstanceType<typeof ELK> {
  if (layeredEngine === undefined) {
    layeredEngine = new ELK({ algorithms: ['layered'] });
  }
  return layeredEngine;
}

const emptyLayout: LayoutResult = { nodes: [], edges: [], elkInvoked: false };

export function orthogonalRoute(source: Box, target: Box): RoutePoint[] {
  const same =
    source.x === target.x &&
    source.y === target.y &&
    source.width === target.width &&
    source.height === target.height;
  if (same) {
    const right = source.x + source.width;
    const top = source.y;
    return [
      { x: right, y: top + 12 },
      { x: right + 24, y: top + 12 },
      { x: right + 24, y: top - 12 },
      { x: right - 12, y: top - 12 },
      { x: right - 12, y: top + 12 },
    ];
  }
  const start = { x: source.x + source.width, y: source.y + source.height / 2 };
  const end = { x: target.x, y: target.y + target.height / 2 };
  const midX = (start.x + end.x) / 2;
  return [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
}

function nestingParents(nodes: LayoutNode[]): Map<string, string> {
  const known = new Set(nodes.map((node) => node.id));
  const wants = new Map<string, string>();
  for (const node of nodes) {
    const parentId = node.parentId;
    if (
      typeof parentId === 'string' &&
      parentId !== '' &&
      parentId !== node.id &&
      known.has(parentId)
    ) {
      wants.set(node.id, parentId);
    }
  }
  const cyclic = new Set<string>();
  for (const [id, parentId] of wants) {
    if (wants.has(parentId)) {
      cyclic.add(id);
    }
  }
  for (const id of cyclic) {
    wants.delete(id);
  }
  return wants;
}

function toElkNode(node: LayoutNode, children: LayoutNode[]): ElkNode {
  if (children.length === 0) {
    return { id: node.id, width: node.width, height: node.height };
  }
  return {
    id: node.id,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.padding': '[top=40,left=16,bottom=16,right=16]',
      'elk.spacing.nodeNode': '12',
      'elk.nodeSize.constraints': 'MINIMUM_SIZE',
      'elk.nodeSize.minimum': `(${Math.round(node.width)},${Math.round(node.height)})`,
    },
    children: children.map((child) => ({
      id: child.id,
      width: child.width,
      height: child.height,
    })),
  };
}

function placeTree(elkNode: ElkNode, parentId: string | undefined, into: PlacedNode[]) {
  for (const child of elkNode.children ?? []) {
    const placed: PlacedNode = {
      id: child.id,
      x: child.x ?? 0,
      y: child.y ?? 0,
      width: child.width ?? 0,
      height: child.height ?? 0,
    };
    if (parentId !== undefined) {
      placed.parentId = parentId;
    }
    into.push(placed);
    placeTree(child, child.id, into);
  }
}

function sectionPoints(edge: NonNullable<ElkNode['edges']>[number]): RoutePoint[] {
  const points: RoutePoint[] = [];
  for (const section of edge.sections ?? []) {
    points.push(section.startPoint);
    if (section.bendPoints !== undefined) {
      points.push(...section.bendPoints);
    }
    points.push(section.endPoint);
  }
  return points;
}

function absoluteBox(node: PlacedNode, byId: Map<string, PlacedNode>): Box {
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

export async function layoutGraph(nodes: LayoutNode[], edges: LayoutEdge[]): Promise<LayoutResult> {
  if (nodes.length === 0) {
    return emptyLayout;
  }

  const parents = nestingParents(nodes);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const childrenOf = new Map<string, LayoutNode[]>();
  for (const node of nodes) {
    const parentId = parents.get(node.id);
    if (parentId === undefined) {
      continue;
    }
    const list = childrenOf.get(parentId) ?? [];
    list.push(node);
    childrenOf.set(parentId, list);
  }

  const anchor = (id: string) => parents.get(id) ?? id;
  const elkEdges = edges.flatMap((edge) => {
    if (!byId.has(edge.source) || !byId.has(edge.target)) {
      return [];
    }
    return [
      {
        id: edge.id,
        sources: [anchor(edge.source)],
        targets: [anchor(edge.target)],
      },
    ];
  });

  const root: ElkNode = {
    id: 'root',
    layoutOptions: rootLayoutOptions,
    children: nodes
      .filter((node) => !parents.has(node.id))
      .map((node) => toElkNode(node, childrenOf.get(node.id) ?? [])),
    edges: elkEdges,
  };

  const laid = await elkEngine().layout(root);
  const placed: PlacedNode[] = [];
  placeTree(laid, undefined, placed);
  const placedIds = new Set(placed.map((node) => node.id));
  for (const node of nodes) {
    if (!placedIds.has(node.id)) {
      placed.push({ id: node.id, x: 0, y: 0, width: node.width, height: node.height });
    }
  }

  const placedById = new Map(placed.map((node) => [node.id, node]));
  const routed: RoutedEdge[] = (laid.edges ?? []).map((edge) => {
    const source = edge.sources[0] ?? '';
    const target = edge.targets[0] ?? '';
    let points = sectionPoints(edge);
    if (points.length < 2) {
      const sourceBox = placedById.get(source);
      const targetBox = placedById.get(target);
      if (sourceBox !== undefined && targetBox !== undefined) {
        points = orthogonalRoute(
          absoluteBox(sourceBox, placedById),
          absoluteBox(targetBox, placedById),
        );
      }
    }
    return { id: edge.id ?? '', source, target, points };
  });

  return { nodes: placed, edges: routed, elkInvoked: true };
}
