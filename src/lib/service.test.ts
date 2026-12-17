import { describe, expect, it } from 'vitest';
import { validateServiceDraft, type ServiceFormDraft } from './service.ts';

function draft(overrides: Partial<ServiceFormDraft> = {}): ServiceFormDraft {
  return {
    name: 'checkout',
    repoUrl: 'https://github.com/example/checkout',
    repoPath: '',
    targetBranch: '',
    team: 'shop',
    description: 'Оформление заказа',
    aliases: 'checkout-svc',
    links: [{ title: 'Grafana', url: 'https://grafana.example/d/1', kind: 'grafana' }],
    logGroups: [{ system: 'loki', selector: '{app="checkout"}', description: 'Ошибки' }],
    keyEnv: [{ name: 'CHECKOUT_URL', description: 'Адрес сервиса' }],
    ...overrides,
  };
}

describe('validateServiceDraft', () => {
  it('кладёт ветку, ссылку и группу логов в тело, пустая ветка остаётся пустой строкой', () => {
    const result = validateServiceDraft(draft({ targetBranch: '  ' }));
    expect(result).toEqual({
      ok: true,
      body: {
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
      },
    });
  });

  it('сохраняет непустую ветку и не кладёт значение переменной', () => {
    const result = validateServiceDraft(draft({ targetBranch: ' release ' }));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.body.target_branch).toBe('release');
    expect(result.body.key_env[0]).toEqual({
      name: 'CHECKOUT_URL',
      description: 'Адрес сервиса',
    });
    expect(Object.hasOwn(result.body.key_env[0] ?? {}, 'value')).toBe(false);
  });

  it('принимает все виды ссылок и системы логов и отбрасывает пустые строки', () => {
    const result = validateServiceDraft(
      draft({
        aliases: ' checkout-svc , , payments.api ',
        links: [
          { title: '  ', url: '', kind: '' },
          { title: 'Swagger', url: 'https://example.com/swagger', kind: 'swagger' },
          { title: 'Kibana', url: 'http://kibana.example', kind: 'kibana' },
          { title: 'README', url: 'https://example.com/readme', kind: 'readme' },
          { title: 'Репозиторий', url: 'https://example.com/repo', kind: 'repo' },
          { title: 'Прочее', url: 'https://example.com/other', kind: 'other' },
        ],
        logGroups: [
          { system: '', selector: '', description: '   ' },
          { system: 'logback', selector: 'checkout', description: '' },
          { system: 'elk', selector: 'app:checkout', description: '   ' },
          { system: 'manual', selector: 'вручную', description: 'Журнал' },
        ],
        keyEnv: [
          { name: '   ', description: '   ' },
          { name: 'API_URL', description: '   ' },
        ],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.body.aliases).toEqual(['checkout-svc', 'payments.api']);
    expect(result.body.links.map((link) => link.kind)).toEqual([
      'swagger',
      'kibana',
      'readme',
      'repo',
      'other',
    ]);
    expect(result.body.log_groups).toEqual([
      { system: 'logback', selector: 'checkout' },
      { system: 'elk', selector: 'app:checkout' },
      { system: 'manual', selector: 'вручную', description: 'Журнал' },
    ]);
    expect(result.body.key_env).toEqual([{ name: 'API_URL' }]);
  });

  it('принимает file:///demo, короткое имя и границы длины', () => {
    const name = `a${'b'.repeat(62)}`;
    const alias = `a${'b'.repeat(62)}`;
    const envName = `A${'B'.repeat(63)}`;
    const result = validateServiceDraft(
      draft({
        name,
        repoUrl: ' file:///demo/shop.checkout ',
        repoPath: ' services/checkout ',
        aliases: alias,
        links: [],
        logGroups: [],
        keyEnv: [{ name: envName, description: '' }],
        team: '  ',
        description: '  ',
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.body.name).toBe(name);
    expect(result.body.repo_url).toBe('file:///demo/shop.checkout');
    expect(result.body.repo_path).toBe('services/checkout');
    expect(result.body.aliases).toEqual([alias]);
    expect(result.body.key_env).toEqual([{ name: envName }]);
    expect(result.body.team).toBe('');
    expect(result.body.description).toBe('');
    expect(result.body.links).toEqual([]);
    expect(result.body.log_groups).toEqual([]);
  });

  it('собирает ошибки имени, URL, пути, алиаса, ссылки, логов и переменной', () => {
    const result = validateServiceDraft(
      draft({
        name: 'Checkout',
        repoUrl: 'http://github.com/example/checkout',
        repoPath: 'services/../secret',
        aliases: 'Checkout, checkout-svc, checkout-svc',
        links: [{ title: ' ', url: 'ftp://example.com', kind: 'wiki' }],
        logGroups: [{ system: 'splunk', selector: ' ', description: '' }],
        keyEnv: [{ name: 'checkout', description: 'есть' }],
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors).toEqual({
      name: 'Имя сервиса записано неверно',
      repoUrl: 'URL репозитория записан неверно',
      repoPath: 'Путь в репозитории не должен содержать ..',
      aliases: 'Алиас «Checkout» записан неверно',
      links: 'Укажите заголовок ссылки 1',
      logGroups: 'Выберите систему логов 1',
      keyEnv: 'Имя переменной 1 записано неверно',
    });
  });

  it('требует имя и URL и не принимает пустые строки как заполненные', () => {
    const result = validateServiceDraft(
      draft({
        name: '   ',
        repoUrl: '   ',
        aliases: '',
        links: [],
        logGroups: [],
        keyEnv: [],
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors.name).toBe('Укажите имя сервиса');
    expect(result.errors.repoUrl).toBe('Укажите URL репозитория');
    expect(result.errors.aliases).toBeUndefined();
  });

  it('отклоняет слишком длинные имя, алиас и переменную и URL с пробелом', () => {
    const result = validateServiceDraft(
      draft({
        name: `a${'b'.repeat(63)}`,
        repoUrl: 'https://github.com/example/check out',
        aliases: `a${'b'.repeat(63)}`,
        keyEnv: [{ name: `A${'B'.repeat(64)}`, description: '' }],
        links: [],
        logGroups: [],
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors.name).toBe('Имя сервиса записано неверно');
    expect(result.errors.repoUrl).toBe('URL репозитория записан неверно');
    expect(result.errors.aliases).toBe('Алиас «' + `${'a'}${'b'.repeat(63)}` + '» записан неверно');
    expect(result.errors.keyEnv).toBe('Имя переменной 1 записано неверно');
  });

  it('отклоняет .. в URL, повтор алиаса и неполные строки ссылки, логов и переменной', () => {
    const result = validateServiceDraft(
      draft({
        repoUrl: 'https://github.com/example/../checkout',
        aliases: 'checkout-svc, checkout-svc',
        links: [
          { title: '', url: '', kind: '' },
          { title: 'Доска', url: 'https://grafana.example', kind: '' },
        ],
        logGroups: [{ system: 'loki', selector: '   ', description: 'текст' }],
        keyEnv: [{ name: '', description: 'без имени' }],
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors.repoUrl).toBe('URL репозитория не должен содержать ..');
    expect(result.errors.aliases).toBe('Алиас «checkout-svc» повторён');
    expect(result.errors.links).toBe('Выберите вид ссылки 2');
    expect(result.errors.logGroups).toBe('Укажите селектор группы логов 1');
    expect(result.errors.keyEnv).toBe('Укажите имя переменной 1');
  });

  it('сообщает про URL ссылки раньше вида, если заголовок уже есть', () => {
    const result = validateServiceDraft(
      draft({
        links: [{ title: 'Доска', url: 'grafana.example', kind: 'grafana' }],
        logGroups: [],
        keyEnv: [],
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors.links).toBe('URL ссылки 1 должен начинаться с http:// или https://');
  });
});
