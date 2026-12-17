import { eventsUrl, type RequestFn } from '../api/client.ts';
import { isApiErrorBody } from '../api/types.ts';

export const lastEventIdKey = 'daas.lastEventId';

const sseEventNames = [
  'job.queued',
  'job.started',
  'job.step.completed',
  'job.waiting_llm',
  'job.succeeded',
  'job.failed',
  'doc.section.updated',
  'graph.changed',
  'index.completed',
  'resolver.stub.replaced',
  'heartbeat',
] as const;

export type EventSourceLike = {
  close: () => void;
  addEventListener?: (type: string, listener: (event: Event) => void) => void;
};

export type EventStream = {
  close: () => void;
  expired: boolean;
};

type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type OpenEventStreamOptions = {
  tenantId: string | null;
  session: SessionStore;
  request?: RequestFn;
  openEventSource?: (url: string) => EventSourceLike;
  configuredBase?: string;
  signal?: AbortSignal;
};

function abortError(): Error {
  const error = new Error('Запрос прерван');
  error.name = 'AbortError';
  return error;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw abortError();
  }
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function defaultEventSource(url: string): EventSourceLike {
  if (typeof EventSource === 'undefined') {
    return { close() {} };
  }
  return new EventSource(url);
}

function storedEventId(session: SessionStore): string | null {
  const value = session.getItem(lastEventIdKey);
  if (value === null || value.trim() === '') {
    return null;
  }
  return value;
}

function rememberEventId(source: EventSourceLike, session: SessionStore): void {
  if (typeof source.addEventListener !== 'function') {
    return;
  }
  const save = (event: Event) => {
    if (!('lastEventId' in event)) {
      return;
    }
    const id = event.lastEventId;
    if (typeof id !== 'string' || id === '') {
      return;
    }
    session.setItem(lastEventIdKey, id);
  };
  for (const name of sseEventNames) {
    source.addEventListener(name, save);
  }
}

function frameEventId(frame: string): string | null {
  for (const rawLine of frame.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.startsWith('id:')) {
      continue;
    }
    const value = line.slice(3).trim();
    return value === '' ? null : value;
  }
  return null;
}

async function readEventIds(
  body: ReadableStream<Uint8Array>,
  session: SessionStore,
  signal: AbortSignal,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';
      for (const frame of frames) {
        if (frame.trim() === '' || frame.startsWith(':')) {
          continue;
        }
        const id = frameEventId(frame);
        if (id !== null) {
          session.setItem(lastEventIdKey, id);
        }
      }
    }
  } catch {
    // Обрыв потока не роняет экран. Следующее открытие пойдёт без протухшего id.
  } finally {
    reader.releaseLock();
  }
}

function openSource(
  url: string,
  session: SessionStore,
  open: (url: string) => EventSourceLike,
): EventStream {
  const source = open(url);
  rememberEventId(source, session);
  return {
    expired: false,
    close: () => {
      source.close();
    },
  };
}

export async function openEventStream(options: OpenEventStreamOptions): Promise<EventStream> {
  throwIfAborted(options.signal);
  const url = eventsUrl(options.tenantId, options.configuredBase);
  const open = options.openEventSource ?? defaultEventSource;
  const request = options.request ?? fetch;
  const savedId = storedEventId(options.session);
  if (savedId === null) {
    return openSource(url, options.session, open);
  }

  let response: Response;
  try {
    response = await request(url, {
      method: 'GET',
      signal: options.signal,
      headers: {
        Accept: 'text/event-stream',
        'Last-Event-ID': savedId,
      },
    });
  } catch (error) {
    if (isAbort(error) || options.signal?.aborted) {
      throw error instanceof Error ? error : abortError();
    }
    return openSource(url, options.session, open);
  }

  throwIfAborted(options.signal);
  if (response.status === 409) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      // Ответ 409 без JSON не считается протухшим id.
    }
    if (isApiErrorBody(body) && body.error.code === 'EVENT_ID_EXPIRED') {
      options.session.removeItem(lastEventIdKey);
      const stream = openSource(url, options.session, open);
      return { ...stream, expired: true };
    }
    return openSource(url, options.session, open);
  }

  if (!response.ok || response.body === null) {
    return openSource(url, options.session, open);
  }

  const readerAbort = new AbortController();
  const onAbort = () => {
    readerAbort.abort();
  };
  options.signal?.addEventListener('abort', onAbort);
  void readEventIds(response.body, options.session, readerAbort.signal).finally(() => {
    options.signal?.removeEventListener('abort', onAbort);
  });
  return {
    expired: false,
    close: () => {
      readerAbort.abort();
    },
  };
}
