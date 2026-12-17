// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs';
import type { Graph, GraphNode } from '../api/types.ts';
import { GraphScreen } from './GraphScreen.tsx';

function id(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

const checkout = id(1);
const billing = id(2);
const orders = id(3);
const stub = id(4);
const candidateService = id(5);
const paymentsTenant = id(6);

function base(node: Pick<GraphNode, 'id' | 'kind' | 'label'> & Partial<GraphNode>): GraphNode {
  return {
    foreign: false,
    stale: false,
    ambiguous: false,
    candidates: [],
    ...node,
  };
}

const graph: Graph = {
  nodes: [
    base({ id: checkout, kind: 'service', label: 'checkout' }),
    base({
      id: billing,
      kind: 'service',
      label: 'billing',
      foreign: true,
      stale: true,
      tenant_name: 'payments',
    }),
    base({ id: orders, kind: 'database', label: 'orders', parent_id: checkout }),
    base({
      id: stub,
      kind: 'stub',
      label: 'alias',
      ambiguous: true,
      candidates: [
        {
          service_id: candidateService,
          service_name: 'reporter',
          tenant_id: paymentsTenant,
          tenant_name: 'audit',
        },
      ],
    }),
  ],
  edges: [
    {
      id: 'pair',
      source: billing,
      target: orders,
      ui_state: 'assumed',
      bidirectional: true,
      badge: { http: 7, grpc: 3, broker: 1, db: 0 },
    },
    {
      id: 'stub-edge',
      source: checkout,
      target: stub,
      ui_state: 'confirmed',
      bidirectional: false,
      badge: { http: 1, grpc: 0, broker: 0, db: 0 },
    },
  ],
};

function readBox(nodeId: string): { x: number; y: number; width: number; height: number } {
  const element = document.querySelector(`[data-id="${nodeId}"]`);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`нет узла ${nodeId}`);
  }
  const match = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(element.style.transform);
  if (match === null) {
    throw new Error(`нет координат у ${nodeId}`);
  }
  return {
    x: Number(match[1]),
    y: Number(match[2]),
    width: Number.parseFloat(element.style.width),
    height: Number.parseFloat(element.style.height),
  };
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  cleanup();
});

describe('GraphScreen', () => {
  const original = ELK.prototype.layout;

  afterEach(() => {
    ELK.prototype.layout = original;
  });

  it('AC-FRONTEND-004 и AC-FRONTEND-005: один ELK, база внутри сервиса, подписи узлов', async () => {
    class ResizeObserverStub {
      private readonly callback: ResizeObserverCallback;

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
      }

      observe(target: Element) {
        const style = target instanceof HTMLElement ? target.style : undefined;
        const width = Number.parseFloat(style?.width ?? '') || 8;
        const height = Number.parseFloat(style?.height ?? '') || 8;
        const rect = {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          bottom: height,
          right: width,
          width,
          height,
          toJSON() {
            return {};
          },
        };
        this.callback(
          [{ target, contentRect: rect } as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        );
      }

      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
    let calls = 0;
    ELK.prototype.layout = function (elkGraph: ElkNode) {
      calls += 1;
      return original.call(this, elkGraph);
    };
    const storage = {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    const request = () => Promise.resolve(json(graph));

    const view = render(<GraphScreen request={request} storage={storage} />);

    await waitFor(() => {
      expect(screen.getByTestId('graph-canvas').getAttribute('data-layout-runs')).toBe('1');
      expect(screen.getByText('неоднозначно')).toBeTruthy();
    });
    expect(calls).toBe(1);
    expect(screen.getByText('reporter')).toBeTruthy();
    expect(screen.getByText('audit')).toBeTruthy();
    expect(screen.getByText('документация может быть неактуальна')).toBeTruthy();
    expect(screen.getByText('payments')).toBeTruthy();
    expect(document.querySelector('.foreign-tenant')).not.toBeNull();
    expect(document.querySelector('.node-stale')?.getAttribute('style') ?? '').toContain('0.45');
    const serviceBox = readBox(checkout);
    const databaseBox = readBox(orders);
    expect(databaseBox.x).toBeGreaterThanOrEqual(serviceBox.x - 0.5);
    expect(databaseBox.y).toBeGreaterThanOrEqual(serviceBox.y - 0.5);
    expect(databaseBox.x + databaseBox.width).toBeLessThanOrEqual(
      serviceBox.x + serviceBox.width + 0.5,
    );
    expect(databaseBox.y + databaseBox.height).toBeLessThanOrEqual(
      serviceBox.y + serviceBox.height + 0.5,
    );
    view.rerender(<GraphScreen request={request} storage={storage} />);
    await waitFor(() => {
      expect(screen.getByTestId('graph-canvas').getAttribute('data-layout-runs')).toBe('1');
    });
    expect(calls).toBe(1);
  });
});
