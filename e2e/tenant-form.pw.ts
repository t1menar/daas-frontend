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

const billingId = '00000000-0000-4000-8000-000000000012';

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

test('селектор и форма тенанта', async ({ page }) => {
  const errors = watchPage(page);
  let items = [shop, payments];
  let createdBody: unknown = null;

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
      body: JSON.stringify({ nodes: [], edges: [] }),
    });
  });

  await page.route('**/api/v1/tenants**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (method === 'GET' && url.pathname === '/api/v1/tenants') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items }),
      });
      return;
    }
    if (method === 'POST' && url.pathname === '/api/v1/tenants') {
      const body = route.request().postDataJSON() as { name?: string; deploy_token?: string };
      if (typeof body.name !== 'string') {
        throw new Error('В POST нет имени');
      }
      if (body.name === 'shop') {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            error: { code: 'CONFLICT', message: 'Имя уже занято', details: {} },
          }),
        });
        return;
      }
      createdBody = body;
      const created = {
        id: billingId,
        name: body.name,
        deploy_token_set: typeof body.deploy_token === 'string' && body.deploy_token !== '',
      };
      items = [...items, created];
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      });
      return;
    }
    await route.fallback();
  });

  const graphWithTenant = page.waitForRequest((request) =>
    request.url().includes(`tenant_id=${shop.id}`),
  );
  await page.goto('/');
  await graphWithTenant;

  const select = page.getByLabel('Тенант');
  await expect(select.locator('option')).toHaveText(['shop', 'payments']);
  await expect(select).toHaveValue(shop.id);
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('daas.tenantId')))
    .toBe(shop.id);

  await select.selectOption(payments.id);
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('daas.tenantId')))
    .toBe(payments.id);

  await page.reload();
  await expect(page.getByLabel('Тенант')).toHaveValue(payments.id);
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('daas.tenantId')))
    .toBe(payments.id);

  await page.goto('/tenants/new');
  await page.getByRole('button', { name: 'Создать тенант' }).click();
  await expect(page.locator('#tenant-name-error')).toHaveText('Укажите имя');

  const token = 'test-token';
  await page.getByLabel('Имя').fill('billing');
  await page.getByLabel('Deploy-токен').fill(token);
  await page.getByRole('button', { name: 'Создать тенант' }).click();
  await expect(page.getByText('Тенант создан')).toBeVisible();
  await expect(page.getByLabel('Deploy-токен')).toHaveValue('');
  expect(await page.content()).not.toContain(token);
  expect(await page.locator('body').innerText()).not.toContain(token);
  expect(createdBody).toEqual({ name: 'billing', deploy_token: token });
  await expect(page.getByLabel('Тенант').locator('option')).toHaveText([
    'shop',
    'payments',
    'billing',
  ]);
  await expect(page.getByLabel('Тенант')).toHaveValue(billingId);
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('daas.tenantId')))
    .toBe(billingId);

  await page.getByLabel('Имя').fill('shop');
  await page.getByRole('button', { name: 'Создать тенант' }).click();
  const alert = page.locator('#tenant-name-error');
  await expect(alert).toHaveText('Имя уже занято');
  const nameBox = await page.getByLabel('Имя').boundingBox();
  const alertBox = await alert.boundingBox();
  const tokenBox = await page.getByLabel('Deploy-токен').boundingBox();
  if (nameBox === null || alertBox === null || tokenBox === null) {
    throw new Error('Нет координат поля имени, ошибки или токена');
  }
  expect(alertBox.y).toBeGreaterThan(nameBox.y);
  expect(tokenBox.y).toBeGreaterThan(alertBox.y);

  expect(errors.pageErrors).toEqual([]);
  const appErrors = errors.consoleErrors.filter(
    (text) => !text.startsWith('Failed to load resource'),
  );
  expect(appErrors).toEqual([]);
});
