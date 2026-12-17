import { describe, expect, it } from 'vitest';
import { ApiError, createTenant } from './client.ts';
import type { Tenant, TenantCreate } from './types.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const created: Tenant = {
  id: '00000000-0000-4000-8000-000000000010',
  name: 'shop',
  deploy_token_set: true,
};

describe('createTenant', () => {
  it('отправляет POST /api/v1/tenants с именем и deploy-токеном', async () => {
    const seen: Array<{ url: string; init?: RequestInit }> = [];
    const body: TenantCreate = { name: 'shop', deploy_token: 'test-token' };
    const tenant = await createTenant(
      body,
      (url, init) => {
        seen.push({ url, init });
        return Promise.resolve(jsonResponse(201, created));
      },
      'https://daas.example/api/v1/',
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe('https://daas.example/api/v1/tenants');
    expect(seen[0]?.init?.method).toBe('POST');
    expect(new Headers(seen[0]?.init?.headers).get('Content-Type')).toBe('application/json');
    expect(new Headers(seen[0]?.init?.headers).get('Accept')).toBe('application/json');
    expect(JSON.parse(String(seen[0]?.init?.body))).toEqual(body);
    expect(tenant).toEqual(created);
  });

  it('отправляет только имя, если токена нет', async () => {
    const seen: Array<{ url: string; init?: RequestInit }> = [];
    await createTenant(
      { name: 'shop' },
      (url, init) => {
        seen.push({ url, init });
        return Promise.resolve(jsonResponse(201, { ...created, deploy_token_set: false }));
      },
      '',
    );
    expect(seen[0]?.url).toBe('/api/v1/tenants');
    expect(JSON.parse(String(seen[0]?.init?.body))).toEqual({ name: 'shop' });
  });

  it('бросает ApiError с кодом CONFLICT и текстом error.message', async () => {
    const request = () =>
      Promise.resolve(
        jsonResponse(409, {
          error: { code: 'CONFLICT', message: 'Имя уже занято', details: {} },
        }),
      );
    await expect(createTenant({ name: 'shop' }, request, '')).rejects.toBeInstanceOf(ApiError);
    await expect(createTenant({ name: 'shop' }, request, '')).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Имя уже занято',
    });
  });

  it('сохраняет VALIDATION_ERROR', async () => {
    const request = () =>
      Promise.resolve(
        jsonResponse(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Поле name обязательно',
            details: { field: 'name' },
          },
        }),
      );
    await expect(createTenant({ name: 'shop' }, request, '')).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Поле name обязательно',
    });
  });

  it('отклоняет ответ 201 не по схеме Tenant', async () => {
    const request = () => Promise.resolve(jsonResponse(201, { name: 'shop' }));
    await expect(createTenant({ name: 'shop' }, request, '')).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });

  it('подставляет INTERNAL, если ответ 201 не JSON', async () => {
    const request = () => Promise.resolve(new Response('нет', { status: 201 }));
    await expect(createTenant({ name: 'shop' }, request, '')).rejects.toMatchObject({
      status: 201,
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });

  it('подставляет INTERNAL, если тело ошибки не JSON', async () => {
    const request = () => Promise.resolve(new Response('нет', { status: 500 }));
    await expect(createTenant({ name: 'shop' }, request, '')).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });
});
