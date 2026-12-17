import { expect, test, type Page } from '@playwright/test';

const serviceId = '00000000-0000-4000-8000-0000000000a1';
const tenantId = '00000000-0000-4000-8000-000000000010';
const sha = 'abcdef1234567890abcdef1234567890abcdef12';
const olderSha = '1234567890abcdef1234567890abcdef12345678';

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
  brokers: [],
  log_groups: [],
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

const body = [
  '## Оплата заказа',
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
].join('\n');

function watchPage(page: Page) {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });
  return pageErrors;
}

async function mockDocs(page: Page, sectionBody = body) {
  await page.route('**/api/v1/tenants**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [{ id: tenantId, name: 'shop', deploy_token_set: false }] }),
    });
  });
  await page.route('**/api/v1/events**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'retry: 60000\n\n',
    });
  });
  await page.route('**/api/v1/graph**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        nodes: [
          {
            id: serviceId,
            kind: 'service',
            label: 'checkout',
            service_id: serviceId,
            foreign: false,
            stale: false,
            ambiguous: false,
            candidates: [],
          },
        ],
        edges: [],
      }),
    });
  });
  await page.route(`**/api/v1/services/${serviceId}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/passport')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(passport),
      });
      return;
    }
    if (path.endsWith('/sections')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [{ slug: 'overview', title: 'Обзор сервиса', position: 0 }],
        }),
      });
      return;
    }
    if (path.endsWith('/versions')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: '00000000-0000-4000-8000-0000000000c1',
              slug: 'overview',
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
      });
      return;
    }
    if (path.endsWith('/sections/overview')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          slug: 'overview',
          title: 'Обзор сервиса',
          position: 0,
          body_md: sectionBody,
          body_hash: 'abc',
          commit_sha: sha,
          source_refs: [{ path: 'README.md', start_line: 1, end_line: 12 }],
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    });
  });
}

test('AC-FRONTEND-010, AC-FRONTEND-011 и AC-FRONTEND-021: панель документации только для чтения', async ({
  page,
}) => {
  const pageErrors = watchPage(page);
  await mockDocs(page);
  await page.goto('/');
  await page.getByText('checkout', { exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Обзор' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Документация' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'API' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Интеграции' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Данные' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Ссылки' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'История' })).toBeVisible();
  const anchor = page.getByRole('link', { name: 'Оплата заказа' }).first();
  await expect(anchor).toBeVisible();
  await expect(anchor).toHaveAttribute('href', '#оплата-заказа');
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByText('Проверьте остаток на складе')).toBeVisible();
  await expect(page.getByText('Примечание')).toBeVisible();
  await expect(page.getByText('fmt.Println("ok")')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Разделы документации' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Оглавление' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'README.md:1-12' })).toHaveAttribute(
    'href',
    `https://github.com/example/checkout/blob/${sha}/README.md#L1-L12`,
  );
  await page.getByRole('tab', { name: 'История' }).click();
  await expect(page.getByRole('heading', { level: 3, name: `Коммит ${sha}` })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: `Коммит ${olderSha}` })).toBeVisible();
  await page.getByRole('tab', { name: 'Ссылки' }).click();
  await expect(page.getByRole('link', { name: 'Swagger' })).toBeVisible();
  await expect(page.getByText('вручную')).toBeVisible();
  await expect(page.locator('textarea')).toHaveCount(0);
  await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('AC-FRONTEND-029: протухший Last-Event-ID обновляет граф и открывает поток без id', async ({
  page,
}) => {
  const pageErrors = watchPage(page);
  await page.addInitScript(() => {
    sessionStorage.setItem('daas.lastEventId', '15');
  });
  let graphCalls = 0;
  const eventIds: string[] = [];
  await page.route('**/api/v1/tenants**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    });
  });
  await page.route('**/api/v1/graph**', async (route) => {
    graphCalls += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ nodes: [], edges: [] }),
    });
  });
  await page.route('**/api/v1/events**', async (route) => {
    const id = route.request().headers()['last-event-id'] ?? '';
    eventIds.push(id);
    if (id === '15') {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          error: {
            code: 'EVENT_ID_EXPIRED',
            message: 'Событие уже удалено, нужен полный refetch',
            details: {},
          },
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'retry: 60000\n\n',
    });
  });

  await page.goto('/');
  await expect.poll(() => graphCalls).toBeGreaterThanOrEqual(2);
  await expect.poll(() => eventIds.includes('')).toBe(true);
  expect(eventIds[0]).toBe('15');
  expect(eventIds.filter((id) => id === '15')).toEqual(['15']);
  await expect(page.getByRole('status')).toHaveText('Граф пуст');
  expect(pageErrors).toEqual([]);
});

test('AC-FRONTEND-012: битая диаграмма не роняет панель документации', async ({ page }) => {
  const pageErrors = watchPage(page);
  const section = [
    '```mermaid',
    'graph TD',
    '  Касса-->Оплата',
    '```',
    '',
    'Текст рядом с диаграммой.',
    '',
    '```mermaid',
    'graph LR',
    '  Склад-->Витрина',
    '```',
    '',
    '```mermaid',
    'graph TD',
    '  A -->',
    '```',
    '',
    'Абзац после битой диаграммы.',
  ].join('\n');
  await mockDocs(page, section);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByText('checkout', { exact: true }).click();

  const diagrams = page.getByRole('figure', { name: 'Диаграмма' });
  await expect(diagrams).toHaveCount(2);
  await expect(diagrams.nth(0).locator('svg')).toBeVisible();
  await expect(diagrams.nth(0)).toContainText('Касса');
  await expect(diagrams.nth(0)).toContainText('Оплата');
  await expect(diagrams.nth(1)).toContainText('Склад');
  await expect(diagrams.nth(1)).toContainText('Витрина');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Синтаксис диаграммы не разобран, строка 2');
  await expect(alert).toContainText('A -->');
  await expect(page.getByText('Текст рядом с диаграммой.')).toBeVisible();
  await expect(page.getByText('Абзац после битой диаграммы.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('desktop.png'), fullPage: true });

  await page.getByRole('tab', { name: 'Обзор' }).click();
  await expect(page.getByText('Оформление заказа')).toBeVisible();
  await page.getByRole('tab', { name: 'Документация' }).click();
  await expect(page.getByText('Абзац после битой диаграммы.')).toBeVisible();
  await expect(page.getByRole('figure', { name: 'Диаграмма' })).toHaveCount(2);

  await page.setViewportSize({ width: 390, height: 844 });
  const panelBox = await page.locator('.service-panel').boundingBox();
  const svgBox = await diagrams.nth(0).locator('svg').boundingBox();
  expect(panelBox).not.toBeNull();
  expect(svgBox).not.toBeNull();
  if (panelBox && svgBox) {
    expect(svgBox.width).toBeGreaterThan(0);
    expect(svgBox.x + svgBox.width).toBeLessThanOrEqual(panelBox.x + panelBox.width + 1);
  }
  await page.screenshot({ path: test.info().outputPath('mobile.png'), fullPage: true });
  expect(pageErrors).toEqual([]);
});
