import { useState, type FormEvent } from 'react';
import { ApiError, createTenant, type RequestFn } from '../api/client.ts';
import type { Tenant, TenantCreate } from '../api/types.ts';
import { validateTenantName } from '../lib/tenant.ts';

type CreateTenantProps = {
  request?: RequestFn;
  onCreated?: (tenant: Tenant) => void;
};

function tenantPayload(name: string, deployToken: string): TenantCreate {
  if (deployToken === '') {
    return { name };
  }
  return { name, deploy_token: deployToken };
}

export function CreateTenant({ request = fetch, onCreated }: CreateTenantProps) {
  const [name, setName] = useState('');
  const [deployToken, setDeployToken] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDone(false);
    setFormError(null);
    const validated = validateTenantName(name);
    if (typeof validated === 'string') {
      setNameError(validated);
      return;
    }
    setNameError(null);
    const payload = tenantPayload(validated.name, deployToken);
    setPending(true);
    try {
      const tenant = await createTenant(payload, request);
      setName('');
      setDeployToken('');
      setDone(true);
      onCreated?.(tenant);
    } catch (error: unknown) {
      setDone(false);
      if (
        error instanceof ApiError &&
        (error.code === 'CONFLICT' || error.code === 'VALIDATION_ERROR')
      ) {
        setNameError(error.message);
        return;
      }
      setNameError(null);
      setFormError(error instanceof ApiError ? error.message : 'Не удалось создать тенант');
    } finally {
      setPending(false);
    }
  }

  return (
    <main>
      <h1>Создание тенанта</h1>
      <form className="tenant-form" onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="tenant-name">Имя</label>
          <input
            id="tenant-name"
            name="name"
            value={name}
            autoComplete="off"
            aria-invalid={nameError !== null || undefined}
            aria-describedby={nameError !== null ? 'tenant-name-error' : undefined}
            onChange={(event) => setName(event.target.value)}
          />
          {nameError !== null ? (
            <p id="tenant-name-error" className="field-error" role="alert">
              {nameError}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="tenant-deploy-token">Deploy-токен</label>
          <input
            id="tenant-deploy-token"
            name="deploy_token"
            type="password"
            value={deployToken}
            autoComplete="new-password"
            onChange={(event) => setDeployToken(event.target.value)}
          />
          <p className="hint">Необязательно</p>
        </div>
        {formError !== null ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}
        {done ? <p className="form-success">Тенант создан</p> : null}
        <button type="submit" disabled={pending}>
          Создать тенант
        </button>
      </form>
    </main>
  );
}
