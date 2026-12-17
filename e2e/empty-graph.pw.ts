import { expect, test, type Page } from '@playwright/test';

function watchPage(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });
  return { pageErrors, consoleErrors };
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/events**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'retry: 60000\n\n',
    });
  });
  await page.route('**/api/v1/tenants**', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    });
  });
});

test('маршрут / отдаёт 200, пустой граф не бросает исключение', async ({ page }) => {
  const errors = watchPage(page);
  await page.route('**/api/v1/graph**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ nodes: [], edges: [] }),
    });
  });

  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Граф' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Граф пуст');
  await expect(page.getByTestId('graph-canvas')).toBeVisible();
  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});

test('сбой API графа не оставляет необработанное исключение', async ({ page }) => {
  const errors = watchPage(page);
  await page.route('**/api/v1/graph**', async (route) => {
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        error: { code: 'INTERNAL', message: 'Внутренняя ошибка', details: {} },
      }),
    });
  });

  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('status')).toHaveText('Внутренняя ошибка');
  await expect(page.getByTestId('graph-canvas')).toBeVisible();
  expect(errors.pageErrors).toEqual([]);
  // Браузер сам пишет в консоль про ответ 500. Это не исключение приложения.
  const appErrors = errors.consoleErrors.filter(
    (text) => !text.startsWith('Failed to load resource'),
  );
  expect(appErrors).toEqual([]);
});

test('маршрут поиска открывается без исключения', async ({ page }) => {
  const errors = watchPage(page);
  const response = await page.goto('/search');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Поиск' })).toBeVisible();
  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});

test('остальные маршруты каркаса открываются без исключения', async ({ page }) => {
  const errors = watchPage(page);
  const pages: Array<[string, string]> = [
    ['/tenants/new', 'Создание тенанта'],
    ['/services/new', 'Добавление сервиса'],
    ['/admin/jobs', 'Задачи'],
    ['/admin/dlq', 'Очередь ошибок'],
    ['/admin/stubs', 'Заглушки'],
  ];
  for (const [path, heading] of pages) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }

  const job = await page.goto('/admin/jobs/job-1');
  expect(job?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Задача' })).toBeVisible();
  await expect(page.getByText('job-1', { exact: true })).toBeVisible();

  const service = await page.goto('/admin/services/svc-1');
  expect(service?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Правка сервиса' })).toBeVisible();
  await expect(page.getByText('svc-1', { exact: true })).toBeVisible();

  const tenant = await page.goto('/admin/tenants/ten-1');
  expect(tenant?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Правка тенанта' })).toBeVisible();
  await expect(page.getByText('ten-1', { exact: true })).toBeVisible();

  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});
