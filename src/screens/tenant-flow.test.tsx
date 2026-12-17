// @vitest-environment jsdom

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../App.tsx';
import type { RequestFn } from '../api/client.ts';
import type { Tenant } from '../api/types.ts';
import { TenantSelector } from '../components/TenantSelector.tsx';
import { tenantStorageKey } from '../lib/tenant.ts';
import { CreateTenant } from './CreateTenant.tsx';

const shop: Tenant = {
  id: '00000000-0000-4000-8000-000000000010',
  name: 'shop',
  deploy_token_set: false,
};

const payments: Tenant = {
  id: '00000000-0000-4000-8000-000000000011',
  name: 'payments',
  deploy_token_set: false,
};

const billing: Tenant = {
  id: '00000000-0000-4000-8000-000000000012',
  name: 'billing',
  deploy_token_set: false,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => {
      data.clear();
    },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function optionNames(select: HTMLElement): string[] {
  return [...(select as HTMLSelectElement).options].map((option) => option.text);
}

function errorBody(status: number, code: string, message: string) {
  return jsonResponse(status, { error: { code, message, details: {} } });
}

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
});

describe('AC-FRONTEND-001', () => {
  it('показывает оба имени в шапке и пишет выбранный id в localStorage', async () => {
    const storage = memoryStorage();
    const seen: string[] = [];
    const request: RequestFn = (url) => {
      seen.push(url);
      return Promise.resolve(jsonResponse(200, { items: [shop, payments] }));
    };

    render(
      <header>
        <TenantSelector request={request} storage={storage} />
      </header>,
    );

    const select = await within(screen.getByRole('banner')).findByLabelText('Тенант');
    expect(optionNames(select)).toEqual(['shop', 'payments']);
    expect((select as HTMLSelectElement).value).toBe(shop.id);
    expect(storage.getItem(tenantStorageKey)).toBe(shop.id);
    expect(seen).toEqual(['/api/v1/tenants']);
  });

  it('восстанавливает выбранный id из localStorage', async () => {
    const storage = memoryStorage();
    storage.setItem(tenantStorageKey, payments.id);
    const request: RequestFn = () =>
      Promise.resolve(jsonResponse(200, { items: [shop, payments] }));

    render(
      <header>
        <TenantSelector request={request} storage={storage} />
      </header>,
    );

    const select = await within(screen.getByRole('banner')).findByLabelText('Тенант');
    expect((select as HTMLSelectElement).value).toBe(payments.id);
    expect(storage.getItem(tenantStorageKey)).toBe(payments.id);
  });

  it('записывает новый id при смене тенанта', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const request: RequestFn = () =>
      Promise.resolve(jsonResponse(200, { items: [shop, payments] }));

    render(
      <header>
        <TenantSelector request={request} storage={storage} />
      </header>,
    );

    const select = await within(screen.getByRole('banner')).findByLabelText('Тенант');
    await user.selectOptions(select, payments.id);
    expect((select as HTMLSelectElement).value).toBe(payments.id);
    expect(storage.getItem(tenantStorageKey)).toBe(payments.id);
  });

  it('держит селектор тенанта в шапке приложения', async () => {
    window.history.pushState({}, '', '/tenants/new');
    const storage = memoryStorage();
    const request: RequestFn = () =>
      Promise.resolve(jsonResponse(200, { items: [shop, payments] }));

    render(<App request={request} storage={storage} />);

    const select = await within(screen.getByRole('banner')).findByLabelText('Тенант');
    expect(optionNames(select)).toEqual(['shop', 'payments']);
    expect(storage.getItem(tenantStorageKey)).toBe(shop.id);
  });

  it('запрашивает граф с tenant_id выбранного тенанта и повторяет запрос при смене', async () => {
    window.history.pushState({}, '', '/');
    class ResizeObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
    const user = userEvent.setup();
    const storage = memoryStorage();
    const urls: string[] = [];
    const request: RequestFn = (url) => {
      urls.push(url);
      if (url.includes('/graph')) {
        return Promise.resolve(jsonResponse(200, { nodes: [], edges: [] }));
      }
      return Promise.resolve(jsonResponse(200, { items: [shop, payments] }));
    };

    render(<App request={request} storage={storage} />);

    await waitFor(() => {
      expect(urls).toContain(`/api/v1/graph?tenant_id=${shop.id}`);
    });

    const select = await within(screen.getByRole('banner')).findByLabelText('Тенант');
    await user.selectOptions(select, payments.id);

    await waitFor(() => {
      expect(urls).toContain(`/api/v1/graph?tenant_id=${payments.id}`);
    });
    expect(storage.getItem(tenantStorageKey)).toBe(payments.id);
  });
});

describe('AC-FRONTEND-002', () => {
  it('отправляет POST /api/v1/tenants и стирает пароль токена из DOM', async () => {
    const user = userEvent.setup();
    const token = 'test-token';
    const seen: Array<{ url: string; init?: RequestInit }> = [];
    const request: RequestFn = (url, init) => {
      seen.push({ url, init });
      return Promise.resolve(jsonResponse(201, { ...shop, deploy_token_set: true }));
    };

    render(<CreateTenant request={request} />);

    expect((screen.getByLabelText('Deploy-токен') as HTMLInputElement).type).toBe('password');
    await user.type(screen.getByLabelText('Имя'), ' shop ');
    await user.type(screen.getByLabelText('Deploy-токен'), token);
    await user.click(screen.getByRole('button', { name: 'Создать тенант' }));

    expect(await screen.findByText('Тенант создан')).toBeTruthy();
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe('/api/v1/tenants');
    expect(seen[0]?.init?.method).toBe('POST');
    expect(JSON.parse(String(seen[0]?.init?.body))).toEqual({
      name: 'shop',
      deploy_token: token,
    });
    expect((screen.getByLabelText('Deploy-токен') as HTMLInputElement).value).toBe('');
    expect(document.body.innerHTML).not.toContain(token);
    expect(document.body.textContent).not.toContain(token);
  });

  it('отправляет только имя, если токен не вводили', async () => {
    const user = userEvent.setup();
    const seen: Array<{ url: string; init?: RequestInit }> = [];
    const request: RequestFn = (url, init) => {
      seen.push({ url, init });
      return Promise.resolve(jsonResponse(201, shop));
    };

    render(<CreateTenant request={request} />);
    await user.type(screen.getByLabelText('Имя'), 'shop');
    await user.click(screen.getByRole('button', { name: 'Создать тенант' }));

    expect(await screen.findByText('Тенант создан')).toBeTruthy();
    expect(JSON.parse(String(seen[0]?.init?.body))).toEqual({ name: 'shop' });
  });
});

describe('AC-FRONTEND-024', () => {
  it('показывает error.message под полем имени при 409 CONFLICT', async () => {
    const user = userEvent.setup();
    const request: RequestFn = () => Promise.resolve(errorBody(409, 'CONFLICT', 'Имя уже занято'));

    render(<CreateTenant request={request} />);
    await user.type(screen.getByLabelText('Имя'), 'shop');
    await user.type(screen.getByLabelText('Deploy-токен'), 'test-token');
    await user.click(screen.getByRole('button', { name: 'Создать тенант' }));

    const alert = await screen.findByRole('alert');
    const name = screen.getByLabelText('Имя');
    const token = screen.getByLabelText('Deploy-токен');
    expect(alert.textContent).toBe('Имя уже занято');
    expect(name.getAttribute('aria-describedby')).toBe(alert.id);
    expect(name.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(alert.compareDocumentPosition(token) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(screen.queryByText('Тенант создан')).toBeNull();
  });
});

describe('форма тенанта', () => {
  it('не отправляет пустое имя и пишет ошибку под полем', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    const request: RequestFn = (url) => {
      seen.push(url);
      return Promise.resolve(jsonResponse(201, shop));
    };

    render(<CreateTenant request={request} />);
    await user.click(screen.getByRole('button', { name: 'Создать тенант' }));

    const alert = screen.getByRole('alert');
    const name = screen.getByLabelText('Имя');
    expect(alert.textContent).toBe('Укажите имя');
    expect(name.getAttribute('aria-describedby')).toBe(alert.id);
    expect(name.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(seen).toEqual([]);
  });

  it('не отправляет имя длиннее 120 символов', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    const request: RequestFn = (url) => {
      seen.push(url);
      return Promise.resolve(jsonResponse(201, shop));
    };

    render(<CreateTenant request={request} />);
    await user.click(screen.getByLabelText('Имя'));
    await user.paste('я'.repeat(121));
    await user.click(screen.getByRole('button', { name: 'Создать тенант' }));

    expect(screen.getByRole('alert').textContent).toBe('Имя не длиннее 120 символов');
    expect(seen).toEqual([]);
  });

  it('показывает текст VALIDATION_ERROR под полем имени', async () => {
    const user = userEvent.setup();
    const request: RequestFn = () =>
      Promise.resolve(errorBody(400, 'VALIDATION_ERROR', 'Поле name обязательно'));

    render(<CreateTenant request={request} />);
    await user.type(screen.getByLabelText('Имя'), 'shop');
    await user.click(screen.getByRole('button', { name: 'Создать тенант' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Поле name обязательно');
    expect(screen.getByLabelText('Имя').getAttribute('aria-describedby')).toBe(alert.id);
  });

  it('показывает прочую ошибку API отдельно от поля имени', async () => {
    const user = userEvent.setup();
    const request: RequestFn = () =>
      Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));

    render(<CreateTenant request={request} />);
    await user.type(screen.getByLabelText('Имя'), 'shop');
    await user.click(screen.getByRole('button', { name: 'Создать тенант' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Внутренняя ошибка');
    expect(screen.getByLabelText('Имя').getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByText('Тенант создан')).toBeNull();
  });

  it('после создания добавляет тенант в селектор шапки и выбирает его', async () => {
    window.history.pushState({}, '', '/tenants/new');
    const user = userEvent.setup();
    const storage = memoryStorage();
    let items: Tenant[] = [shop];
    let gets = 0;
    const request: RequestFn = (url, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'POST') {
        const created: Tenant = { ...billing, name: 'billing' };
        items = [...items, created];
        return Promise.resolve(jsonResponse(201, created));
      }
      gets += 1;
      expect(url).toBe('/api/v1/tenants');
      return Promise.resolve(jsonResponse(200, { items }));
    };

    render(<App request={request} storage={storage} />);

    const banner = screen.getByRole('banner');
    expect(optionNames(await within(banner).findByLabelText('Тенант'))).toEqual(['shop']);

    await user.type(screen.getByLabelText('Имя'), 'billing');
    await user.click(screen.getByRole('button', { name: 'Создать тенант' }));

    expect(await screen.findByText('Тенант создан')).toBeTruthy();
    const select = await within(banner).findByLabelText('Тенант');
    expect(optionNames(select)).toEqual(['shop', 'billing']);
    expect((select as HTMLSelectElement).value).toBe(billing.id);
    expect(storage.getItem(tenantStorageKey)).toBe(billing.id);
    expect(gets).toBeGreaterThanOrEqual(2);
  });
});

describe('селектор тенанта', () => {
  it('показывает сообщение API, если список не загрузился, и не стирает id', async () => {
    const storage = memoryStorage();
    storage.setItem(tenantStorageKey, shop.id);
    const request: RequestFn = () =>
      Promise.resolve(errorBody(503, 'NOT_READY', 'Список недоступен'));

    render(<TenantSelector request={request} storage={storage} />);

    expect((await screen.findByRole('alert')).textContent).toBe('Список недоступен');
    expect(screen.queryByLabelText('Тенант')).toBeNull();
    expect(storage.getItem(tenantStorageKey)).toBe(shop.id);
  });

  it('пишет, что тенантов нет, и убирает сохранённый id', async () => {
    const storage = memoryStorage();
    storage.setItem(tenantStorageKey, shop.id);
    const request: RequestFn = () => Promise.resolve(jsonResponse(200, { items: [] }));

    render(<TenantSelector request={request} storage={storage} />);

    expect(await screen.findByText('Нет тенантов')).toBeTruthy();
    expect(storage.getItem(tenantStorageKey)).toBeNull();
  });
});
