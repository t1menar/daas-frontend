export const tenantStorageKey = 'daas.tenantId';

export const tenantChangeEventName = 'daas-tenant-change';

export function notifyTenantChange(): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
    return;
  }
  window.dispatchEvent(new Event(tenantChangeEventName));
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readTenantId(storage: Pick<Storage, 'getItem'>): string | null {
  const value = storage.getItem(tenantStorageKey);
  if (value === null || !uuidPattern.test(value)) {
    return null;
  }
  return value;
}

const tenantNameMaxLength = 120;

export function validateTenantName(name: string): { name: string } | string {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return 'Укажите имя';
  }
  if (trimmed.length > tenantNameMaxLength) {
    return 'Имя не длиннее 120 символов';
  }
  return { name: trimmed };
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
