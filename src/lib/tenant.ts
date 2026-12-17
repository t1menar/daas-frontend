export const tenantStorageKey = 'daas.tenantId';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readTenantId(storage: Pick<Storage, 'getItem'>): string | null {
  const value = storage.getItem(tenantStorageKey);
  if (value === null || !uuidPattern.test(value)) {
    return null;
  }
  return value;
}

export function writeTenantId(
  storage: Pick<Storage, 'setItem' | 'removeItem'>,
  tenantId: string | null,
): void {
  if (tenantId === null) {
    storage.removeItem(tenantStorageKey);
    return;
  }
  if (!uuidPattern.test(tenantId)) {
    throw new Error('Идентификатор тенанта должен быть UUID');
  }
  storage.setItem(tenantStorageKey, tenantId);
}
