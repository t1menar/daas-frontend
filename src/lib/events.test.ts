import { describe, expect, it, vi } from 'vitest';
import { lastEventIdKey, openEventStream, type EventSourceLike } from './events.ts';

const tenantId = '00000000-0000-4000-8000-000000000010';
const eventsUrl = `/api/v1/events?tenant_id=${tenantId}`;

function memory(initial?: Record<string, string>) {
  const data = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

function headerValue(init: RequestInit | undefined, name: string): string | null {
  return new Headers(init?.headers).get(name);
}

function expiredResponse(): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: 'EVENT_ID_EXPIRED',
        message: 'Событие уже удалено, нужен полный refetch',
        details: {},
      },
    }),
    { status: 409, headers: { 'Content-Type': 'application/json' } },
  );
}

class FakeSource implements EventSourceLike {
  closed = false;
  private readonly listeners = new Map<string, Array<(event: Event) => void>>();

  addEventListener(type: string, listener: (event: Event) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  emit(type: string, lastEventId: string) {
    const event = { lastEventId } as unknown as Event;
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  close() {
    this.closed = true;
  }
}

function sseResponse(text: string): Response {
  const encoded = new TextEncoder().encode(text);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoded);
      controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

describe('openEventStream', () => {
  it('без сохранённого id открывает EventSource и не шлёт Last-Event-ID', async () => {
    const opened: string[] = [];
    const request = vi.fn();
    const stream = await openEventStream({
      tenantId,
      request,
      session: memory(),
      openEventSource: (url) => {
        opened.push(url);
        return { close() {} };
      },
    });
    expect(stream.expired).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(opened).toEqual([eventsUrl]);
    stream.close();
  });

  it('AC-FRONTEND-029: 409 EVENT_ID_EXPIRED сбрасывает id и открывает поток без него', async () => {
    const session = memory({ [lastEventIdKey]: '15' });
    const opened: string[] = [];
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const stream = await openEventStream({
      tenantId,
      session,
      request: (url, init) => {
        calls.push({ url, init });
        return Promise.resolve(expiredResponse());
      },
      openEventSource: (url) => {
        opened.push(url);
        return { close() {} };
      },
    });
    expect(stream.expired).toBe(true);
    expect(session.getItem(lastEventIdKey)).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(eventsUrl);
    expect(headerValue(calls[0]?.init, 'Last-Event-ID')).toBe('15');
    expect(opened).toEqual([eventsUrl]);
    expect(opened[0]?.includes('15')).toBe(false);
    stream.close();
  });

  it('чужой 409 не считает id протухшим', async () => {
    const session = memory({ [lastEventIdKey]: '15' });
    const opened: string[] = [];
    const stream = await openEventStream({
      tenantId: null,
      session,
      request: () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'CONFLICT', message: 'Конфликт', details: {} },
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      openEventSource: (url) => {
        opened.push(url);
        return { close() {} };
      },
    });
    expect(stream.expired).toBe(false);
    expect(session.getItem(lastEventIdKey)).toBe('15');
    expect(opened).toEqual(['/api/v1/events']);
    stream.close();
  });

  it('живой поток запоминает id кадра и не подменяет его heartbeat', async () => {
    const session = memory({ [lastEventIdKey]: '15' });
    const opened: string[] = [];
    const stream = await openEventStream({
      tenantId,
      session,
      request: () =>
        Promise.resolve(
          sseResponse('event: heartbeat\ndata: {}\n\nid: 20\nevent: graph.changed\ndata: {}\n\n'),
        ),
      openEventSource: (url) => {
        opened.push(url);
        return { close() {} };
      },
    });
    expect(stream.expired).toBe(false);
    expect(opened).toEqual([]);
    await vi.waitFor(() => {
      expect(session.getItem(lastEventIdKey)).toBe('20');
    });
    stream.close();
  });

  it('ошибка сети оставляет сохранённый id и открывает EventSource', async () => {
    const session = memory({ [lastEventIdKey]: '15' });
    const opened: string[] = [];
    const stream = await openEventStream({
      tenantId,
      session,
      request: () => Promise.reject(new Error('сеть недоступна')),
      openEventSource: (url) => {
        opened.push(url);
        return { close() {} };
      },
    });
    expect(stream.expired).toBe(false);
    expect(session.getItem(lastEventIdKey)).toBe('15');
    expect(opened).toEqual([eventsUrl]);
    stream.close();
  });

  it('запоминает id именованного кадра и игнорирует пустой id', async () => {
    const session = memory();
    const source = new FakeSource();
    const stream = await openEventStream({
      tenantId: null,
      session,
      openEventSource: () => source,
    });
    source.emit('graph.changed', '9');
    expect(session.getItem(lastEventIdKey)).toBe('9');
    source.emit('heartbeat', '');
    expect(session.getItem(lastEventIdKey)).toBe('9');
    stream.close();
    expect(source.closed).toBe(true);
  });

  it('без фабрики берёт глобальный EventSource', async () => {
    const previous = globalThis.EventSource;
    const opened: string[] = [];
    class GlobalSource {
      constructor(url: string) {
        opened.push(url);
      }

      addEventListener() {}

      close() {}
    }
    globalThis.EventSource = GlobalSource as unknown as typeof EventSource;
    try {
      const stream = await openEventStream({ tenantId: null, session: memory() });
      expect(opened).toEqual(['/api/v1/events']);
      stream.close();
    } finally {
      if (previous === undefined) {
        Reflect.deleteProperty(globalThis, 'EventSource');
      } else {
        globalThis.EventSource = previous;
      }
    }
  });

  it('без EventSource в окружении открывает пустой поток', async () => {
    const previous = globalThis.EventSource;
    Reflect.deleteProperty(globalThis, 'EventSource');
    try {
      const stream = await openEventStream({ tenantId: null, session: memory() });
      stream.close();
    } finally {
      if (previous !== undefined) {
        globalThis.EventSource = previous;
      }
    }
  });

  it('обрыв до запроса не открывает EventSource', async () => {
    const controller = new AbortController();
    controller.abort();
    const opened: string[] = [];
    await expect(
      openEventStream({
        tenantId,
        session: memory(),
        signal: controller.signal,
        request: () => Promise.reject(new Error('не должны звать сеть')),
        openEventSource: (url) => {
          opened.push(url);
          return { close() {} } satisfies EventSourceLike;
        },
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(opened).toEqual([]);
  });
});
