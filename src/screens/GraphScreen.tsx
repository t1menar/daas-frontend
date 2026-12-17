import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Component } from 'react';
import { ReactFlow, type ReactFlowInstance } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ApiError, getGraph, type RequestFn } from '../api/client.ts';
import type { Graph } from '../api/types.ts';
import { NodePanel } from '../components/NodePanel.tsx';
import { DaasNode } from '../graph/DaasNode.tsx';
import { OrthogonalEdge } from '../graph/OrthogonalEdge.tsx';
import type { FlowEdge } from '../graph/edges.ts';
import type { CanvasNode } from '../graph/nodes.ts';
import { useCanvasState } from '../graph/state.ts';
import { readTenantId, tenantChangeEventName } from '../lib/tenant.ts';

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

const nodeTypes = { daas: DaasNode };
const edgeTypes = { orthogonal: OrthogonalEdge };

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

function statusText(message: string, ready: boolean): string {
  if (message !== '') {
    return message;
  }
  return ready ? '' : 'Граф загружается';
}

export function GraphScreen({
  request = fetch,
  storage = window.localStorage,
}: GraphScreenProps = {}) {
  const [tenantId, setTenantId] = useState<string | null>(() => readStoredTenant(storage));
  const [message, setMessage] = useState('Граф загружается');
  const [graph, setGraph] = useState<Graph | null>(null);
  const canvas = useCanvasState(graph);
  const instance = useRef<ReactFlowInstance<CanvasNode, FlowEdge> | null>(null);

  useEffect(() => {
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
    setMessage('Граф загружается');
    setGraph(null);
    getGraph(tenantId, (url, init) => request(url, { ...init, signal: controller.signal }))
      .then((loaded) => {
        if (controller.signal.aborted) {
          return;
        }
        setGraph(loaded);
        setMessage(loaded.nodes.length === 0 && loaded.edges.length === 0 ? 'Граф пуст' : '');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setGraph({ nodes: [], edges: [] });
        setMessage(error instanceof ApiError ? error.message : 'Граф недоступен');
      });
    return () => {
      controller.abort();
    };
  }, [request, tenantId]);

  useEffect(() => {
    if (!canvas.ready || canvas.nodes.length === 0) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      void instance.current?.fitView({ padding: 0.12 }).catch(() => undefined);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [canvas.elkRuns, canvas.nodes.length, canvas.ready]);

  const status = statusText(message, canvas.ready);

  return (
    <main>
      <h1>Граф</h1>
      {status === '' ? null : <p role="status">{status}</p>}
      <div className="graph-canvas" data-testid="graph-canvas" data-layout-runs={canvas.elkRuns}>
        <GraphBoundary>
          <ReactFlow
            nodes={canvas.nodes}
            edges={canvas.edges}
            onNodesChange={canvas.onNodesChange}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            nodesConnectable={false}
            edgesReconnectable={false}
            deleteKeyCode={null}
            onInit={(flow) => {
              instance.current = flow;
            }}
            minZoom={0.05}
            maxZoom={2}
          />
        </GraphBoundary>
      </div>
      <NodePanel label={null} />
    </main>
  );
}
