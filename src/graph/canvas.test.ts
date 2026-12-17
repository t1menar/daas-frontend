import { afterEach, describe, expect, it } from 'vitest';
import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs';
import type { Graph, GraphNode } from '../api/types.ts';
import { buildCanvas } from './canvas.ts';

function id(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

function service(index: number): GraphNode {
  return {
    id: id(index),
    kind: 'service',
    label: `svc-${index}`,
    foreign: false,
    stale: false,
    ambiguous: false,
    candidates: [],
  };
}

describe('buildCanvas', () => {
  const original = ELK.prototype.layout;
  let calls = 0;

  afterEach(() => {
    calls = 0;
    ELK.prototype.layout = original;
  });

  function spyLayout() {
    ELK.prototype.layout = function (graph: ElkNode) {
      calls += 1;
      return original.call(this, graph);
    };
  }

  it('AC-FRONTEND-004: на 20 узлах вызывает ELK один раз', async () => {
    spyLayout();
    const nodes = Array.from({ length: 20 }, (_item, index) => service(index));
    const edges = nodes.slice(0, -1).map((node, index) => ({
      id: `e${index}`,
      source: node.id,
      target: id(index + 1),
      ui_state: 'confirmed' as const,
      bidirectional: false,
      badge: { http: 1, grpc: 0, broker: 0, db: 0 },
    }));
    const canvas = await buildCanvas({ nodes, edges });
    expect(calls).toBe(1);
    expect(canvas.elkInvoked).toBe(true);
    expect(canvas.nodes).toHaveLength(20);
    expect(canvas.edges).toHaveLength(19);
    for (const edge of canvas.edges) {
      const points = edge.data.points;
      expect(points.length).toBeGreaterThan(1);
      for (let index = 1; index < points.length; index += 1) {
        const previous = points[index - 1];
        const current = points[index];
        if (previous === undefined || current === undefined) {
          throw new Error('точка маршрута пустая');
        }
        const horizontal = Math.abs(previous.y - current.y) < 0.01;
        const vertical = Math.abs(previous.x - current.x) < 0.01;
        expect(horizontal || vertical).toBe(true);
      }
    }
  });

  it('на пустом графе не вызывает ELK', async () => {
    spyLayout();
    const canvas = await buildCanvas({ nodes: [], edges: [] });
    expect(calls).toBe(0);
    expect(canvas).toEqual({ nodes: [], edges: [], elkInvoked: false });
  });

  it('AC-FRONTEND-005: база целиком внутри границ сервиса', async () => {
    const serviceId = id(1);
    const databaseId = id(2);
    const externalId = id(3);
    const graph: Graph = {
      nodes: [
        service(1),
        {
          id: databaseId,
          kind: 'database',
          label: 'orders',
          parent_id: serviceId,
          foreign: false,
          stale: false,
          ambiguous: false,
          candidates: [],
        },
        { ...service(3), label: 'billing' },
      ],
      edges: [
        {
          id: 'e1',
          source: externalId,
          target: databaseId,
          ui_state: 'confirmed',
          bidirectional: false,
          badge: { http: 0, grpc: 0, broker: 0, db: 1 },
        },
      ],
    };
    const canvas = await buildCanvas(graph);
    const parent = canvas.nodes.find((node) => node.id === serviceId);
    const database = canvas.nodes.find((node) => node.id === databaseId);
    expect(parent).toBeDefined();
    expect(database?.parentId).toBe(serviceId);
    if (parent === undefined || database === undefined) {
      throw new Error('нет узла');
    }
    expect(database.position.x).toBeGreaterThanOrEqual(0);
    expect(database.position.y).toBeGreaterThanOrEqual(0);
    expect(database.position.x + (database.width ?? 0)).toBeLessThanOrEqual(
      (parent.width ?? 0) + 0.01,
    );
    expect(database.position.y + (database.height ?? 0)).toBeLessThanOrEqual(
      (parent.height ?? 0) + 0.01,
    );
    expect(canvas.edges[0]).toMatchObject({ source: externalId, target: serviceId });
    expect(canvas.nodes.findIndex((node) => node.id === serviceId)).toBeLessThan(
      canvas.nodes.findIndex((node) => node.id === databaseId),
    );
  });

  it('если ELK бросает ошибку, холст остаётся с узлами в нуле', async () => {
    ELK.prototype.layout = function () {
      calls += 1;
      return Promise.reject(new Error('elk'));
    };
    const canvas = await buildCanvas({ nodes: [service(1)], edges: [] });
    expect(calls).toBe(1);
    expect(canvas.elkInvoked).toBe(false);
    expect(canvas.nodes[0]).toMatchObject({
      id: id(1),
      position: { x: 0, y: 0 },
      data: { label: 'svc-1' },
    });
  });
});
