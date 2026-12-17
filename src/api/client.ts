import {
  isApiErrorBody,
  isApiOperationList,
  isGraph,
  isIntegrationList,
  isPassport,
  isSection,
  isSectionList,
  isSectionVersionList,
  isServiceAccepted,
  isTenant,
  isTenantList,
} from './types.ts';
import type {
  ApiOperationList,
  Graph,
  IntegrationList,
  Organization,
  Passport,
  Section,
  SectionList,
  SectionVersionList,
  ServiceAccepted,
  ServiceCreate,
  Tenant,
  TenantCreate,
  TenantList,
} from './types.ts';

// Строки путей в обратных кавычках сверяет scripts/check-contracts.sh с OpenAPI.
export const apiPaths = {
  org: `/api/v1/org`,
  tenants: `/api/v1/tenants`,
  tenant: `/api/v1/tenants/{tenantId}`,
  tenantServices: `/api/v1/tenants/{tenantId}/services`,
  graph: `/api/v1/graph`,
  search: `/api/v1/search`,
  passport: `/api/v1/services/{serviceId}/passport`,
  sections: `/api/v1/services/{serviceId}/sections`,
  section: `/api/v1/services/{serviceId}/sections/{slug}`,
  sectionVersions: `/api/v1/services/{serviceId}/sections/{slug}/versions`,
  apiOperations: `/api/v1/services/{serviceId}/api-operations`,
  serviceIntegrations: `/api/v1/services/{serviceId}/integrations`,
  events: `/api/v1/events`,
} as const;

const apiPrefix = '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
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

function withQuery(url: string, query: Record<string, string | null>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== '') {
      params.set(key, value);
    }
  }
  const text = params.toString();
  return text === '' ? url : `${url}?${text}`;
}

async function readApiError(response: Response): Promise<ApiError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
  if (!isApiErrorBody(body)) {
    return new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
  return new ApiError(response.status, body.error.code, body.error.message, body.error.details);
}

async function readJsonBody(
  url: string,
  request: RequestFn,
): Promise<{ status: number; body: unknown }> {
  const response = await request(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw await readApiError(response);
  }
  try {
    return { status: response.status, body: await response.json() };
  } catch {
    throw new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
}

export async function getJson<T>(
  path: string,
  request: RequestFn = fetch,
  configuredBase?: string,
  params?: Record<string, string>,
): Promise<T> {
  const { body } = await readJsonBody(buildApiUrl(path, configuredBase, params), request);
  return body as T;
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

export async function createTenant(
  body: TenantCreate,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<Tenant> {
  const response = await request(buildApiUrl(apiPaths.tenants, configuredBase), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw await readApiError(response);
  }
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
  if (!isTenant(parsed)) {
    throw new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
  return parsed;
}

export async function createService(
  tenantId: string,
  body: ServiceCreate,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<ServiceAccepted> {
  const response = await request(
    buildApiUrl(apiPaths.tenantServices, configuredBase, { tenantId }),
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) {
    throw await readApiError(response);
  }
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
  if (!isServiceAccepted(parsed)) {
    throw new ApiError(response.status, 'INTERNAL', 'Внутренняя ошибка');
  }
  return parsed;
}

export function listTenants(request?: RequestFn, configuredBase?: string): Promise<TenantList> {
  return readJsonBody(buildApiUrl(apiPaths.tenants, configuredBase), request ?? fetch).then(
    ({ status, body }) => {
      if (!isTenantList(body)) {
        throw new ApiError(status, 'INTERNAL', 'Внутренняя ошибка');
      }
      return body;
    },
  );
}

async function readChecked<T>(
  url: string,
  request: RequestFn,
  guard: (value: unknown) => value is T,
): Promise<T> {
  const { status, body } = await readJsonBody(url, request);
  if (!guard(body)) {
    throw new ApiError(status, 'INTERNAL', 'Внутренняя ошибка');
  }
  return body;
}

export function eventsUrl(tenantId: string | null, configuredBase?: string): string {
  return withQuery(buildApiUrl(apiPaths.events, configuredBase), { tenant_id: tenantId });
}

export function getPassport(
  serviceId: string,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<Passport> {
  return readChecked(
    buildApiUrl(apiPaths.passport, configuredBase, { serviceId }),
    request,
    isPassport,
  );
}

export function listSections(
  serviceId: string,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<SectionList> {
  return readChecked(
    buildApiUrl(apiPaths.sections, configuredBase, { serviceId }),
    request,
    isSectionList,
  );
}

export function getSection(
  serviceId: string,
  slug: string,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<Section> {
  return readChecked(
    buildApiUrl(apiPaths.section, configuredBase, { serviceId, slug }),
    request,
    isSection,
  );
}

export function listSectionVersions(
  serviceId: string,
  slug: string,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<SectionVersionList> {
  return readChecked(
    buildApiUrl(apiPaths.sectionVersions, configuredBase, { serviceId, slug }),
    request,
    isSectionVersionList,
  );
}

export function listApiOperations(
  serviceId: string,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<ApiOperationList> {
  return readChecked(
    buildApiUrl(apiPaths.apiOperations, configuredBase, { serviceId }),
    request,
    isApiOperationList,
  );
}

export function listServiceIntegrations(
  serviceId: string,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<IntegrationList> {
  return readChecked(
    buildApiUrl(apiPaths.serviceIntegrations, configuredBase, { serviceId }),
    request,
    isIntegrationList,
  );
}

export function getGraph(
  tenantId: string | null,
  request: RequestFn = fetch,
  configuredBase?: string,
): Promise<Graph> {
  const url = withQuery(buildApiUrl(apiPaths.graph, configuredBase), { tenant_id: tenantId });
  return readJsonBody(url, request).then(({ status, body }) => {
    if (!isGraph(body)) {
      throw new ApiError(status, 'INTERNAL', 'Внутренняя ошибка');
    }
    return body;
  });
}
