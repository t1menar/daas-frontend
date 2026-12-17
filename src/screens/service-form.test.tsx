// @vitest-environment jsdom

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { BrowserRouter } from 'react-router';
import { App } from '../App.tsx';
import type { RequestFn } from '../api/client.ts';
import type { ServiceCreate } from '../api/types.ts';
import { tenantStorageKey } from '../lib/tenant.ts';
import { CreateService } from './CreateService.tsx';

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

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorBody(status: number, code: string, message: string, field?: string) {
  return jsonResponse(status, {
    error: { code, message, details: field === undefined ? {} : { field } },
  });
}

function memoryStorage(initial?: string): Storage {
  const data = new Map<string, string>();
  if (initial !== undefined) {
    data.set(tenantStorageKey, initial);
  }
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

function accepted(branch: string) {
  return {
    service_id: serviceId,
    job_id: jobId,
    target_branch: branch,
    target_branch_source: branch === '' ? 'default' : 'explicit',
    status: 'queued',
  };
}

function installResizeObserver() {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
});

function renderService(request: RequestFn, storage: Storage) {
  window.history.pushState({}, '', '/services/new');
  return render(
    <BrowserRouter>
      <CreateService request={request} storage={storage} />
    </BrowserRouter>,
  );
}

describe('AC-FRONTEND-003', () => {
  it('шлёт ветку, ссылку и группу логов, пустая ветка уходит пустой строкой, и открывает граф после 202', async () => {
    installResizeObserver();
    const user = userEvent.setup();
    const storage = memoryStorage(shop.id);
    const seen: Array<{ url: string; init?: RequestInit }> = [];
    const request: RequestFn = (url, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url === '/api/v1/tenants') {
        return Promise.resolve(jsonResponse(200, { items: [shop, payments] }));
      }
      if (method === 'GET' && url.startsWith('/api/v1/graph')) {
        return Promise.resolve(jsonResponse(200, { nodes: [], edges: [] }));
      }
      if (method === 'POST') {
        seen.push({ url, init });
        return Promise.resolve(jsonResponse(202, accepted('')));
      }
      return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
    };

    window.history.pushState({}, '', '/services/new');
    render(<App request={request} storage={storage} />);

    expect(await screen.findByText('Активный тенант: shop')).toBeTruthy();
    await user.type(screen.getByLabelText('Имя'), 'checkout');
    await user.type(
      screen.getByLabelText('URL репозитория'),
      'https://github.com/example/checkout',
    );
    const links = screen.getByRole('group', { name: 'Ссылки' });
    await user.type(within(links).getByLabelText('Заголовок'), 'Grafana');
    await user.type(within(links).getByLabelText('URL'), 'https://grafana.example/d/1');
    await user.selectOptions(within(links).getByLabelText('Вид'), 'grafana');
    const logs = screen.getByRole('group', { name: 'Группы логов' });
    await user.selectOptions(within(logs).getByLabelText('Система'), 'loki');
    await user.type(within(logs).getByLabelText('Селектор'), 'app=checkout');
    await user.type(within(logs).getByLabelText('Описание группы'), 'Ошибки');
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));

    await waitFor(() => {
      expect(seen).toHaveLength(1);
    });
    expect(seen[0]?.url).toBe(`/api/v1/tenants/${shop.id}/services`);
    expect(seen[0]?.init?.method).toBe('POST');
    const sent = JSON.parse(String(seen[0]?.init?.body)) as ServiceCreate;
    expect(sent.target_branch).toBe('');
    expect(sent.links).toEqual([
      { title: 'Grafana', url: 'https://grafana.example/d/1', kind: 'grafana' },
    ]);
    expect(sent.log_groups).toEqual([
      { system: 'loki', selector: 'app=checkout', description: 'Ошибки' },
    ]);
    await waitFor(() => {
      expect(window.location.pathname).toBe('/');
      expect(window.location.search).toBe(`?service=${serviceId}`);
      expect(screen.getByRole('heading', { level: 1, name: 'Граф' })).toBeTruthy();
      expect(screen.getByRole('status').textContent).toBe('Граф пуст');
    });
  });
});

describe('форма сервиса', () => {
  it('передаёт тенант, выбранный в шапке', async () => {
    installResizeObserver();
    const user = userEvent.setup();
    const storage = memoryStorage();
    const seen: string[] = [];
    const request: RequestFn = (url, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url === '/api/v1/tenants') {
        return Promise.resolve(jsonResponse(200, { items: [shop, payments] }));
      }
      if (method === 'GET' && url.startsWith('/api/v1/graph')) {
        return Promise.resolve(jsonResponse(200, { nodes: [], edges: [] }));
      }
      if (method === 'POST') {
        seen.push(url);
        return Promise.resolve(jsonResponse(202, accepted('develop')));
      }
      return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
    };

    window.history.pushState({}, '', '/services/new');
    render(<App request={request} storage={storage} />);

    const select = await screen.findByLabelText('Тенант');
    await user.selectOptions(select, payments.id);
    expect(await screen.findByText('Активный тенант: payments')).toBeTruthy();
    await user.type(screen.getByLabelText('Имя'), 'billing');
    await user.type(screen.getByLabelText('URL репозитория'), 'https://github.com/example/billing');
    await user.type(screen.getByLabelText('Целевая ветка'), 'develop');
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));

    await waitFor(() => {
      expect(seen).toEqual([`/api/v1/tenants/${payments.id}/services`]);
      expect(window.location.pathname).toBe('/');
      expect(window.location.search).toBe(`?service=${serviceId}`);
      expect(screen.getByRole('heading', { level: 1, name: 'Граф' })).toBeTruthy();
    });
  });

  it('шлёт заполненную ветку, алиасы, путь, команду, описание и переменные без значения', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage(shop.id);
    const seen: Array<{ url: string; init?: RequestInit }> = [];
    const request: RequestFn = (url, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url === '/api/v1/tenants') {
        return Promise.resolve(jsonResponse(200, { items: [shop] }));
      }
      if (method === 'POST') {
        seen.push({ url, init });
        return Promise.resolve(
          jsonResponse(500, { error: { code: 'INTERNAL', message: 'стоп', details: {} } }),
        );
      }
      return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
    };

    renderService(request, storage);
    expect(await screen.findByText('Активный тенант: shop')).toBeTruthy();
    expect(screen.queryByLabelText('Значение')).toBeNull();
    expect(document.querySelector('input[name="value"]')).toBeNull();

    await user.type(screen.getByLabelText('Имя'), 'checkout');
    await user.type(
      screen.getByLabelText('URL репозитория'),
      'https://github.com/example/checkout',
    );
    await user.type(screen.getByLabelText('Путь в монорепозитории'), 'services/checkout');
    await user.type(screen.getByLabelText('Целевая ветка'), 'release');
    await user.type(screen.getByLabelText('Команда'), 'shop');
    await user.type(screen.getByLabelText('Описание'), 'Оформление заказа');
    await user.type(screen.getByLabelText('Алиасы'), 'checkout-svc, payments.api');

    const links = screen.getByRole('group', { name: 'Ссылки' });
    await user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
    const titles = within(links).getAllByLabelText('Заголовок');
    const urls = within(links).getAllByLabelText('URL');
    const kinds = within(links).getAllByLabelText('Вид');
    if (
      titles[0] === undefined ||
      titles[1] === undefined ||
      urls[0] === undefined ||
      urls[1] === undefined ||
      kinds[0] === undefined ||
      kinds[1] === undefined
    ) {
      throw new Error('нет двух строк ссылок');
    }
    await user.type(titles[0], 'Grafana');
    await user.type(urls[0], 'https://grafana.example/d/1');
    await user.selectOptions(kinds[0], 'grafana');
    await user.type(titles[1], 'README');
    await user.type(urls[1], 'https://example.com/readme');
    await user.selectOptions(kinds[1], 'readme');

    const logs = screen.getByRole('group', { name: 'Группы логов' });
    await user.selectOptions(within(logs).getByLabelText('Система'), 'elk');
    await user.type(within(logs).getByLabelText('Селектор'), 'app:checkout');

    const env = screen.getByRole('group', { name: 'Переменные окружения' });
    await user.type(within(env).getByLabelText('Имя переменной'), 'CHECKOUT_URL');
    await user.type(within(env).getByLabelText('Описание переменной'), 'Адрес сервиса');
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));

    await waitFor(() => {
      expect(seen).toHaveLength(1);
    });
    const sent = JSON.parse(String(seen[0]?.init?.body)) as ServiceCreate;
    expect(sent).toEqual({
      name: 'checkout',
      repo_url: 'https://github.com/example/checkout',
      repo_path: 'services/checkout',
      target_branch: 'release',
      team: 'shop',
      description: 'Оформление заказа',
      aliases: ['checkout-svc', 'payments.api'],
      links: [
        { title: 'Grafana', url: 'https://grafana.example/d/1', kind: 'grafana' },
        { title: 'README', url: 'https://example.com/readme', kind: 'readme' },
      ],
      log_groups: [{ system: 'elk', selector: 'app:checkout' }],
      key_env: [{ name: 'CHECKOUT_URL', description: 'Адрес сервиса' }],
    });
    expect(window.location.pathname).toBe('/services/new');
  });

  it('не отправляет пустое имя и неполную ссылку', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage(shop.id);
    const seen: string[] = [];
    const request: RequestFn = (url, init) => {
      if ((init?.method ?? 'GET') === 'POST') {
        seen.push(url);
      }
      if (url === '/api/v1/tenants') {
        return Promise.resolve(jsonResponse(200, { items: [shop] }));
      }
      return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
    };

    renderService(request, storage);
    await screen.findByText('Активный тенант: shop');
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));
    expect(screen.getByText('Укажите имя сервиса')).toBeTruthy();
    expect(screen.getByText('Укажите URL репозитория')).toBeTruthy();
    expect(seen).toEqual([]);

    await user.type(screen.getByLabelText('Имя'), 'checkout');
    await user.type(
      screen.getByLabelText('URL репозитория'),
      'https://github.com/example/checkout',
    );
    const links = screen.getByRole('group', { name: 'Ссылки' });
    await user.type(within(links).getByLabelText('Заголовок'), 'Grafana');
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));
    expect(screen.getByText('URL ссылки 1 должен начинаться с http:// или https://')).toBeTruthy();
    expect(seen).toEqual([]);
    expect(window.location.pathname).toBe('/services/new');
  });

  it('показывает error.message под алиасами при 409 и под URL при VALIDATION_ERROR', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage(shop.id);
    let mode: 'conflict' | 'validation' = 'conflict';
    const request: RequestFn = (url, init) => {
      if (url === '/api/v1/tenants') {
        return Promise.resolve(jsonResponse(200, { items: [shop] }));
      }
      if ((init?.method ?? 'GET') === 'POST' && mode === 'conflict') {
        return Promise.resolve(errorBody(409, 'CONFLICT', 'Алиас уже занят', 'aliases'));
      }
      if ((init?.method ?? 'GET') === 'POST') {
        return Promise.resolve(
          errorBody(400, 'VALIDATION_ERROR', 'URL репозитория не разобран', 'repo_url'),
        );
      }
      return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
    };

    renderService(request, storage);
    await screen.findByText('Активный тенант: shop');
    await user.type(screen.getByLabelText('Имя'), 'checkout');
    await user.type(
      screen.getByLabelText('URL репозитория'),
      'https://github.com/example/checkout',
    );
    await user.type(screen.getByLabelText('Алиасы'), 'checkout-svc');
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));

    const aliasAlert = await screen.findByRole('alert');
    const aliases = screen.getByLabelText('Алиасы');
    expect(aliasAlert.textContent).toBe('Алиас уже занят');
    expect(aliases.getAttribute('aria-describedby')).toBe(aliasAlert.id);
    expect(aliases.compareDocumentPosition(aliasAlert) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(
      0,
    );
    expect(window.location.pathname).toBe('/services/new');

    mode = 'validation';
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));
    const urlAlert = await screen.findByRole('alert');
    const repo = screen.getByLabelText('URL репозитория');
    expect(urlAlert.textContent).toBe('URL репозитория не разобран');
    expect(repo.getAttribute('aria-describedby')).toBe(urlAlert.id);
    expect(repo.compareDocumentPosition(urlAlert) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('показывает прочую ошибку API отдельно и просит выбрать тенант', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const request: RequestFn = (url, init) => {
      if (url === '/api/v1/tenants') {
        return Promise.resolve(jsonResponse(200, { items: [] }));
      }
      if ((init?.method ?? 'GET') === 'POST') {
        return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
      }
      return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
    };

    renderService(request, storage);
    expect(await screen.findByText('Активный тенант: не выбран')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));
    expect(screen.getByRole('alert').textContent).toBe('Выберите тенант в шапке');

    storage.setItem(tenantStorageKey, shop.id);
    window.dispatchEvent(new Event('daas-tenant-change'));
    await user.type(screen.getByLabelText('Имя'), 'checkout');
    await user.type(
      screen.getByLabelText('URL репозитория'),
      'https://github.com/example/checkout',
    );
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Внутренняя ошибка');
    expect(alert.className).toContain('form-error');
    expect(screen.getByLabelText('Имя').getAttribute('aria-describedby')).toBeNull();
  });

  it('показывает общую ошибку, если запрос оборвался', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage(shop.id);
    const request: RequestFn = (url, init) => {
      if (url === '/api/v1/tenants') {
        return Promise.resolve(jsonResponse(200, { items: [shop] }));
      }
      if ((init?.method ?? 'GET') === 'POST') {
        return Promise.reject(new Error('сеть'));
      }
      return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
    };

    renderService(request, storage);
    await screen.findByText('Активный тенант: shop');
    await user.type(screen.getByLabelText('Имя'), 'checkout');
    await user.type(
      screen.getByLabelText('URL репозитория'),
      'https://github.com/example/checkout',
    );
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Не удалось добавить сервис');
    expect(window.location.pathname).toBe('/services/new');
  });

  it('удаляет повтор блока и не шлёт пустую строку', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage(shop.id);
    const seen: Array<{ init?: RequestInit }> = [];
    const request: RequestFn = (url, init) => {
      if (url === '/api/v1/tenants') {
        return Promise.resolve(jsonResponse(200, { items: [shop] }));
      }
      if ((init?.method ?? 'GET') === 'POST') {
        seen.push({ init });
        return Promise.resolve(errorBody(404, 'TENANT_NOT_FOUND', 'Тенант не найден'));
      }
      return Promise.resolve(errorBody(500, 'INTERNAL', 'Внутренняя ошибка'));
    };

    renderService(request, storage);
    await screen.findByText('Активный тенант: shop');
    const links = screen.getByRole('group', { name: 'Ссылки' });
    await user.click(within(links).getByRole('button', { name: 'Удалить ссылку' }));
    expect(within(links).queryByLabelText('Заголовок')).toBeNull();
    await user.type(screen.getByLabelText('Имя'), 'checkout');
    await user.type(
      screen.getByLabelText('URL репозитория'),
      'https://github.com/example/checkout',
    );
    await user.click(screen.getByRole('button', { name: 'Добавить сервис' }));

    await waitFor(() => {
      expect(seen).toHaveLength(1);
    });
    const sent = JSON.parse(String(seen[0]?.init?.body)) as ServiceCreate;
    expect(sent.links).toEqual([]);
    expect(sent.log_groups).toEqual([]);
    expect(sent.key_env).toEqual([]);
    expect(sent.target_branch).toBe('');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Тенант не найден');
    expect(alert.className).toContain('form-error');
  });

  it('показывает, что имя тенанта не прочиталось, но id из хранилища остаётся', async () => {
    const storage = memoryStorage(shop.id);
    const request: RequestFn = () =>
      Promise.resolve(errorBody(503, 'NOT_READY', 'Список недоступен'));

    renderService(request, storage);
    expect(await screen.findByText('Имя тенанта не прочитано')).toBeTruthy();
    expect(screen.getByText(`Активный тенант: ${shop.id}`)).toBeTruthy();
  });
});
