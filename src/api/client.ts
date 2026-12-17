import type { ApiErrorBody, Organization, Tenant } from './types.ts';

// Строки путей в обратных кавычках сверяет scripts/check-contracts.sh с OpenAPI.
export const apiPaths = {
  org: `/api/v1/org`,
  tenants: `/api/v1/tenants`,
  tenant: `/api/v1/tenants/{tenantId}`,
  graph: `/api/v1/graph`,
  search: `/api/v1/search`,
} as const;

const apiPrefix = '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type RequestFn = (url: string, init?: RequestInit) => Promise<Response>;

export function apiBaseUrl(configured?: string): string {
  const raw = configured === undefined ? import.meta.env.VITE_API_BASE_URL : configured;
  if (typeof raw !== 'string' || raw.trim() === '') {
    return apiPrefix;
  }
  return raw.replace(/\/+$/, '');
}

function fillPath(template: string, params: Record<string, string> = {}): string {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined || value === '') {
      throw new Error(`Не задан параметр пути ${name}`);
    }
    return encodeURIComponent(value);
  });
}

export function buildApiUrl(
  path: string,
  configuredBase?: string,
  params?: Record<string, string>,
): string {
  const filled = fillPath(path, params);
  if (filled !== apiPrefix && !filled.startsWith(`${apiPrefix}/`)) {
    throw new Error('Путь API должен начинаться с /api/v1');
  }
  return `${apiBaseUrl(configuredBase)}${filled.slice(apiPrefix.length)}`;
}

function isErrorBody(body: unknown): body is ApiErrorBody {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return false;
  }
  const error = body.error;
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  if (!('code' in error) || !('message' in error) || !('details' in error)) {
    return false;
  }
  return (
    typeof error.code === 'string' &&
    typeof error.message === 'string' &&
    typeof error.details === 'object' &&
    error.details !== null
  );
}

async function readApiError(response: Response): Promise<ApiError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
  if (!isErrorBody(body)) {
    return new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
  return new ApiError(response.status, body.error.code, body.error.message);
}

export async function getJson<T>(
  path: string,
  request: RequestFn = fetch,
  configuredBase?: string,
  params?: Record<string, string>,
): Promise<T> {
  const response = await request(buildApiUrl(path, configuredBase, params), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw await readApiError(response);
  }
  return (await response.json()) as T;
}

export function getOrg(request?: RequestFn, configuredBase?: string): Promise<Organization> {
  return getJson<Organization>(apiPaths.org, request, configuredBase);
}

export function getTenant(
  tenantId: string,
  request?: RequestFn,
  configuredBase?: string,
): Promise<Tenant> {
  return getJson<Tenant>(apiPaths.tenant, request, configuredBase, { tenantId });
}
