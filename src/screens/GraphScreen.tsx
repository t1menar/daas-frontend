import { Component, useEffect, useState, type ReactNode } from 'react';
import { ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ApiError, getGraph, type RequestFn } from '../api/client.ts';
import type { Graph } from '../api/types.ts';
import { NodePanel } from '../components/NodePanel.tsx';
import { toFlowEdges, type FlowEdge } from '../graph/edges.ts';
import { layoutGraph, type PlacedNode } from '../graph/layout.ts';
import { readTenantId, tenantChangeEventName } from '../lib/tenant.ts';

type FlowNode = {
  id: string;
  position: { x: number; y: number };
  data: { label: string };
};

type FlowState = {
  nodes: FlowNode[];
  edges: FlowEdge[];
};

type BoundaryProps = { children: ReactNode };
type BoundaryState = { failed: boolean };

class GraphBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <p role="alert">Граф не удалось показать</p>;
    }
    return this.props.children;
  }
}

const emptyFlow: FlowState = { nodes: [], edges: [] };

async function placeGraph(graph: Graph): Promise<FlowState> {
  let positions: PlacedNode[];
  try {
    positions = await layoutGraph(
      graph.nodes.map((node) => ({ id: node.id, width: 180, height: 48 })),
      graph.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target })),
    );
  } catch {
    positions = [];
  }
  const byId = new Map(positions.map((item) => [item.id, item]));
  return {
    nodes: graph.nodes.map((node) => {
      const point = byId.get(node.id);
      return {
        id: node.id,
        position: { x: point?.x ?? 0, y: point?.y ?? 0 },
        data: { label: node.label },
      };
    }),
    edges: toFlowEdges(graph.edges),
  };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type GraphScreenProps = {
  request?: RequestFn;
  storage?: StorageLike;
};

function readStoredTenant(storage: StorageLike): string | null {
  try {
    return readTenantId(storage);
  } catch {
    return null;
  }
}

export function GraphScreen({
  request = fetch,
  storage = window.localStorage,
}: GraphScreenProps = {}) {
  const [tenantId, setTenantId] = useState<string | null>(() => readStoredTenant(storage));
  const [message, setMessage] = useState('Граф загружается');
  const [flow, setFlow] = useState<FlowState>(emptyFlow);

  useEffect(() => {
    // Событие storage не приходит в то же окно, селектор шлёт своё.
    const sync = () => {
      setTenantId(readStoredTenant(storage));
    };
    window.addEventListener(tenantChangeEventName, sync);
    return () => {
      window.removeEventListener(tenantChangeEventName, sync);
    };
  }, [storage]);

  useEffect(() => {
    const controller = new AbortController();
    getGraph(tenantId, (url, init) => request(url, { ...init, signal: controller.signal }))
      .then(async (graph) => {
        if (controller.signal.aborted) {
          return;
        }
        const placed = await placeGraph(graph);
        if (controller.signal.aborted) {
          return;
        }
        setFlow(placed);
        setMessage(graph.nodes.length === 0 && graph.edges.length === 0 ? 'Граф пуст' : '');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setFlow(emptyFlow);
        setMessage(error instanceof ApiError ? error.message : 'Граф недоступен');
      });
    return () => {
      controller.abort();
    };
  }, [request, tenantId]);

  return (
    <main>
      <h1>Граф</h1>
      {message === '' ? null : <p role="status">{message}</p>}
      <div className="graph-canvas" data-testid="graph-canvas">
        <GraphBoundary>
          <ReactFlow
            nodes={flow.nodes}
            edges={flow.edges}
            fitView={flow.nodes.length > 0}
            nodesConnectable={false}
          />
        </GraphBoundary>
      </div>
      <NodePanel label={null} />
    </main>
  );
}
