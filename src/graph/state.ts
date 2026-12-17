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
      setNodes((current) => (current.length === 0 ? current : []));
      setEdges((current) => (current.length === 0 ? current : []));
      setReady(false);
      return;
    }
    let cancelled = false;
    // Пустой JSON не сбрасывает ready заранее: новый объект на каждом рендере
    // иначе снова входит в эффект и зацикливает обновление.
    const empty = graph.nodes.length === 0 && graph.edges.length === 0;
    if (!empty) {
      setReady(false);
    }
    void buildCanvas(graph).then((model) => {
      if (cancelled) {
        return;
      }
      setNodes((current) =>
        current.length === 0 && model.nodes.length === 0 ? current : model.nodes,
      );
      setEdges((current) =>
        current.length === 0 && model.edges.length === 0 ? current : model.edges,
      );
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
