import { describe, expect, it } from 'vitest';
import {
  notifyTenantChange,
  readTenantId,
  tenantStorageKey,
  validateTenantName,
  writeTenantId,
} from './tenant.ts';

const tenantId = '00000000-0000-4000-8000-000000000010';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

describe('идентификатор тенанта', () => {
  it('использует ключ daas.tenantId', () => {
    expect(tenantStorageKey).toBe('daas.tenantId');
  });

  it('возвращает null, если ключа нет или значение не UUID', () => {
    const storage = memoryStorage();
    expect(readTenantId(storage)).toBeNull();
    storage.setItem(tenantStorageKey, 'shop');
    expect(readTenantId(storage)).toBeNull();
  });

  it('записывает и читает UUID', () => {
    const storage = memoryStorage();
    writeTenantId(storage, tenantId);
    expect(storage.getItem(tenantStorageKey)).toBe(tenantId);
    expect(readTenantId(storage)).toBe(tenantId);
  });

  it('стирает ключ, если передан null', () => {
    const storage = memoryStorage();
    writeTenantId(storage, tenantId);
    writeTenantId(storage, null);
    expect(readTenantId(storage)).toBeNull();
  });

  it('отклоняет значение не UUID', () => {
    const storage = memoryStorage();
    expect(() => writeTenantId(storage, 'shop')).toThrow(/UUID/);
  });
});

describe('validateTenantName', () => {
  it('просит имя, если строка пустая или из пробелов', () => {
    expect(validateTenantName('')).toBe('Укажите имя');
    expect(validateTenantName('   ')).toBe('Укажите имя');
  });

  it('принимает имя от 1 до 120 символов и обрезает края', () => {
    expect(validateTenantName(' shop ')).toEqual({ name: 'shop' });
    expect(validateTenantName('я'.repeat(120))).toEqual({ name: 'я'.repeat(120) });
  });

  it('отклоняет имя длиннее 120 символов', () => {
    expect(validateTenantName('я'.repeat(121))).toBe('Имя не длиннее 120 символов');
  });
});

describe('notifyTenantChange', () => {
  it('ничего не делает вне браузера', () => {
    expect(typeof window).toBe('undefined');
    expect(() => notifyTenantChange()).not.toThrow();
  });
});
