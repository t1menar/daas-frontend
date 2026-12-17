import { describe, expect, it } from 'vitest';
import {
  ApiError,
  apiBaseUrl,
  apiPaths,
  buildApiUrl,
  getJson,
  getOrg,
  getTenant,
} from './client.ts';
import type { Organization, Tenant } from './types.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const org: Organization = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'default',
  name: 'Default',
};

const tenant: Tenant = {
  id: '00000000-0000-4000-8000-000000000010',
  name: 'shop',
  deploy_token_set: false,
};

describe('пути клиента', () => {
  it('совпадают с путями OpenAPI', () => {
    expect(apiPaths.org).toBe('/api/v1/org');
    expect(apiPaths.tenants).toBe('/api/v1/tenants');
    expect(apiPaths.tenant).toBe('/api/v1/tenants/{tenantId}');
    expect(apiPaths.tenantServices).toBe('/api/v1/tenants/{tenantId}/services');
    expect(apiPaths.graph).toBe('/api/v1/graph');
    expect(apiPaths.search).toBe('/api/v1/search');
    expect(apiPaths.passport).toBe('/api/v1/services/{serviceId}/passport');
    expect(apiPaths.sections).toBe('/api/v1/services/{serviceId}/sections');
    expect(apiPaths.section).toBe('/api/v1/services/{serviceId}/sections/{slug}');
    expect(apiPaths.sectionVersions).toBe('/api/v1/services/{serviceId}/sections/{slug}/versions');
    expect(apiPaths.apiOperations).toBe('/api/v1/services/{serviceId}/api-operations');
    expect(apiPaths.serviceIntegrations).toBe('/api/v1/services/{serviceId}/integrations');
    expect(apiPaths.events).toBe('/api/v1/events');
  });
});

describe('apiBaseUrl', () => {
  it('по умолчанию равен /api/v1', () => {
    expect(apiBaseUrl()).toBe('/api/v1');
    expect(apiBaseUrl('')).toBe('/api/v1');
    expect(apiBaseUrl('   ')).toBe('/api/v1');
  });

  it('убирает хвостовые слэши', () => {
    expect(apiBaseUrl('https://daas.example/api/v1/')).toBe('https://daas.example/api/v1');
  });
});

describe('buildApiUrl', () => {
  it('склеивает базу и суффикс пути', () => {
    expect(buildApiUrl('/api/v1/tenants', '')).toBe('/api/v1/tenants');
    expect(buildApiUrl('/api/v1/graph', 'https://daas.example/api/v1/')).toBe(
      'https://daas.example/api/v1/graph',
    );
  });

  it('подставляет параметр пути', () => {
    expect(buildApiUrl('/api/v1/tenants/{tenantId}', '/api/v1', { tenantId: 'shop id' })).toBe(
      '/api/v1/tenants/shop%20id',
    );
  });

  it('отклоняет путь вне /api/v1', () => {
    expect(() => buildApiUrl('/healthz', '')).toThrow(/\/api\/v1/);
  });

  it('отклоняет пустой параметр', () => {
    expect(() => buildApiUrl('/api/v1/tenants/{tenantId}', '', { tenantId: '' })).toThrow(
      /tenantId/,
    );
  });
});

describe('getJson', () => {
  it('читает организацию через fetch по умолчанию', async () => {
    const original = globalThis.fetch;
    const seen: string[] = [];
    globalThis.fetch = ((url: string) => {
      seen.push(String(url));
      return Promise.resolve(jsonResponse(200, org));
    }) as typeof fetch;
    try {
      const body = await getOrg();
      expect(body).toEqual(org);
      expect(seen).toEqual(['/api/v1/org']);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('читает тенанта по шаблону пути', async () => {
    const seen: string[] = [];
    const body = await getTenant(
      '00000000-0000-4000-8000-000000000010',
      (url) => {
        seen.push(url);
        return Promise.resolve(jsonResponse(200, tenant));
      },
      'https://daas.example/api/v1/',
    );
    expect(seen).toEqual([
      'https://daas.example/api/v1/tenants/00000000-0000-4000-8000-000000000010',
    ]);
    expect(body).toEqual(tenant);
  });

  it('бросает ApiError с кодом из тела Error', async () => {
    const request = () =>
      Promise.resolve(
        jsonResponse(404, {
          error: { code: 'TENANT_NOT_FOUND', message: 'Тенант не найден', details: {} },
        }),
      );
    await expect(
      getJson('/api/v1/tenants/{tenantId}', request, '', { tenantId: 'missing' }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'TENANT_NOT_FOUND',
      message: 'Тенант не найден',
    });
  });

  it('подставляет INTERNAL, если тело ошибки не JSON', async () => {
    const request = () => Promise.resolve(new Response('нет', { status: 500 }));
    await expect(getJson('/api/v1/org', request, '')).rejects.toBeInstanceOf(ApiError);
    await expect(getJson('/api/v1/org', request, '')).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });

  it('подставляет INTERNAL, если JSON ошибки не по схеме', async () => {
    const request = () => Promise.resolve(jsonResponse(502, { oops: true }));
    await expect(getJson('/api/v1/search', request, '')).rejects.toMatchObject({
      status: 502,
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });
});
