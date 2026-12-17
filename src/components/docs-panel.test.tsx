// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { RequestFn } from '../api/client.ts';
import { NodePanel } from './NodePanel.tsx';

const serviceId = '00000000-0000-4000-8000-0000000000a1';
const tenantId = '00000000-0000-4000-8000-000000000010';
const sha = 'abcdef1234567890abcdef1234567890abcdef12';
const olderSha = '1234567890abcdef1234567890abcdef12345678';

const body = [
  '## Оплата заказа',
  '',
  'Текст до таблицы.',
  '',
  '| Метод | Путь |',
  '| --- | --- |',
  '| GET | /orders |',
  '',
  '> [!NOTE]',
  '> Проверьте остаток на складе',
  '',
  '```go',
  'fmt.Println("ok")',
  '```',
  '',
  'См. [контракт](#api).',
].join('\n');

const passport = {
  service_id: serviceId,
  name: 'checkout',
  aliases: [],
  tenant_id: tenantId,
  tenant_name: 'shop',
  team: 'shop',
  description: 'Оформление заказа',
  stack: [{ name: 'go', version: '1.23' }],
  repo_url: 'https://github.com/example/checkout',
  target_branch: 'main',
  target_branch_source: 'explicit',
  repo_path: '',
  databases: [{ engine: 'postgresql', name: 'orders', description: 'Заказы' }],
  brokers: [{ kind: 'topic', name: 'orders.created', description: 'Событие заказа' }],
  log_groups: [
    { system: 'loki', selector: '{app="checkout"}', description: 'Логи', source: 'manual' },
  ],
  key_env: [],
  links: [
    {
      title: 'Swagger',
      url: 'https://example.test/swagger',
      kind: 'swagger',
      source: 'manual',
    },
  ],
  staleness: 'fresh',
  staleness_reason: null,
  last_documented_sha: sha,
};

function json(bodyValue: unknown, status = 200): Response {
  return new Response(JSON.stringify(bodyValue), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function requestFor(sectionBody: string): RequestFn {
  return (url) => {
    const path = url.split('?')[0] ?? url;
    if (path.endsWith('/passport')) {
      return Promise.resolve(json(passport));
    }
    if (path.endsWith('/versions')) {
      return Promise.resolve(
        json({
          items: [
            {
              id: '00000000-0000-4000-8000-0000000000c1',
              slug: path.includes('/api/') ? 'api' : 'overview',
              title: 'Старая',
              body_md: 'Старый текст',
              commit_sha: olderSha,
              source: 'init',
              created_at: '2026-12-01T00:00:00Z',
            },
            {
              id: '00000000-0000-4000-8000-0000000000c2',
              slug: 'overview',
              title: 'Новая',
              body_md: 'Новый текст',
              commit_sha: sha,
              source: 'update',
              created_at: '2026-12-03T00:00:00Z',
            },
          ],
        }),
      );
    }
    if (path.endsWith('/api-operations')) {
      return Promise.resolve(
        json({
          items: [
            { kind: 'openapi', method: 'GET', path_or_name: '/orders', summary: 'Список заказов' },
          ],
        }),
      );
    }
    if (path.endsWith('/integrations')) {
      return Promise.resolve(
        json({
          items: [
            {
              id: '00000000-0000-4000-8000-0000000000d1',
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
        json({
          items: [
            { slug: 'overview', title: 'Обзор сервиса', parent_slug: null, position: 0 },
            { slug: 'api', title: 'Контракт', parent_slug: 'overview', position: 1 },
          ],
        }),
      );
    }
    if (path.endsWith('/sections/api')) {
      return Promise.resolve(
        json({
          slug: 'api',
          title: 'Контракт',
          parent_slug: 'overview',
          position: 1,
          body_md: 'Описание контракта',
          body_hash: 'def',
          commit_sha: sha,
          source_refs: [],
        }),
      );
    }
    if (path.endsWith('/sections/overview')) {
      return Promise.resolve(
        json({
          slug: 'overview',
          title: 'Обзор сервиса',
          parent_slug: null,
          position: 0,
          body_md: sectionBody,
          body_hash: 'abc',
          commit_sha: sha,
          source_refs: [{ path: 'README.md', start_line: 1, end_line: 12 }],
        }),
      );
    }
    return Promise.resolve(
      json({ error: { code: 'NOT_FOUND', message: 'Нет', details: {} } }, 404),
    );
  };
}

afterEach(() => {
  cleanup();
});

describe('NodePanel', () => {
  it('AC-FRONTEND-010: у сервиса есть табы панели', async () => {
    render(<NodePanel serviceId={serviceId} label="checkout" request={requestFor(body)} />);
    for (const name of [
      'Обзор',
      'Документация',
      'API',
      'Интеграции',
      'Данные',
      'Ссылки',
      'История',
    ]) {
      expect(await screen.findByRole('tab', { name })).toBeTruthy();
    }
  });

  it('AC-FRONTEND-011: документация показывает якорь, таблицу, callout и код', async () => {
    render(<NodePanel serviceId={serviceId} label="checkout" request={requestFor(body)} />);
    const anchors = await screen.findAllByRole('link', { name: 'Оплата заказа' });
    expect(anchors.length).toBeGreaterThan(0);
    for (const anchor of anchors) {
      expect(anchor.getAttribute('href')).toBe('#оплата-заказа');
    }
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByText('Проверьте остаток на складе')).toBeTruthy();
    expect(screen.getByText('Примечание')).toBeTruthy();
    expect(screen.getByText('fmt.Println("ok")')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Разделы документации' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Оглавление' })).toBeTruthy();
  });

  it('показывает ссылку на исходник и историю версий по sha', async () => {
    const user = userEvent.setup();
    render(<NodePanel serviceId={serviceId} label="checkout" request={requestFor(body)} />);
    const source = await screen.findByRole('link', { name: 'README.md:1-12' });
    expect(source.getAttribute('href')).toBe(
      `https://github.com/example/checkout/blob/${sha}/README.md#L1-L12`,
    );
    await user.click(screen.getByRole('tab', { name: 'История' }));
    const groups = await screen.findAllByRole('heading', { level: 3 });
    expect(groups.map((node) => node.textContent)).toEqual([`Коммит ${sha}`, `Коммит ${olderSha}`]);
  });

  it('AC-FRONTEND-021: в документации нет поля редактирования', async () => {
    const { container } = render(
      <NodePanel serviceId={serviceId} label="checkout" request={requestFor(body)} />,
    );
    expect((await screen.findAllByRole('link', { name: 'Оплата заказа' })).length).toBeGreaterThan(
      0,
    );
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.querySelector('input')).toBeNull();
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('кросс-ссылка открывает другой раздел, остальные табы показывают данные паспорта', async () => {
    const user = userEvent.setup();
    render(<NodePanel serviceId={serviceId} label="checkout" request={requestFor(body)} />);
    await user.click(await screen.findByRole('link', { name: 'контракт' }));
    expect(await screen.findByText('Описание контракта')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Обзор' }));
    expect(await screen.findByText('Оформление заказа')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'API' }));
    expect(await screen.findByText('Список заказов')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Интеграции' }));
    expect(await screen.findByText('Читает заказы')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Данные' }));
    expect(screen.getByRole('list', { name: 'Базы' }).textContent).toContain('postgresql');
    expect(screen.getByRole('list', { name: 'Брокеры' }).textContent).toContain('orders.created');

    await user.click(screen.getByRole('tab', { name: 'Ссылки' }));
    expect(await screen.findByRole('link', { name: 'Swagger' })).toBeTruthy();
    expect(screen.getAllByText('вручную').length).toBeGreaterThan(0);
  });

  it('пустая панель без выбранного сервиса не показывает табы', () => {
    render(<NodePanel serviceId={null} label={null} />);
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('AC-FRONTEND-012: битая диаграмма не роняет панель и оставляет соседний текст', async () => {
    const section = [
      '```mermaid',
      'graph TD',
      '  Касса-->Оплата',
      '```',
      '',
      'Текст рядом с диаграммой.',
      '',
      '```mermaid',
      'graph TD',
      '  A -->',
      '```',
      '',
      'Абзац после битой диаграммы.',
    ].join('\n');
    const user = userEvent.setup();
    render(<NodePanel serviceId={serviceId} label="checkout" request={requestFor(section)} />);
    const diagram = await screen.findByRole('figure', { name: 'Диаграмма' });
    expect(diagram.querySelector('svg')).not.toBeNull();
    expect(diagram.textContent).toContain('Касса');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Синтаксис диаграммы не разобран, строка 2');
    expect(alert.textContent).toContain('A -->');
    expect(screen.getByText('Текст рядом с диаграммой.')).toBeTruthy();
    expect(screen.getByText('Абзац после битой диаграммы.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Документация' })).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Обзор' }));
    expect(await screen.findByText('Оформление заказа')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Документация' }));
    expect(await screen.findByText('Абзац после битой диаграммы.')).toBeTruthy();
    expect(screen.getByRole('figure', { name: 'Диаграмма' })).toBeTruthy();
  });

  it('ошибка API видна в табе документации', async () => {
    const request: RequestFn = (url) => {
      const path = url.split('?')[0] ?? url;
      if (path.endsWith('/sections')) {
        return Promise.resolve(
          json({ error: { code: 'NOT_FOUND', message: 'Сервис не найден', details: {} } }, 404),
        );
      }
      if (path.endsWith('/passport')) {
        return Promise.resolve(json(passport));
      }
      return Promise.resolve(json({ items: [] }));
    };
    render(<NodePanel serviceId={serviceId} label="checkout" request={request} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Сервис не найден');
  });
});
