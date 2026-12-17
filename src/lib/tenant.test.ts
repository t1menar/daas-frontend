import { describe, expect, it } from 'vitest';
import { readTenantId, tenantStorageKey, writeTenantId } from './tenant.ts';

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
