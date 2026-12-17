// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Graph, GraphNode } from '../api/types.ts';
import { lastEventIdKey } from '../lib/events.ts';
import { GraphScreen } from './GraphScreen.tsx';

const nodeId = '00000000-0000-4000-8000-0000000000b1';
const serviceId = '00000000-0000-4000-8000-0000000000a1';
const databaseId = '00000000-0000-4000-8000-0000000000d1';

function serviceNode(): GraphNode {
  return {
    id: nodeId,
    kind: 'service',
    label: 'checkout',
    service_id: serviceId,
    foreign: false,
    stale: false,
    ambiguous: false,
    candidates: [],
  };
}

const graph: Graph = {
  nodes: [
    serviceNode(),
    {
      id: databaseId,
      kind: 'database',
      label: 'orders',
      parent_id: nodeId,
      foreign: false,
      stale: false,
      ambiguous: false,
      candidates: [],
    },
  ],
  edges: [],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

class ResizeObserverStub {
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe(target: Element) {
    const rect = {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 8,
      right: 8,
      width: 8,
      height: 8,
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

afterEach(() => {
  cleanup();
});

describe('панель сервиса на графе', () => {
  it('AC-FRONTEND-010: клик по узлу сервиса открывает табы', async () => {
    globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
    const seen: string[] = [];
    const request = (url: string) => {
      const path = url.split('?')[0] ?? url;
      seen.push(path);
      if (path === '/api/v1/graph') {
        return Promise.resolve(json(graph));
      }
      if (path.endsWith('/sections')) {
        return Promise.resolve(
          json({ items: [{ slug: 'overview', title: 'Обзор сервиса', position: 0 }] }),
        );
      }
      if (path.endsWith('/sections/overview')) {
        return Promise.resolve(
          json({
            slug: 'overview',
            title: 'Обзор сервиса',
            position: 0,
            body_md: 'Текст раздела',
            body_hash: 'abc',
            commit_sha: null,
            source_refs: [],
          }),
        );
      }
      if (path.endsWith('/passport')) {
        return Promise.resolve(
          json({
            service_id: serviceId,
            name: 'checkout',
            aliases: [],
            tenant_id: '00000000-0000-4000-8000-000000000010',
            tenant_name: 'shop',
            team: 'shop',
            description: 'Оформление заказа',
            stack: [],
            repo_url: 'https://github.com/example/checkout',
            target_branch: 'main',
            target_branch_source: 'default',
            repo_path: '',
            databases: [],
            brokers: [],
            log_groups: [],
            key_env: [],
            links: [],
            staleness: 'fresh',
          }),
        );
      }
      return Promise.resolve(json({ items: [] }));
    };

    render(
      <GraphScreen
        request={request}
        storage={{ getItem: () => null, setItem: () => undefined, removeItem: () => undefined }}
        session={{ getItem: () => null, setItem: () => undefined, removeItem: () => undefined }}
        eventSource={() => ({ close() {} })}
      />,
    );

    fireEvent.click(await screen.findByText('checkout'));
    expect(await screen.findByRole('tab', { name: 'Документация' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'История' })).toBeTruthy();
    await waitFor(() => {
      expect(seen.some((path) => path === `/api/v1/services/${serviceId}/sections`)).toBe(true);
    });

    fireEvent.click(screen.getByText('orders'));
    expect(screen.getByRole('tab', { name: 'Документация' })).toBeTruthy();
  });

  it('AC-FRONTEND-029: 409 EVENT_ID_EXPIRED заново запрашивает граф и открывает поток без id', async () => {
    globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
    const sessionData = new Map<string, string>([[lastEventIdKey, '15']]);
    const session = {
      getItem: (key: string) => sessionData.get(key) ?? null,
      setItem: (key: string, value: string) => {
        sessionData.set(key, value);
      },
      removeItem: (key: string) => {
        sessionData.delete(key);
      },
    };
    let graphCalls = 0;
    const eventHeaders: Array<string | null> = [];
    const opened: string[] = [];
    const request = (url: string, init?: RequestInit) => {
      const path = url.split('?')[0] ?? url;
      if (path === '/api/v1/events') {
        eventHeaders.push(new Headers(init?.headers).get('Last-Event-ID'));
        return Promise.resolve(
          json(
            {
              error: {
                code: 'EVENT_ID_EXPIRED',
                message: 'Событие уже удалено, нужен полный refetch',
                details: {},
              },
            },
            409,
          ),
        );
      }
      if (path === '/api/v1/graph') {
        graphCalls += 1;
        return Promise.resolve(json({ nodes: [], edges: [] }));
      }
      return Promise.resolve(json({ items: [] }));
    };

    render(
      <GraphScreen
        request={request}
        storage={{ getItem: () => null, setItem: () => undefined, removeItem: () => undefined }}
        session={session}
        eventSource={(url) => {
          opened.push(url);
          return { close() {} };
        }}
      />,
    );

    await waitFor(() => {
      expect(graphCalls).toBeGreaterThanOrEqual(2);
      expect(opened).toEqual(['/api/v1/events']);
    });
    expect(eventHeaders).toEqual(['15']);
    expect(opened[0]?.includes('15')).toBe(false);
    expect(session.getItem(lastEventIdKey)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
