import type { Edge } from '@xyflow/react';
import type { GraphEdge, GraphEdgeBadge, GraphNode, UiState } from '../api/types.ts';
import type { RoutePoint, RoutedEdge } from './layout.ts';
import { databaseParentId } from './nodes.ts';

const badgeLabels = [
  ['http', 'HTTP'],
  ['grpc', 'gRPC'],
  ['broker', 'Broker'],
  ['db', 'DB'],
] as const;

const dot = ' \u00b7 ';

export function formatBadge(badge: GraphEdgeBadge): string {
  return badgeLabels
    .filter(([key]) => badge[key] > 0)
    .map(([key, label]) => `${label} ${badge[key]}`)
    .join(dot);
}

export type PairEdge = {
  id: string;
  source: string;
  target: string;
  uiState: UiState;
  bidirectional: boolean;
  badgeText: string;
  reviewText: string | null;
};

type Marker = {
  type: 'arrowclosed';
  width: number;
  height: number;
  color: string;
};

const arrow: Marker = { type: 'arrowclosed', width: 18, height: 18, color: '#1b1b1b' };

export type FlowEdgeData = {
  uiState: UiState;
  bidirectional: boolean;
  badgeText: string;
  reviewText: string | null;
  points: RoutePoint[];
};

export type FlowEdge = Edge<FlowEdgeData, 'orthogonal'> & {
  markerEnd: Marker;
  data: FlowEdgeData;
};

function pairKey(source: string, target: string): string {
  return source < target ? `${source}\0${target}` : `${target}\0${source}`;
}

function addBadge(left: GraphEdgeBadge, right: GraphEdgeBadge): GraphEdgeBadge {
  return {
    http: left.http + right.http,
    grpc: left.grpc + right.grpc,
    broker: left.broker + right.broker,
    db: left.db + right.db,
  };
}

export function collapsePairEdges(nodes: GraphNode[], edges: GraphEdge[]): PairEdge[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const parents = new Map<string, string>();
  for (const node of nodes) {
    const parentId = databaseParentId(node, byId);
    if (parentId !== null) {
      parents.set(node.id, parentId);
    }
  }
  const anchor = (id: string) => parents.get(id) ?? id;

  type Acc = {
    id: string;
    source: string;
    target: string;
    uiState: UiState;
    bidirectional: boolean;
    badge: GraphEdgeBadge;
  };
  const pairs = new Map<string, Acc>();

  for (const edge of edges) {
    if (!byId.has(edge.source) || !byId.has(edge.target)) {
      continue;
    }
    const source = anchor(edge.source);
    const target = anchor(edge.target);
    const key = pairKey(source, target);
    const existing = pairs.get(key);
    if (existing === undefined) {
      pairs.set(key, {
        id: edge.id,
        source,
        target,
        uiState: edge.ui_state,
        bidirectional: edge.bidirectional,
        badge: { ...edge.badge },
      });
      continue;
    }
    const opposite = existing.source === target && existing.target === source && source !== target;
    if (opposite || edge.bidirectional) {
      existing.bidirectional = true;
    }
    if (edge.ui_state === 'assumed') {
      existing.uiState = 'assumed';
    }
    existing.badge = addBadge(existing.badge, edge.badge);
  }

  return [...pairs.values()].map((pair) => ({
    id: pair.id,
    source: pair.source,
    target: pair.target,
    uiState: pair.uiState,
    bidirectional: pair.bidirectional,
    badgeText: formatBadge(pair.badge),
    reviewText: pair.uiState === 'assumed' ? 'требует проверки' : null,
  }));
}

export function decorateEdges(pairs: PairEdge[], routes: RoutedEdge[]): FlowEdge[] {
  const byId = new Map(routes.map((route) => [route.id, route]));
  return pairs.map((pair) => {
    const flow: FlowEdge = {
      id: pair.id,
      source: pair.source,
      target: pair.target,
      type: 'orthogonal',
      markerEnd: arrow,
      style:
        pair.uiState === 'assumed'
          ? { stroke: '#1b1b1b', strokeDasharray: '6 4' }
          : { stroke: '#1b1b1b' },
      data: {
        uiState: pair.uiState,
        bidirectional: pair.bidirectional,
        badgeText: pair.badgeText,
        reviewText: pair.reviewText,
        points: byId.get(pair.id)?.points ?? [],
      },
    };
    if (pair.bidirectional) {
      flow.markerStart = arrow;
    }
    return flow;
  });
}
