import { describe, expect, it } from 'vitest';
import type { AliasCandidate, GraphNode } from '../api/types.ts';
import type { PlacedNode } from './layout.ts';
import {
  canvasServiceId,
  databaseParentId,
  nodeCaptions,
  nodeClassName,
  toCanvasNodes,
} from './nodes.ts';

const serviceId = '00000000-0000-4000-8000-0000000000a1';
const otherId = '00000000-0000-4000-8000-0000000000a2';
const databaseId = '00000000-0000-4000-8000-0000000000d1';
const brokerId = '00000000-0000-4000-8000-0000000000e1';
const stubId = '00000000-0000-4000-8000-0000000000c1';
const tenantId = '00000000-0000-4000-8000-000000000010';

function node(partial: Pick<GraphNode, 'id' | 'kind' | 'label'> & Partial<GraphNode>): GraphNode {
  return {
    foreign: false,
    stale: false,
    ambiguous: false,
    candidates: [],
    ...partial,
  };
}

const billing: AliasCandidate = {
  service_id: otherId,
  service_name: 'billing',
  tenant_id: tenantId,
  tenant_name: 'payments',
};

describe('databaseParentId', () => {
  const service = node({ id: serviceId, kind: 'service', label: 'checkout' });
  const byId = new Map<string, GraphNode>([[service.id, service]]);

  it('возвращает сервис-владелец для базы', () => {
    const database = node({
      id: databaseId,
      kind: 'database',
      label: 'orders',
      parent_id: serviceId,
    });
    expect(databaseParentId(database, byId)).toBe(serviceId);
  });

  it('не вкладывает базу без сервиса, брокера и сам сервис', () => {
    expect(
      databaseParentId(
        node({ id: databaseId, kind: 'database', label: 'orders', parent_id: null }),
        byId,
      ),
    ).toBeNull();
    expect(
      databaseParentId(
        node({ id: databaseId, kind: 'database', label: 'orders', parent_id: 'missing' }),
        byId,
      ),
    ).toBeNull();
    expect(
      databaseParentId(
        node({ id: brokerId, kind: 'broker', label: 'kafka', parent_id: serviceId }),
        byId,
      ),
    ).toBeNull();
    expect(
      databaseParentId(
        node({ id: otherId, kind: 'service', label: 'billing', parent_id: serviceId }),
        byId,
      ),
    ).toBeNull();
  });
});

describe('nodeClassName', () => {
  it('помечает чужой тенант, заглушку, неоднозначность и устаревание', () => {
    expect(nodeClassName(node({ id: serviceId, kind: 'service', label: 'checkout' }))).toBe(
      'kind-service',
    );
    expect(
      nodeClassName(
        node({
          id: serviceId,
          kind: 'service',
          label: 'billing',
          foreign: true,
          tenant_name: 'payments',
        }),
      ),
    ).toBe('kind-service foreign-tenant');
    expect(nodeClassName(node({ id: stubId, kind: 'stub', label: 'alias' }))).toBe(
      'kind-stub node-stub',
    );
    expect(nodeClassName(node({ id: stubId, kind: 'stub', label: 'alias', ambiguous: true }))).toBe(
      'kind-stub node-stub node-ambiguous',
    );
    expect(
      nodeClassName(node({ id: serviceId, kind: 'service', label: 'checkout', stale: true })),
    ).toBe('kind-service node-stale');
  });
});

describe('nodeCaptions', () => {
  it('различает заглушку, неоднозначность и устаревшую документацию', () => {
    expect(nodeCaptions(node({ id: stubId, kind: 'stub', label: 'alias' }))).toEqual([
      'не инициализирован',
    ]);
    expect(
      nodeCaptions(
        node({
          id: stubId,
          kind: 'stub',
          label: 'alias',
          ambiguous: true,
          candidates: [billing],
        }),
      ),
    ).toEqual(['неоднозначно']);
    expect(nodeCaptions(node({ id: stubId, kind: 'stub', label: 'alias', stale: true }))).toEqual([
      'не инициализирован',
      'документация может быть неактуальна',
    ]);
    expect(
      nodeCaptions(node({ id: serviceId, kind: 'service', label: 'checkout', stale: true })),
    ).toEqual(['документация может быть неактуальна']);
    expect(nodeCaptions(node({ id: serviceId, kind: 'service', label: 'checkout' }))).toEqual([]);
  });
});

describe('canvasServiceId', () => {
  it('берёт service_id сервиса и не открывает базу', () => {
    expect(
      canvasServiceId(
        node({
          id: serviceId,
          kind: 'service',
          label: 'checkout',
          service_id: otherId,
        }),
      ),
    ).toBe(otherId);
    expect(canvasServiceId(node({ id: serviceId, kind: 'service', label: 'checkout' }))).toBe(
      serviceId,
    );
    expect(
      canvasServiceId(
        node({ id: databaseId, kind: 'database', label: 'orders', service_id: serviceId }),
      ),
    ).toBeNull();
  });
});

describe('toCanvasNodes', () => {
  it('AC-FRONTEND-005: ставит базу внутрь сервиса и рисует родителя раньше ребёнка', () => {
    const graphNodes = [
      node({ id: databaseId, kind: 'database', label: 'orders', parent_id: serviceId }),
      node({ id: serviceId, kind: 'service', label: 'checkout' }),
    ];
    const placed: PlacedNode[] = [
      { id: serviceId, x: 12, y: 20, width: 220, height: 120 },
      { id: databaseId, x: 16, y: 44, width: 160, height: 40, parentId: serviceId },
    ];
    const canvas = toCanvasNodes(graphNodes, placed);
    expect(canvas.map((item) => item.id)).toEqual([serviceId, databaseId]);
    const database = canvas[1];
    expect(database).toMatchObject({
      parentId: serviceId,
      extent: 'parent',
      type: 'daas',
      connectable: false,
      draggable: true,
      position: { x: 16, y: 44 },
      width: 160,
      height: 40,
      style: { width: 160, height: 40 },
    });
  });

  it('кладёт opacity 0.45 на устаревший узел и класс foreign-tenant на чужой', () => {
    const graphNodes = [
      node({
        id: serviceId,
        kind: 'service',
        label: 'billing',
        foreign: true,
        stale: true,
        tenant_name: 'payments',
      }),
    ];
    const placed: PlacedNode[] = [{ id: serviceId, x: 12, y: 12, width: 200, height: 64 }];
    const [canvas] = toCanvasNodes(graphNodes, placed);
    expect(canvas?.className).toBe('kind-service foreign-tenant node-stale');
    expect(canvas?.style?.opacity).toBe(0.45);
    expect(canvas?.data.tenantName).toBe('payments');
    expect(canvas?.data.captions).toEqual(['документация может быть неактуальна']);
  });

  it('сохраняет кандидатов неоднозначной заглушки', () => {
    const graphNodes = [
      node({
        id: stubId,
        kind: 'stub',
        label: 'alias',
        ambiguous: true,
        candidates: [billing],
      }),
    ];
    const placed: PlacedNode[] = [{ id: stubId, x: 30, y: 40, width: 240, height: 110 }];
    const [canvas] = toCanvasNodes(graphNodes, placed);
    expect(canvas?.data.captions).toEqual(['неоднозначно']);
    expect(canvas?.data.candidates).toEqual([billing]);
    expect(canvas?.data.ambiguous).toBe(true);
  });

  it('не теряет узел без координат раскладки', () => {
    const graphNodes = [node({ id: serviceId, kind: 'service', label: 'checkout' })];
    const [canvas] = toCanvasNodes(graphNodes, []);
    expect(canvas).toMatchObject({
      id: serviceId,
      position: { x: 0, y: 0 },
      data: { label: 'checkout' },
    });
  });
});
