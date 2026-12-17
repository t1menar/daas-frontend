import { useEffect, useState, type ChangeEvent } from 'react';
import { ApiError, listTenants, type RequestFn } from '../api/client.ts';
import type { Tenant } from '../api/types.ts';
import { notifyTenantChange, readTenantId, writeTenantId } from '../lib/tenant.ts';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type TenantSelectorProps = {
  request?: RequestFn;
  storage?: StorageLike;
  listVersion?: number;
  preferredId?: string | null;
};

function chooseTenantId(
  items: Tenant[],
  storage: StorageLike,
  preferredId: string | null,
): string | null {
  const ids = new Set(items.map((item) => item.id));
  if (preferredId !== null && ids.has(preferredId)) {
    return preferredId;
  }
  const stored = readTenantId(storage);
  if (stored !== null && ids.has(stored)) {
    return stored;
  }
  return items[0]?.id ?? null;
}

export function TenantSelector({
  request = fetch,
  storage = window.localStorage,
  listVersion = 0,
  preferredId = null,
}: TenantSelectorProps) {
  const [items, setItems] = useState<Tenant[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listTenants(request)
      .then((list) => {
        if (!active) {
          return;
        }
        const next = chooseTenantId(list.items, storage, preferredId);
        setItems(list.items);
        setSelectedId(next);
        setLoadError(null);
        writeTenantId(storage, next);
        notifyTenantChange();
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        setItems(null);
        setSelectedId(null);
        setLoadError(error instanceof ApiError ? error.message : 'Не удалось загрузить тенанты');
      });
    return () => {
      active = false;
    };
  }, [request, storage, listVersion, preferredId]);

  function onSelect(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    setSelectedId(next);
    writeTenantId(storage, next);
    notifyTenantChange();
  }

  return (
    <div className="tenant-selector">
      {loadError !== null ? (
        <p className="field-error" role="alert">
          {loadError}
        </p>
      ) : null}
      {loadError === null && items === null ? <p>Загрузка тенантов</p> : null}
      {loadError === null && items !== null && items.length === 0 ? <p>Нет тенантов</p> : null}
      {loadError === null && items !== null && items.length > 0 && selectedId !== null ? (
        <label>
          Тенант
          <select value={selectedId} onChange={onSelect}>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}
