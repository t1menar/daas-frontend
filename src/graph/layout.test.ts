import { afterEach, describe, expect, it } from 'vitest';
import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs';
import { layoutGraph, orthogonalRoute, type LayoutNode } from './layout.ts';

const node = { id: 'a', width: 180, height: 48 };

function expectOrthogonal(points: Array<{ x: number; y: number }>) {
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

describe('layoutGraph', () => {
  const layouts: ElkNode[] = [];
  const original = ELK.prototype.layout;

  afterEach(() => {
    layouts.length = 0;
    ELK.prototype.layout = original;
  });

  function spyLayout() {
    ELK.prototype.layout = function (graph: ElkNode) {
      layouts.push(graph);
      return original.call(this, graph);
    };
  }

  it('на пустом графе не вызывает ELK', async () => {
    spyLayout();
    await expect(layoutGraph([], [])).resolves.toEqual({
      nodes: [],
      edges: [],
      elkInvoked: false,
    });
    expect(layouts).toHaveLength(0);
  });

  it('даёт конечные координаты одному узлу', async () => {
    const placed = await layoutGraph([node], []);
    expect(placed.nodes).toHaveLength(1);
    expect(placed.nodes[0]).toMatchObject({ id: 'a', width: 180, height: 48 });
    expect(Number.isFinite(placed.nodes[0]?.x)).toBe(true);
    expect(Number.isFinite(placed.nodes[0]?.y)).toBe(true);
    expect(placed.elkInvoked).toBe(true);
  });

  it('раскладывает два узла ортогональным ребром', async () => {
    const placed = await layoutGraph(
      [node, { id: 'b', width: 180, height: 48 }],
      [{ id: 'e', source: 'a', target: 'b' }],
    );
    expect(placed.nodes.map((item) => item.id).sort()).toEqual(['a', 'b']);
    for (const item of placed.nodes) {
      expect(Number.isFinite(item.x)).toBe(true);
      expect(Number.isFinite(item.y)).toBe(true);
    }
    expect(placed.edges).toHaveLength(1);
    const route = placed.edges[0];
    expect(route).toMatchObject({ id: 'e', source: 'a', target: 'b' });
    if (route === undefined) {
      throw new Error('нет ребра');
    }
    expectOrthogonal(route.points);
  });

  it('не падает на ребре с отсутствующим концом', async () => {
    const placed = await layoutGraph([node], [{ id: 'e', source: 'a', target: 'missing' }]);
    expect(placed.nodes.map((item) => item.id)).toEqual(['a']);
    expect(placed.edges).toEqual([]);
  });

  it('AC-FRONTEND-004: передаёт в ELK layered, RIGHT, ORTHOGONAL и LAYER_SWEEP', async () => {
    spyLayout();
    await layoutGraph(
      [node, { id: 'b', width: 180, height: 48 }],
      [{ id: 'e', source: 'a', target: 'b' }],
    );
    expect(layouts).toHaveLength(1);
    expect(layouts[0]?.layoutOptions).toMatchObject({
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
    });
  });

  it('AC-FRONTEND-005: вкладывает узел с parentId и крепит внешнее ребро к родителю', async () => {
    spyLayout();
    const nodes: LayoutNode[] = [
      { id: 'svc', width: 200, height: 64 },
      { id: 'db', width: 160, height: 40, parentId: 'svc' },
      { id: 'ext', width: 180, height: 48 },
    ];
    const placed = await layoutGraph(nodes, [{ id: 'e', source: 'ext', target: 'db' }]);
    const root = layouts[0];
    const compound = root?.children?.find((child) => child.id === 'svc');
    expect(compound?.children?.map((child) => child.id)).toEqual(['db']);
    expect(root?.edges?.[0]).toMatchObject({ sources: ['ext'], targets: ['svc'] });

    const service = placed.nodes.find((item) => item.id === 'svc');
    const database = placed.nodes.find((item) => item.id === 'db');
    const external = placed.nodes.find((item) => item.id === 'ext');
    expect(service).toBeDefined();
    expect(database).toBeDefined();
    expect(external?.parentId).toBeUndefined();
    expect(database?.parentId).toBe('svc');
    if (service === undefined || database === undefined) {
      throw new Error('нет узла');
    }
    expect(database.x).toBeGreaterThanOrEqual(0);
    expect(database.y).toBeGreaterThanOrEqual(0);
    expect(database.x + database.width).toBeLessThanOrEqual(service.width + 0.01);
    expect(database.y + database.height).toBeLessThanOrEqual(service.height + 0.01);
    expect(placed.edges[0]).toMatchObject({ id: 'e', source: 'ext', target: 'svc' });
    expectOrthogonal(placed.edges[0]?.points ?? []);
  });

  it('оставляет узел сверху, если родителя нет', async () => {
    const placed = await layoutGraph(
      [
        { id: 'db', width: 160, height: 40, parentId: 'missing' },
        { id: 'svc', width: 200, height: 64 },
      ],
      [],
    );
    expect(placed.nodes.find((item) => item.id === 'db')?.parentId).toBeUndefined();
    expect(placed.nodes.map((item) => item.id).sort()).toEqual(['db', 'svc']);
  });

  it('не зацикливает взаимных родителей', async () => {
    const placed = await layoutGraph(
      [
        { id: 'a', width: 80, height: 40, parentId: 'b' },
        { id: 'b', width: 80, height: 40, parentId: 'a' },
      ],
      [],
    );
    expect(placed.nodes.every((item) => item.parentId === undefined)).toBe(true);
    expect(placed.nodes).toHaveLength(2);
  });
});

describe('orthogonalRoute', () => {
  it('строит ортогональную ломаную между разными узлами', () => {
    const points = orthogonalRoute(
      { x: 0, y: 0, width: 100, height: 40 },
      { x: 220, y: 80, width: 100, height: 40 },
    );
    expectOrthogonal(points);
    expect(points[0]).toEqual({ x: 100, y: 20 });
    expect(points[points.length - 1]).toEqual({ x: 220, y: 100 });
  });

  it('строит ортогональную петлю вокруг одного узла', () => {
    const box = { x: 10, y: 20, width: 100, height: 40 };
    const points = orthogonalRoute(box, box);
    expectOrthogonal(points);
    expect(points.length).toBeGreaterThan(2);
  });
});
