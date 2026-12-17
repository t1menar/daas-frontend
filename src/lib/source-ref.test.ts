import { describe, expect, it } from 'vitest';
import { externalUrl, sourceFileUrl } from './source-ref.ts';

const repo = 'https://github.com/example/checkout';
const sha = 'abcdef1234567890abcdef1234567890abcdef12';

const base = {
  repoUrl: repo,
  repoPath: '',
  revision: 'main',
  path: 'README.md',
  startLine: 1,
  endLine: 2,
};

describe('sourceFileUrl', () => {
  it('собирает ссылку на файл и диапазон строк', () => {
    expect(
      sourceFileUrl({
        ...base,
        revision: sha,
        endLine: 12,
      }),
    ).toBe(`https://github.com/example/checkout/blob/${sha}/README.md#L1-L12`);
  });

  it('добавляет путь монорепозитория и одну строку', () => {
    expect(
      sourceFileUrl({
        repoUrl: `${repo}.git/`,
        repoPath: 'services/checkout',
        revision: 'main',
        path: 'internal/api/orders.go',
        startLine: 40,
        endLine: 40,
      }),
    ).toBe(
      'https://github.com/example/checkout/blob/main/services/checkout/internal/api/orders.go#L40',
    );
  });

  it('оставляет только http и https без секрета в адресе', () => {
    expect(externalUrl('https://example.test/swagger')).toBe('https://example.test/swagger');
    expect(externalUrl('javascript:alert(1)')).toBeNull();
    expect(externalUrl('https://user:token@example.test/swagger')).toBeNull();
  });

  it('не строит ссылку вне репозитория и без https', () => {
    expect(sourceFileUrl({ ...base, path: '../secret.go' })).toBeNull();
    expect(sourceFileUrl({ ...base, path: '/etc/passwd' })).toBeNull();
    expect(sourceFileUrl({ ...base, path: 'a\\b.go' })).toBeNull();
    expect(sourceFileUrl({ ...base, path: '' })).toBeNull();
    expect(sourceFileUrl({ ...base, repoUrl: 'http://github.com/example/checkout' })).toBeNull();
    expect(
      sourceFileUrl({ ...base, repoUrl: 'https://user:token@github.com/example/checkout' }),
    ).toBeNull();
    expect(sourceFileUrl({ ...base, repoUrl: 'file:///demo/checkout' })).toBeNull();
    expect(sourceFileUrl({ ...base, revision: '' })).toBeNull();
    expect(sourceFileUrl({ ...base, revision: 'bad/../main' })).toBeNull();
    expect(sourceFileUrl({ ...base, startLine: 0 })).toBeNull();
    expect(sourceFileUrl({ ...base, startLine: 5, endLine: 4 })).toBeNull();
  });
});
