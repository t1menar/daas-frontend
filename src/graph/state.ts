import { useCallback, useEffect, useState } from 'react';
import { applyNodeChanges, type NodeChange } from '@xyflow/react';
import type { Graph } from '../api/types.ts';
import { buildCanvas } from './canvas.ts';
import type { FlowEdge } from './edges.ts';
import type { CanvasNode } from './nodes.ts';

export function useCanvasState(graph: Graph | null) {
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<FlowEdge[]>([]);
  const [elkRuns, setElkRuns] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (graph === null) {
      setNodes([]);
      setEdges([]);
      setReady(false);
      return;
    }
    let cancelled = false;
    setReady(false);
    void buildCanvas(graph).then((model) => {
      if (cancelled) {
        return;
      }
      setNodes(model.nodes);
      setEdges(model.edges);
      if (model.elkInvoked) {
        setElkRuns((count) => count + 1);
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [graph]);

  const onNodesChange = useCallback((changes: NodeChange<CanvasNode>[]) => {
    setNodes((current) => applyNodeChanges(changes, current));
  }, []);

  return { nodes, edges, elkRuns, ready, onNodesChange };
}
