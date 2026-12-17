import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, createService, listTenants, type RequestFn } from '../api/client.ts';
import type { Tenant } from '../api/types.ts';
import {
  linkKindOptions,
  logSystemOptions,
  validateServiceDraft,
  type ServiceEnvDraft,
  type ServiceFormDraft,
  type ServiceFormErrors,
  type ServiceLinkDraft,
  type ServiceLogDraft,
} from '../lib/service.ts';
import { readTenantId, tenantChangeEventName } from '../lib/tenant.ts';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type CreateServiceProps = {
  request?: RequestFn;
  storage?: StorageLike;
};

const apiFields = {
  name: 'name',
  repo_url: 'repoUrl',
  repo_path: 'repoPath',
  target_branch: 'targetBranch',
  team: 'team',
  description: 'description',
  aliases: 'aliases',
  links: 'links',
  log_groups: 'logGroups',
  key_env: 'keyEnv',
} as const;

function emptyDraft(): ServiceFormDraft {
  return {
    name: '',
    repoUrl: '',
    repoPath: '',
    targetBranch: '',
    team: '',
    description: '',
    aliases: '',
    links: [{ title: '', url: '', kind: '' }],
    logGroups: [{ system: '', selector: '', description: '' }],
    keyEnv: [{ name: '', description: '' }],
  };
}

function fieldFromDetails(details: Record<string, unknown>): keyof ServiceFormErrors | null {
  const field = details.field;
  if (typeof field !== 'string' || !(field in apiFields)) {
    return null;
  }
  return apiFields[field as keyof typeof apiFields];
}

function tenantLabel(tenantId: string | null, tenants: Tenant[] | null): string {
  if (tenantId === null) {
    return 'Активный тенант: не выбран';
  }
  const name = tenants?.find((item) => item.id === tenantId)?.name;
  return `Активный тенант: ${name ?? tenantId}`;
}

function TextField({
  id,
  label,
  value,
  error,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  hint?: string;
  onChange: (value: string) => void;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
        value={value}
        autoComplete="off"
        aria-invalid={error !== undefined || undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      {hint !== undefined ? <p className="hint">{hint}</p> : null}
      {error !== undefined ? (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function RowError({ id, error }: { id: string; error?: string }) {
  if (error === undefined) {
    return null;
  }
  return (
    <p id={id} className="field-error" role="alert">
      {error}
    </p>
  );
}

export function CreateService({
  request = fetch,
  storage = window.localStorage,
}: CreateServiceProps) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<ServiceFormDraft>(emptyDraft);
  const [errors, setErrors] = useState<ServiceFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [tenantId, setTenantId] = useState<string | null>(() => readTenantId(storage));
  const [tenants, setTenants] = useState<Tenant[] | null>(null);
  const [tenantNote, setTenantNote] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setTenantId(readTenantId(storage));
    };
    sync();
    window.addEventListener(tenantChangeEventName, sync);
    return () => {
      window.removeEventListener(tenantChangeEventName, sync);
    };
  }, [storage]);

  useEffect(() => {
    let active = true;
    listTenants(request)
      .then((list) => {
        if (!active) {
          return;
        }
        setTenants(list.items);
        setTenantNote(null);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setTenants(null);
        setTenantNote('Имя тенанта не прочитано');
      });
    return () => {
      active = false;
    };
  }, [request]);

  function patch(partial: Partial<ServiceFormDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function updateLink(index: number, partial: Partial<ServiceLinkDraft>) {
    setDraft((current) => ({
      ...current,
      links: current.links.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...partial } : row,
      ),
    }));
  }

  function updateLog(index: number, partial: Partial<ServiceLogDraft>) {
    setDraft((current) => ({
      ...current,
      logGroups: current.logGroups.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...partial } : row,
      ),
    }));
  }

  function updateEnv(index: number, partial: Partial<ServiceEnvDraft>) {
    setDraft((current) => ({
      ...current,
      keyEnv: current.keyEnv.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...partial } : row,
      ),
    }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setErrors({});
    if (tenantId === null) {
      setFormError('Выберите тенант в шапке');
      return;
    }
    const validated = validateServiceDraft(draft);
    if (!validated.ok) {
      setErrors(validated.errors);
      return;
    }
    setPending(true);
    try {
      const created = await createService(tenantId, validated.body, request);
      navigate(`/?service=${created.service_id}`);
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        const field = fieldFromDetails(error.details);
        if (field !== null) {
          setErrors({ [field]: error.message });
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError('Не удалось добавить сервис');
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main>
      <h1>Добавление сервиса</h1>
      <form className="service-form" onSubmit={onSubmit}>
        <p className="active-tenant">{tenantLabel(tenantId, tenants)}</p>
        {tenantNote !== null ? <p role="status">{tenantNote}</p> : null}
        <TextField
          id="service-name"
          label="Имя"
          value={draft.name}
          error={errors.name}
          onChange={(value) => {
            patch({ name: value });
          }}
        />
        <TextField
          id="service-repo-url"
          label="URL репозитория"
          value={draft.repoUrl}
          error={errors.repoUrl}
          hint="https:// или file:///demo/ для тестового профиля"
          onChange={(value) => {
            patch({ repoUrl: value });
          }}
        />
        <TextField
          id="service-repo-path"
          label="Путь в монорепозитории"
          value={draft.repoPath}
          error={errors.repoPath}
          hint="Пусто значит корень репозитория"
          onChange={(value) => {
            patch({ repoPath: value });
          }}
        />
        <TextField
          id="service-target-branch"
          label="Целевая ветка"
          value={draft.targetBranch}
          error={errors.targetBranch}
          hint="Пусто значит ветку по умолчанию"
          onChange={(value) => {
            patch({ targetBranch: value });
          }}
        />
        <TextField
          id="service-team"
          label="Команда"
          value={draft.team}
          error={errors.team}
          onChange={(value) => {
            patch({ team: value });
          }}
        />
        <TextField
          id="service-description"
          label="Описание"
          value={draft.description}
          error={errors.description}
          onChange={(value) => {
            patch({ description: value });
          }}
        />
        <TextField
          id="service-aliases"
          label="Алиасы"
          value={draft.aliases}
          error={errors.aliases}
          hint="Через запятую"
          onChange={(value) => {
            patch({ aliases: value });
          }}
        />
        <fieldset className="repeat-block">
          <legend>Ссылки</legend>
          {draft.links.map((row, index) => (
            <div className="repeat-row" key={`link-${index}`}>
              <TextField
                id={`link-title-${index}`}
                label="Заголовок"
                value={row.title}
                onChange={(value) => {
                  updateLink(index, { title: value });
                }}
              />
              <TextField
                id={`link-url-${index}`}
                label="URL"
                value={row.url}
                onChange={(value) => {
                  updateLink(index, { url: value });
                }}
              />
              <div className="field">
                <label htmlFor={`link-kind-${index}`}>Вид</label>
                <select
                  id={`link-kind-${index}`}
                  value={row.kind}
                  onChange={(event) => {
                    updateLink(index, { kind: event.target.value });
                  }}
                >
                  <option value="">Выберите вид</option>
                  {linkKindOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  patch({ links: draft.links.filter((_, rowIndex) => rowIndex !== index) });
                }}
              >
                Удалить ссылку
              </button>
            </div>
          ))}
          <RowError id="service-links-error" error={errors.links} />
          <button
            type="button"
            onClick={() => {
              patch({ links: [...draft.links, { title: '', url: '', kind: '' }] });
            }}
          >
            Добавить ссылку
          </button>
        </fieldset>
        <fieldset className="repeat-block">
          <legend>Группы логов</legend>
          {draft.logGroups.map((row, index) => (
            <div className="repeat-row" key={`log-${index}`}>
              <div className="field">
                <label htmlFor={`log-system-${index}`}>Система</label>
                <select
                  id={`log-system-${index}`}
                  value={row.system}
                  onChange={(event) => {
                    updateLog(index, { system: event.target.value });
                  }}
                >
                  <option value="">Выберите систему</option>
                  {logSystemOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <TextField
                id={`log-selector-${index}`}
                label="Селектор"
                value={row.selector}
                onChange={(value) => {
                  updateLog(index, { selector: value });
                }}
              />
              <TextField
                id={`log-description-${index}`}
                label="Описание группы"
                value={row.description}
                onChange={(value) => {
                  updateLog(index, { description: value });
                }}
              />
              <button
                type="button"
                onClick={() => {
                  patch({
                    logGroups: draft.logGroups.filter((_, rowIndex) => rowIndex !== index),
                  });
                }}
              >
                Удалить группу логов
              </button>
            </div>
          ))}
          <RowError id="service-logs-error" error={errors.logGroups} />
          <button
            type="button"
            onClick={() => {
              patch({
                logGroups: [...draft.logGroups, { system: '', selector: '', description: '' }],
              });
            }}
          >
            Добавить группу логов
          </button>
        </fieldset>
        <fieldset className="repeat-block">
          <legend>Переменные окружения</legend>
          <p className="hint">Значение переменной не вводится и не отправляется</p>
          {draft.keyEnv.map((row, index) => (
            <div className="repeat-row" key={`env-${index}`}>
              <TextField
                id={`env-name-${index}`}
                label="Имя переменной"
                value={row.name}
                onChange={(value) => {
                  updateEnv(index, { name: value });
                }}
              />
              <TextField
                id={`env-description-${index}`}
                label="Описание переменной"
                value={row.description}
                onChange={(value) => {
                  updateEnv(index, { description: value });
                }}
              />
              <button
                type="button"
                onClick={() => {
                  patch({ keyEnv: draft.keyEnv.filter((_, rowIndex) => rowIndex !== index) });
                }}
              >
                Удалить переменную
              </button>
            </div>
          ))}
          <RowError id="service-env-error" error={errors.keyEnv} />
          <button
            type="button"
            onClick={() => {
              patch({ keyEnv: [...draft.keyEnv, { name: '', description: '' }] });
            }}
          >
            Добавить переменную
          </button>
        </fieldset>
        {formError !== null ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}
        <button type="submit" disabled={pending}>
          Добавить сервис
        </button>
      </form>
    </main>
  );
}
