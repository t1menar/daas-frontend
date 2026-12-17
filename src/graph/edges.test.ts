import { describe, expect, it } from 'vitest';
import { toFlowEdges } from './edges.ts';
import type { GraphEdge } from '../api/types.ts';

function edge(uiState: GraphEdge['ui_state'], bidirectional = false): GraphEdge {
  return {
    id: 'e1',
    source: '00000000-0000-4000-8000-0000000000a1',
    target: '00000000-0000-4000-8000-0000000000a2',
    ui_state: uiState,
    bidirectional,
    badge: { http: 0, grpc: 0, broker: 0, db: 0 },
  };
}

describe('toFlowEdges', () => {
  it('на пустом списке возвращает пустой список', () => {
    expect(toFlowEdges([])).toEqual([]);
  });

  it('сохраняет концы ребра, ui_state и bidirectional', () => {
    const source = edge('assumed', true);
    expect(toFlowEdges([source])).toEqual([
      {
        id: 'e1',
        source: source.source,
        target: source.target,
        data: { uiState: 'assumed', bidirectional: true },
      },
    ]);
  });
});
