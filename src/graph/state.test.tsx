// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs';
import type { Graph, GraphNode } from '../api/types.ts';
import { useCanvasState } from './state.ts';

function id(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

function graphOf(size: number): Graph {
  const nodes: GraphNode[] = Array.from({ length: size }, (_item, index) => ({
    id: id(index),
    kind: 'service',
    label: `svc-${index}`,
    foreign: false,
    stale: false,
    ambiguous: false,
    candidates: [],
  }));
  const edges = nodes.slice(0, -1).map((node, index) => ({
    id: `e${index}`,
    source: node.id,
    target: id(index + 1),
    ui_state: 'confirmed' as const,
    bidirectional: false,
    badge: { http: 1, grpc: 0, broker: 0, db: 0 },
  }));
  return { nodes, edges };
}

describe('useCanvasState', () => {
  const original = ELK.prototype.layout;
  let calls = 0;

  afterEach(() => {
    cleanup();
    calls = 0;
    ELK.prototype.layout = original;
  });

  function spyLayout() {
    ELK.prototype.layout = function (elkGraph: ElkNode) {
      calls += 1;
      return original.call(this, elkGraph);
    };
  }

  it('AC-FRONTEND-004: drag и повторный рендер не вызывают ELK снова', async () => {
    spyLayout();
    const graph = graphOf(20);
    const { result, rerender } = renderHook(
      ({ value }: { value: Graph | null }) => useCanvasState(value),
      {
        initialProps: { value: graph },
      },
    );

    await waitFor(() => {
      expect(result.current.elkRuns).toBe(1);
    });
    expect(calls).toBe(1);
    expect(result.current.nodes).toHaveLength(20);

    const nodeId = id(3);
    act(() => {
      result.current.onNodesChange([
        { type: 'position', id: nodeId, position: { x: 40, y: 50 }, dragging: true },
      ]);
    });
    expect(result.current.elkRuns).toBe(1);
    expect(calls).toBe(1);
    expect(result.current.nodes.find((node) => node.id === nodeId)?.position).toEqual({
      x: 40,
      y: 50,
    });

    act(() => {
      result.current.onNodesChange([
        { type: 'position', id: nodeId, position: { x: 90, y: 70 }, dragging: false },
      ]);
    });
    expect(result.current.nodes.find((node) => node.id === nodeId)?.position).toEqual({
      x: 90,
      y: 70,
    });
    expect(result.current.elkRuns).toBe(1);
    expect(calls).toBe(1);

    rerender({ value: graph });
    expect(calls).toBe(1);
  });

  it('новый JSON графа вызывает ELK ещё раз', async () => {
    spyLayout();
    const first = graphOf(2);
    const second = graphOf(3);
    const { result, rerender } = renderHook(
      ({ value }: { value: Graph | null }) => useCanvasState(value),
      {
        initialProps: { value: first },
      },
    );
    await waitFor(() => {
      expect(result.current.elkRuns).toBe(1);
    });
    rerender({ value: second });
    await waitFor(() => {
      expect(result.current.elkRuns).toBe(2);
    });
    expect(calls).toBe(2);
    expect(result.current.nodes).toHaveLength(3);
  });

  it('пустой граф не увеличивает счётчик ELK', async () => {
    spyLayout();
    const errors: string[] = [];
    const consoleError = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args.map((item) => String(item)).join(' '));
      consoleError(...args);
    };
    try {
      const { result } = renderHook(() => useCanvasState({ nodes: [], edges: [] }));
      await waitFor(() => {
        expect(result.current.ready).toBe(true);
      });
      expect(result.current.elkRuns).toBe(0);
      expect(calls).toBe(0);
      expect(result.current.nodes).toEqual([]);
      await new Promise((resolve) => {
        setTimeout(resolve, 30);
      });
      expect(result.current.elkRuns).toBe(0);
      expect(errors.some((line) => line.includes('Maximum update depth'))).toBe(false);
    } finally {
      console.error = consoleError;
    }
  });
});
