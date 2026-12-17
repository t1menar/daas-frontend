import { expect, test, type Page } from '@playwright/test';

const shop = {
  id: '00000000-0000-4000-8000-000000000010',
  name: 'shop',
  deploy_token_set: false,
};

const payments = {
  id: '00000000-0000-4000-8000-000000000011',
  name: 'payments',
  deploy_token_set: false,
};

const serviceId = '00000000-0000-4000-8000-0000000000a1';
const jobId = '00000000-0000-4000-8000-0000000000b1';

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

test('форма сервиса шлёт ветку, ссылки и группы логов и открывает граф после 202', async ({
  page,
}) => {
  const errors = watchPage(page);
  const posts: Array<{ url: string; body: unknown }> = [];

  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (method === 'GET' && url.pathname === '/api/v1/tenants') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [shop, payments] }),
      });
      return;
    }
    if (method === 'GET' && url.pathname === '/api/v1/events') {
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: 'retry: 60000\n\n',
      });
      return;
    }
    if (method === 'GET' && url.pathname === '/api/v1/graph') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ nodes: [], edges: [] }),
      });
      return;
    }
    if (method === 'POST' && url.pathname === `/api/v1/tenants/${payments.id}/services`) {
      const body = route.request().postDataJSON() as { name?: string; aliases?: string[] };
      posts.push({ url: url.pathname, body: route.request().postDataJSON() });
      if (body.name === 'checkout' && posts.length > 1) {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'CONFLICT',
              message: 'Алиас уже занят',
              details: { field: 'aliases' },
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({
          service_id: serviceId,
          job_id: jobId,
          target_branch: '',
          target_branch_source: 'default',
          status: 'queued',
        }),
      });
      return;
    }
    await route.fallback();
  });

  await page.goto('/');
  const select = page.getByLabel('Тенант');
  await expect(select.locator('option')).toHaveText(['shop', 'payments']);
  await select.selectOption(payments.id);
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('daas.tenantId')))
    .toBe(payments.id);

  await page.goto('/services/new');
  await expect(page.getByRole('heading', { level: 1, name: 'Добавление сервиса' })).toBeVisible();
  await expect(page.getByText('Активный тенант: payments')).toBeVisible();
  await expect(page.locator('input[name="value"]')).toHaveCount(0);
  await expect(page.getByLabel('Значение')).toHaveCount(0);

  await page.getByRole('button', { name: 'Добавить сервис' }).click();
  await expect(page.getByText('Укажите имя сервиса')).toBeVisible();
  await expect(page.getByText('Укажите URL репозитория')).toBeVisible();
  expect(posts).toEqual([]);

  await page.getByLabel('Имя', { exact: true }).fill('checkout');
  await page
    .getByLabel('URL репозитория', { exact: true })
    .fill('https://github.com/example/checkout');
  await page.getByLabel('Путь в монорепозитории').fill('services/checkout');
  await page.getByLabel('Целевая ветка').fill('develop');
  await page.getByLabel('Целевая ветка').fill('');
  await page.getByLabel('Команда').fill('shop');
  await page.getByLabel('Описание', { exact: true }).fill('Оформление заказа');
  await page.getByLabel('Алиасы').fill('checkout-svc');

  const links = page.getByRole('group', { name: 'Ссылки' });
  await links.getByLabel('Заголовок').fill('Grafana');
  await links.getByLabel('URL', { exact: true }).fill('https://grafana.example/d/1');
  await links.getByLabel('Вид').selectOption('grafana');
  await page.getByRole('button', { name: 'Добавить ссылку' }).click();
  await links.getByLabel('Заголовок').nth(1).fill('README');
  await links.getByLabel('URL', { exact: true }).nth(1).fill('https://example.com/readme');
  await links.getByLabel('Вид').nth(1).selectOption('readme');

  const logs = page.getByRole('group', { name: 'Группы логов' });
  await logs.getByLabel('Система').selectOption('loki');
  await logs.getByLabel('Селектор').fill('app=checkout');
  await logs.getByLabel('Описание группы').fill('Ошибки');

  const env = page.getByRole('group', { name: 'Переменные окружения' });
  await env.getByLabel('Имя переменной').fill('CHECKOUT_URL');
  await env.getByLabel('Описание переменной').fill('Адрес сервиса');

  await page.getByRole('button', { name: 'Добавить сервис' }).click();
  await expect(page).toHaveURL(`/?service=${serviceId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Граф' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Граф пуст');
  expect(posts[0]).toEqual({
    url: `/api/v1/tenants/${payments.id}/services`,
    body: {
      name: 'checkout',
      repo_url: 'https://github.com/example/checkout',
      repo_path: 'services/checkout',
      target_branch: '',
      team: 'shop',
      description: 'Оформление заказа',
      aliases: ['checkout-svc'],
      links: [
        { title: 'Grafana', url: 'https://grafana.example/d/1', kind: 'grafana' },
        { title: 'README', url: 'https://example.com/readme', kind: 'readme' },
      ],
      log_groups: [{ system: 'loki', selector: 'app=checkout', description: 'Ошибки' }],
      key_env: [{ name: 'CHECKOUT_URL', description: 'Адрес сервиса' }],
    },
  });
  const sentEnv = (posts[0]?.body as { key_env: Array<Record<string, unknown>> }).key_env[0];
  expect(sentEnv).not.toHaveProperty('value');

  await page.goto('/services/new');
  await page.getByLabel('Имя', { exact: true }).fill('checkout');
  await page
    .getByLabel('URL репозитория', { exact: true })
    .fill('https://github.com/example/checkout');
  await page.getByLabel('Алиасы').fill('checkout-svc');
  await page.getByRole('button', { name: 'Добавить сервис' }).click();
  const alert = page.locator('#service-aliases-error');
  await expect(alert).toHaveText('Алиас уже занят');
  await expect(page).toHaveURL('/services/new');
  const aliasBox = await page.getByLabel('Алиасы').boundingBox();
  const alertBox = await alert.boundingBox();
  const branchBox = await page.getByLabel('Целевая ветка').boundingBox();
  if (aliasBox === null || alertBox === null || branchBox === null) {
    throw new Error('Нет координат алиасов, ошибки или ветки');
  }
  expect(alertBox.y).toBeGreaterThan(aliasBox.y);
  expect(branchBox.y).toBeLessThan(aliasBox.y);

  expect(errors.pageErrors).toEqual([]);
  const appErrors = errors.consoleErrors.filter(
    (text) => !text.startsWith('Failed to load resource'),
  );
  expect(appErrors).toEqual([]);
});
