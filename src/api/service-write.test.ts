import { describe, expect, it } from 'vitest';
import { ApiError, createService } from './client.ts';
import { isServiceAccepted } from './types.ts';
import type { ServiceAccepted, ServiceCreate } from './types.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const tenantId = '00000000-0000-4000-8000-000000000010';

const body: ServiceCreate = {
  name: 'checkout',
  repo_url: 'https://github.com/example/checkout',
  repo_path: '',
  target_branch: '',
  team: 'shop',
  description: 'Оформление заказа',
  aliases: ['checkout-svc'],
  links: [{ title: 'Grafana', url: 'https://grafana.example/d/1', kind: 'grafana' }],
  log_groups: [{ system: 'loki', selector: '{app="checkout"}', description: 'Ошибки' }],
  key_env: [{ name: 'CHECKOUT_URL', description: 'Адрес сервиса' }],
};

const accepted: ServiceAccepted = {
  service_id: '00000000-0000-4000-8000-0000000000a1',
  job_id: '00000000-0000-4000-8000-0000000000b1',
  target_branch: '',
  target_branch_source: 'default',
  status: 'queued',
};

describe('createService', () => {
  it('отправляет POST с веткой, ссылками и группами логов, пустая ветка остаётся строкой', async () => {
    const seen: Array<{ url: string; init?: RequestInit }> = [];
    const result = await createService(
      tenantId,
      body,
      (url, init) => {
        seen.push({ url, init });
        return Promise.resolve(jsonResponse(202, accepted));
      },
      'https://daas.example/api/v1/',
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe(`https://daas.example/api/v1/tenants/${tenantId}/services`);
    expect(seen[0]?.init?.method).toBe('POST');
    expect(new Headers(seen[0]?.init?.headers).get('Content-Type')).toBe('application/json');
    expect(new Headers(seen[0]?.init?.headers).get('Accept')).toBe('application/json');
    const sent = JSON.parse(String(seen[0]?.init?.body)) as ServiceCreate;
    expect(sent.target_branch).toBe('');
    expect(sent.links).toEqual(body.links);
    expect(sent.log_groups).toEqual(body.log_groups);
    expect(sent.key_env).toEqual(body.key_env);
    expect(Object.hasOwn(sent.key_env[0] ?? {}, 'value')).toBe(false);
    expect(result).toEqual(accepted);
  });

  it('сохраняет CONFLICT и details.field', async () => {
    const request = () =>
      Promise.resolve(
        jsonResponse(409, {
          error: {
            code: 'CONFLICT',
            message: 'Алиас уже занят',
            details: { field: 'aliases' },
          },
        }),
      );
    await expect(createService(tenantId, body, request, '')).rejects.toBeInstanceOf(ApiError);
    await expect(createService(tenantId, body, request, '')).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Алиас уже занят',
      details: { field: 'aliases' },
    });
  });

  it('сохраняет VALIDATION_ERROR', async () => {
    const request = () =>
      Promise.resolve(
        jsonResponse(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'URL репозитория не разобран',
            details: { field: 'repo_url' },
          },
        }),
      );
    await expect(createService(tenantId, body, request, '')).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'URL репозитория не разобран',
      details: { field: 'repo_url' },
    });
  });

  it('отклоняет ответ 202 не по схеме ServiceAccepted', async () => {
    const request = () => Promise.resolve(jsonResponse(202, { service_id: accepted.service_id }));
    await expect(createService(tenantId, body, request, '')).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });

  it('подставляет INTERNAL, если ответ 202 не JSON', async () => {
    const request = () => Promise.resolve(new Response('нет', { status: 202 }));
    await expect(createService(tenantId, body, request, '')).rejects.toMatchObject({
      status: 202,
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });

  it('подставляет INTERNAL, если тело ошибки не JSON', async () => {
    const request = () => Promise.resolve(new Response('нет', { status: 404 }));
    await expect(createService(tenantId, body, request, '')).rejects.toMatchObject({
      status: 404,
      code: 'INTERNAL',
      message: 'Внутренняя ошибка',
    });
  });
});

describe('isServiceAccepted', () => {
  it('принимает ответ только с обязательными полями', () => {
    expect(
      isServiceAccepted({
        service_id: accepted.service_id,
        job_id: accepted.job_id,
        status: 'queued',
      }),
    ).toBe(true);
  });

  it('отклоняет чужой статус, лишний ключ и нестроковую ветку', () => {
    expect(isServiceAccepted({ ...accepted, status: 'done' })).toBe(false);
    expect(isServiceAccepted({ ...accepted, extra: true })).toBe(false);
    expect(isServiceAccepted({ ...accepted, target_branch: null })).toBe(false);
    expect(isServiceAccepted({ ...accepted, target_branch_source: 'main' })).toBe(false);
    expect(isServiceAccepted(null)).toBe(false);
    expect(isServiceAccepted({ job_id: accepted.job_id, status: 'queued' })).toBe(false);
  });
});
