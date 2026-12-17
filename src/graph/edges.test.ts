import { describe, expect, it } from 'vitest';
import type { GraphEdge, GraphNode } from '../api/types.ts';
import { collapsePairEdges, decorateEdges, formatBadge } from './edges.ts';
import type { RoutedEdge } from './layout.ts';

const serviceA = '00000000-0000-4000-8000-0000000000a1';
const serviceB = '00000000-0000-4000-8000-0000000000a2';
const databaseId = '00000000-0000-4000-8000-0000000000d1';
const stubId = '00000000-0000-4000-8000-0000000000c1';
const candidateService = '00000000-0000-4000-8000-0000000000b1';
const candidateTenant = '00000000-0000-4000-8000-000000000011';

function service(id: string, label: string): GraphNode {
  return {
    id,
    kind: 'service',
    label,
    foreign: false,
    stale: false,
    ambiguous: false,
    candidates: [],
  };
}

function edge(
  id: string,
  source: string,
  target: string,
  badge: GraphEdge['badge'],
  uiState: GraphEdge['ui_state'] = 'confirmed',
  bidirectional = false,
): GraphEdge {
  return { id, source, target, ui_state: uiState, bidirectional, badge };
}

const nodes: GraphNode[] = [
  service(serviceA, 'checkout'),
  service(serviceB, 'billing'),
  {
    id: databaseId,
    kind: 'database',
    label: 'orders',
    parent_id: serviceA,
    foreign: false,
    stale: false,
    ambiguous: false,
    candidates: [],
  },
  {
    id: stubId,
    kind: 'stub',
    label: 'alias',
    foreign: false,
    stale: false,
    ambiguous: true,
    candidates: [
      {
        service_id: candidateService,
        service_name: 'billing',
        tenant_id: candidateTenant,
        tenant_name: 'payments',
      },
    ],
  },
];

describe('formatBadge', () => {
  it('AC-FRONTEND-008: пишет ненулевые HTTP и gRPC через среднюю точку', () => {
    const text = formatBadge({ http: 7, grpc: 3, broker: 0, db: 0 });
    expect(text).toBe('HTTP 7 \u00b7 gRPC 3');
    expect(text.includes('\u2014')).toBe(false);
    expect(text.includes('\u2013')).toBe(false);
  });

  it('пропускает нули и сохраняет порядок http, grpc, broker, db', () => {
    expect(formatBadge({ http: 1, grpc: 2, broker: 3, db: 4 })).toBe(
      'HTTP 1 \u00b7 gRPC 2 \u00b7 Broker 3 \u00b7 DB 4',
    );
    expect(formatBadge({ http: 0, grpc: 0, broker: 2, db: 0 })).toBe('Broker 2');
    expect(formatBadge({ http: 0, grpc: 0, broker: 0, db: 0 })).toBe('');
    expect(formatBadge({ http: -1, grpc: 0, broker: 0, db: 5 })).toBe('DB 5');
  });
});

describe('collapsePairEdges', () => {
  it('на пустом списке возвращает пустой список', () => {
    expect(collapsePairEdges([], [])).toEqual([]);
  });

  it('сохраняет ui_state как в API и не выводит его из счётчиков', () => {
    const collapsed = collapsePairEdges(nodes, [
      edge('e1', serviceA, serviceB, { http: 0, grpc: 0, broker: 0, db: 9 }, 'confirmed'),
    ]);
    expect(collapsed).toEqual([
      {
        id: 'e1',
        source: serviceA,
        target: serviceB,
        uiState: 'confirmed',
        bidirectional: false,
        badgeText: 'DB 9',
        reviewText: null,
      },
    ]);
  });

  it('AC-FRONTEND-008 и AC-FRONTEND-030: одна линия на пару, бейдж и две стрелки', () => {
    const collapsed = collapsePairEdges(nodes, [
      edge('e-db', serviceB, databaseId, { http: 7, grpc: 3, broker: 0, db: 0 }, 'confirmed'),
      edge('e-back', serviceA, serviceB, { http: 0, grpc: 0, broker: 1, db: 2 }, 'assumed'),
    ]);
    expect(collapsed).toHaveLength(1);
    expect(collapsed[0]).toEqual({
      id: 'e-db',
      source: serviceB,
      target: serviceA,
      uiState: 'assumed',
      bidirectional: true,
      badgeText: 'HTTP 7 \u00b7 gRPC 3 \u00b7 Broker 1 \u00b7 DB 2',
      reviewText: 'требует проверки',
    });
  });

  it('не подставляет кандидата неоднозначной заглушки целью ребра', () => {
    const collapsed = collapsePairEdges(nodes, [
      edge('e-stub', serviceA, stubId, { http: 1, grpc: 0, broker: 0, db: 0 }),
    ]);
    expect(collapsed[0]).toMatchObject({ source: serviceA, target: stubId });
    expect(collapsed.some((item) => item.target === candidateService)).toBe(false);
    expect(collapsed.some((item) => item.source === candidateService)).toBe(false);
  });

  it('суммирует повтор той же стороны и уважает флаг bidirectional', () => {
    const collapsed = collapsePairEdges(
      [service(serviceA, 'checkout'), service(serviceB, 'billing')],
      [
        edge('e1', serviceA, serviceB, { http: 2, grpc: 0, broker: 0, db: 0 }, 'confirmed', true),
        edge('e2', serviceA, serviceB, { http: 1, grpc: 4, broker: 0, db: 0 }, 'confirmed'),
      ],
    );
    expect(collapsed).toHaveLength(1);
    expect(collapsed[0]).toMatchObject({
      id: 'e1',
      source: serviceA,
      target: serviceB,
      bidirectional: true,
      uiState: 'confirmed',
      badgeText: 'HTTP 3 \u00b7 gRPC 4',
      reviewText: null,
    });
  });

  it('отбрасывает ребро с отсутствующим концом', () => {
    expect(
      collapsePairEdges(
        [service(serviceA, 'checkout')],
        [edge('e', serviceA, serviceB, { http: 1, grpc: 0, broker: 0, db: 0 })],
      ),
    ).toEqual([]);
  });
});

describe('decorateEdges', () => {
  it('AC-FRONTEND-030: ставит стрелку на конец, а для bidirectional ещё и на начало', () => {
    const [confirmed, both] = decorateEdges(
      [
        {
          id: 'e1',
          source: serviceA,
          target: serviceB,
          uiState: 'confirmed',
          bidirectional: false,
          badgeText: 'HTTP 7 \u00b7 gRPC 3',
          reviewText: null,
        },
        {
          id: 'e2',
          source: serviceA,
          target: serviceB,
          uiState: 'assumed',
          bidirectional: true,
          badgeText: '',
          reviewText: 'требует проверки',
        },
      ],
      [],
    );
    expect(confirmed).toMatchObject({
      id: 'e1',
      type: 'orthogonal',
      markerEnd: { type: 'arrowclosed' },
      data: { badgeText: 'HTTP 7 \u00b7 gRPC 3', reviewText: null, uiState: 'confirmed' },
    });
    expect(confirmed?.markerStart).toBeUndefined();
    expect(confirmed?.style?.strokeDasharray).toBeUndefined();
    expect(both).toMatchObject({
      markerEnd: { type: 'arrowclosed' },
      markerStart: { type: 'arrowclosed' },
      style: { strokeDasharray: '6 4' },
      data: { reviewText: 'требует проверки', uiState: 'assumed' },
    });
  });

  it('подставляет точки ELK по id ребра', () => {
    const routes: RoutedEdge[] = [
      {
        id: 'e1',
        source: serviceA,
        target: serviceB,
        points: [
          { x: 10, y: 20 },
          { x: 40, y: 20 },
        ],
      },
    ];
    const [flow] = decorateEdges(
      [
        {
          id: 'e1',
          source: serviceA,
          target: serviceB,
          uiState: 'confirmed',
          bidirectional: false,
          badgeText: 'HTTP 1',
          reviewText: null,
        },
      ],
      routes,
    );
    expect(flow?.data.points).toEqual([
      { x: 10, y: 20 },
      { x: 40, y: 20 },
    ]);
  });
});
