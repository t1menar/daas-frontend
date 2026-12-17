import { describe, expect, it } from 'vitest';
import {
  ApiError,
  getPassport,
  getSection,
  listApiOperations,
  listSectionVersions,
  listSections,
  listServiceIntegrations,
} from './client.ts';
import { isIntegration, isPassport, isSection } from './types.ts';

const serviceId = '00000000-0000-4000-8000-0000000000a1';
const tenantId = '00000000-0000-4000-8000-000000000010';
const integrationId = '00000000-0000-4000-8000-0000000000d1';
const versionId = '00000000-0000-4000-8000-0000000000e1';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const passport = {
  service_id: serviceId,
  name: 'checkout',
  aliases: ['checkout-svc'],
  tenant_id: tenantId,
  tenant_name: 'shop',
  team: 'shop',
  description: 'Оформление заказа',
  stack: [{ name: 'go', version: '1.23' }],
  repo_url: 'https://github.com/example/checkout',
  target_branch: 'main',
  target_branch_source: 'default',
  repo_path: '',
  databases: [{ engine: 'postgresql', name: 'checkout', description: 'Заказы' }],
  brokers: [{ kind: 'topic', name: 'orders', description: 'Заказы' }],
  log_groups: [],
  key_env: [],
  links: [
    {
      title: 'Репозиторий',
      url: 'https://github.com/example/checkout',
      kind: 'repo',
      source: 'auto',
    },
  ],
  staleness: 'fresh',
  staleness_reason: null,
  last_documented_sha: null,
};

const section = {
  slug: 'overview',
  title: 'Обзор',
  parent_slug: null,
  position: 0,
  body_md: 'Текст',
  body_hash: 'abc',
  commit_sha: 'abc123',
  source_refs: [{ path: 'README.md', start_line: 1, end_line: 12 }],
};

describe('клиент документации', () => {
  it('читает паспорт, разделы, версии, операции и интеграции', async () => {
    const urls: string[] = [];
    const request = (url: string) => {
      urls.push(url);
      const path = url.split('?')[0] ?? url;
      if (path.endsWith('/passport')) {
        return Promise.resolve(json(passport));
      }
      if (path.endsWith('/versions')) {
        return Promise.resolve(
          json({
            items: [
              {
                id: versionId,
                slug: 'overview',
                title: 'Обзор',
                body_md: 'Текст',
                commit_sha: null,
                source: 'init',
                created_at: '2026-12-17T00:00:00Z',
              },
            ],
          }),
        );
      }
      if (path.endsWith('/api-operations')) {
        return Promise.resolve(
          json({
            items: [{ kind: 'openapi', method: 'GET', path_or_name: '/orders', summary: 'Заказы' }],
          }),
        );
      }
      if (path.endsWith('/integrations')) {
        return Promise.resolve(
          json({
            items: [
              {
                id: integrationId,
                kind: 'http',
                broker_protocol: null,
                api_style: null,
                sync_mode: 'sync',
                direction: 'out',
                method: 'GET',
                endpoint: '/orders',
                description_ru: 'Читает заказы',
                confidence: 'high',
                target_alias: '',
                ui_state: 'confirmed',
              },
            ],
          }),
        );
      }
      if (path.endsWith('/sections')) {
        return Promise.resolve(
          json({ items: [{ slug: 'overview', title: 'Обзор', position: 0 }] }),
        );
      }
      if (path.endsWith('/sections/overview')) {
        return Promise.resolve(json(section));
      }
      return Promise.resolve(
        json({
          items: [
            {
              id: integrationId,
              kind: 'http',
              broker_protocol: null,
              api_style: null,
              sync_mode: 'sync',
              direction: 'out',
              method: 'GET',
              endpoint: '/orders',
              description_ru: 'Читает заказы',
              confidence: 'high',
              target_alias: '',
              ui_state: 'confirmed',
            },
          ],
        }),
      );
    };

    await expect(getPassport(serviceId, request)).resolves.toMatchObject({ name: 'checkout' });
    await expect(listSections(serviceId, request)).resolves.toMatchObject({
      items: [{ slug: 'overview' }],
    });
    await expect(getSection(serviceId, 'overview', request)).resolves.toMatchObject({
      body_md: 'Текст',
    });
    await expect(listSectionVersions(serviceId, 'overview', request)).resolves.toMatchObject({
      items: [{ source: 'init' }],
    });
    await expect(listApiOperations(serviceId, request)).resolves.toMatchObject({
      items: [{ method: 'GET' }],
    });
    await expect(listServiceIntegrations(serviceId, request)).resolves.toMatchObject({
      items: [{ description_ru: 'Читает заказы' }],
    });
    expect(urls).toEqual([
      `/api/v1/services/${serviceId}/passport`,
      `/api/v1/services/${serviceId}/sections`,
      `/api/v1/services/${serviceId}/sections/overview`,
      `/api/v1/services/${serviceId}/sections/overview/versions`,
      `/api/v1/services/${serviceId}/api-operations`,
      `/api/v1/services/${serviceId}/integrations`,
    ]);
  });

  it('отклоняет ответ не по схеме', async () => {
    const request = () => Promise.resolve(json({ slug: 'overview' }));
    await expect(getSection(serviceId, 'overview', request)).rejects.toBeInstanceOf(ApiError);
    expect(isPassport({ ...passport, extra: true })).toBe(false);
    expect(isPassport(null)).toBe(false);
    expect(isSection({ ...section, body_md: 1 })).toBe(false);
    expect(isSection({ ...section, source_refs: [{ path: 'a.go' }] })).toBe(false);
    expect(
      isIntegration({
        id: integrationId,
        kind: 'queue',
        broker_protocol: null,
        api_style: null,
        sync_mode: 'sync',
        direction: 'out',
        method: 'GET',
        endpoint: '/orders',
        description_ru: 'Текст',
        confidence: 'high',
        target_alias: '',
        ui_state: 'confirmed',
      }),
    ).toBe(false);
  });
});
