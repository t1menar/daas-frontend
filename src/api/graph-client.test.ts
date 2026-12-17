import { describe, expect, it } from 'vitest';
import { ApiError, getGraph, listTenants } from './client.ts';
import type { Graph, Tenant } from './types.ts';

const emptyGraph: Graph = { nodes: [], edges: [] };

const tenant: Tenant = {
  id: '00000000-0000-4000-8000-000000000010',
  name: 'shop',
  deploy_token_set: false,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('getGraph', () => {
  it('читает пустой граф без query', async () => {
    const seen: string[] = [];
    const graph = await getGraph(
      null,
      (url) => {
        seen.push(url);
        return Promise.resolve(jsonResponse(200, emptyGraph));
      },
      '/api/v1',
    );
    expect(seen).toEqual(['/api/v1/graph']);
    expect(graph).toEqual(emptyGraph);
  });

  it('добавляет tenant_id в запрос графа', async () => {
    const seen: string[] = [];
    await getGraph(
      '00000000-0000-4000-8000-000000000010',
      (url) => {
        seen.push(url);
        return Promise.resolve(jsonResponse(200, emptyGraph));
      },
      'https://daas.example/api/v1/',
    );
    expect(seen).toEqual([
      'https://daas.example/api/v1/graph?tenant_id=00000000-0000-4000-8000-000000000010',
    ]);
  });

  it('сохраняет код ошибки API', async () => {
    const request = () =>
      Promise.resolve(
        jsonResponse(404, {
          error: { code: 'TENANT_NOT_FOUND', message: 'Тенант не найден', details: {} },
        }),
      );
    await expect(
      getGraph('00000000-0000-4000-8000-000000000010', request, ''),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'TENANT_NOT_FOUND',
      message: 'Тенант не найден',
    });
  });

  it('отклоняет тело не по схеме Graph', async () => {
    const request = () => Promise.resolve(jsonResponse(200, { nodes: [] }));
    await expect(getGraph(null, request, '')).rejects.toBeInstanceOf(ApiError);
    await expect(getGraph(null, request, '')).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });

  it('отклоняет ответ не JSON', async () => {
    const request = () => Promise.resolve(new Response('<html></html>', { status: 200 }));
    await expect(getGraph(null, request, '')).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });
});

describe('listTenants', () => {
  it('читает список тенантов', async () => {
    const seen: string[] = [];
    const body = await listTenants((url) => {
      seen.push(url);
      return Promise.resolve(jsonResponse(200, { items: [tenant] }));
    }, 'https://daas.example/api/v1');
    expect(seen).toEqual(['https://daas.example/api/v1/tenants']);
    expect(body.items).toEqual([tenant]);
  });

  it('отклоняет список без items', async () => {
    const request = () => Promise.resolve(jsonResponse(200, {}));
    await expect(listTenants(request, '')).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });
});
