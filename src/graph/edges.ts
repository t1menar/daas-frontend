import type { GraphEdge } from '../api/types.ts';

export type FlowEdge = {
  id: string;
  source: string;
  target: string;
  data: {
    uiState: GraphEdge['ui_state'];
    bidirectional: boolean;
  };
};

export function toFlowEdges(edges: GraphEdge[]): FlowEdge[] {
  return edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    data: { uiState: edge.ui_state, bidirectional: edge.bidirectional },
  }));
}
