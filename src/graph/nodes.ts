import type { Node } from '@xyflow/react';
import type { AliasCandidate, GraphNode, GraphNodeKind } from '../api/types.ts';
import type { PlacedNode } from './layout.ts';

const leafSize: Record<GraphNodeKind, { width: number; height: number }> = {
  service: { width: 200, height: 64 },
  database: { width: 160, height: 40 },
  broker: { width: 180, height: 48 },
  stub: { width: 240, height: 72 },
};

export function databaseParentId(
  node: GraphNode,
  byId: ReadonlyMap<string, GraphNode>,
): string | null {
  if (node.kind !== 'database') {
    return null;
  }
  const parentId = node.parent_id;
  if (typeof parentId !== 'string' || parentId === '' || parentId === node.id) {
    return null;
  }
  const parent = byId.get(parentId);
  if (parent === undefined || parent.kind !== 'service') {
    return null;
  }
  return parent.id;
}

export function nodeBox(node: GraphNode): { width: number; height: number } {
  if (node.kind !== 'stub') {
    return leafSize[node.kind];
  }
  const extra = node.ambiguous ? 22 + node.candidates.length * 22 : 0;
  return { width: 240, height: leafSize.stub.height + extra };
}

export function nodeClassName(node: GraphNode): string {
  const parts = [`kind-${node.kind}`];
  if (node.kind === 'stub' || node.ambiguous) {
    parts.push('node-stub');
  }
  if (node.ambiguous) {
    parts.push('node-ambiguous');
  }
  if (node.foreign) {
    parts.push('foreign-tenant');
  }
  if (node.stale) {
    parts.push('node-stale');
  }
  return parts.join(' ');
}

export function nodeCaptions(node: GraphNode): string[] {
  const lines: string[] = [];
  if (node.kind === 'stub') {
    lines.push(node.ambiguous ? 'неоднозначно' : 'не инициализирован');
  } else if (node.ambiguous) {
    lines.push('неоднозначно');
  }
  if (node.stale) {
    lines.push('документация может быть неактуальна');
  }
  return lines;
}

export function canvasServiceId(node: GraphNode): string | null {
  if (node.kind !== 'service') {
    return null;
  }
  if (typeof node.service_id === 'string' && node.service_id !== '') {
    return node.service_id;
  }
  return node.id;
}

export type CanvasNodeData = {
  label: string;
  kind: GraphNodeKind;
  serviceId: string | null;
  captions: string[];
  foreign: boolean;
  tenantName: string | null;
  candidates: AliasCandidate[];
  stale: boolean;
  ambiguous: boolean;
};

export type CanvasNode = Node<CanvasNodeData, 'daas'>;

function tenantNameOf(node: GraphNode): string | null {
  if (typeof node.tenant_name !== 'string' || node.tenant_name === '') {
    return null;
  }
  return node.tenant_name;
}

export function toCanvasNodes(nodes: GraphNode[], placed: PlacedNode[]): CanvasNode[] {
  const byPlaced = new Map(placed.map((item) => [item.id, item]));
  const canvas = nodes.map((node) => {
    const spot = byPlaced.get(node.id);
    const box = nodeBox(node);
    const width = spot?.width ?? box.width;
    const height = spot?.height ?? box.height;
    const style: NonNullable<CanvasNode['style']> = { width, height };
    if (node.stale) {
      style.opacity = 0.45;
    }
    const result: CanvasNode = {
      id: node.id,
      type: 'daas',
      position: { x: spot?.x ?? 0, y: spot?.y ?? 0 },
      width,
      height,
      style,
      className: nodeClassName(node),
      draggable: true,
      connectable: false,
      data: {
        label: node.label,
        kind: node.kind,
        serviceId: canvasServiceId(node),
        captions: nodeCaptions(node),
        foreign: node.foreign,
        tenantName: tenantNameOf(node),
        candidates: node.candidates,
        stale: node.stale,
        ambiguous: node.ambiguous,
      },
    };
    if (spot?.parentId !== undefined) {
      result.parentId = spot.parentId;
      result.extent = 'parent';
    }
    return result;
  });
  canvas.sort(
    (left, right) => Number(left.parentId !== undefined) - Number(right.parentId !== undefined),
  );
  return canvas;
}
