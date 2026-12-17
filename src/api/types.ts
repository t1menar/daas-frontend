const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const nodeKinds = new Set(['service', 'database', 'broker', 'stub']);
const edgeStates = new Set(['confirmed', 'assumed']);
const jobStatuses = new Set([
  'batching',
  'queued',
  'running',
  'waiting_llm',
  'succeeded',
  'failed',
  'cancelled',
]);
const branchSources = new Set(['explicit', 'default']);

export type Organization = {
  id: string;
  slug: string;
  name: string;
};

export type Tenant = {
  id: string;
  name: string;
  deploy_token_set: boolean;
};

export type TenantCreate = {
  name: string;
  deploy_token?: string;
};

export type TenantList = {
  items: Tenant[];
};

export type LinkKind = 'swagger' | 'grafana' | 'kibana' | 'readme' | 'repo' | 'other';

export type LogSystem = 'logback' | 'loki' | 'elk' | 'manual';

export type LinkInput = {
  title: string;
  url: string;
  kind: LinkKind;
};

export type LogGroupInput = {
  system: LogSystem;
  selector: string;
  description?: string;
};

export type KeyEnvInput = {
  name: string;
  description?: string;
};

export type ServiceCreate = {
  name: string;
  repo_url: string;
  repo_path: string;
  target_branch: string;
  team: string;
  description: string;
  aliases: string[];
  links: LinkInput[];
  log_groups: LogGroupInput[];
  key_env: KeyEnvInput[];
};

export type JobStatus =
  'batching' | 'queued' | 'running' | 'waiting_llm' | 'succeeded' | 'failed' | 'cancelled';

export type BranchSource = 'explicit' | 'default';

export type ServiceAccepted = {
  service_id: string;
  job_id: string;
  target_branch?: string;
  target_branch_source?: BranchSource;
  status: JobStatus;
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
  };
};

export type GraphNodeKind = 'service' | 'database' | 'broker' | 'stub';

export type AliasCandidate = {
  service_id: string;
  service_name: string;
  tenant_id: string;
  tenant_name: string;
};

export type GraphNode = {
  id: string;
  kind: GraphNodeKind;
  label: string;
  service_id?: string | null;
  tenant_id?: string | null;
  tenant_name?: string | null;
  parent_id?: string | null;
  stub_key?: string | null;
  foreign: boolean;
  stale: boolean;
  ambiguous: boolean;
  candidates: AliasCandidate[];
};

export type GraphEdgeBadge = {
  http: number;
  grpc: number;
  broker: number;
  db: number;
};

export type UiState = 'confirmed' | 'assumed';

export type GraphEdge = {
  id: string;
  source: string;
  target: string;
  ui_state: UiState;
  bidirectional: boolean;
  badge: GraphEdgeBadge;
};

export type Graph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value);
}

function optionalUuid(value: Record<string, unknown>, key: string): boolean {
  return !(key in value) || value[key] === null || isUuid(value[key]);
}

function optionalString(value: Record<string, unknown>, key: string): boolean {
  return !(key in value) || value[key] === null || typeof value[key] === 'string';
}

export function isOrganization(value: unknown): value is Organization {
  if (!isRecord(value) || !onlyKeys(value, ['id', 'slug', 'name'])) {
    return false;
  }
  return isUuid(value.id) && typeof value.slug === 'string' && typeof value.name === 'string';
}

export function isTenant(value: unknown): value is Tenant {
  if (!isRecord(value) || !onlyKeys(value, ['id', 'name', 'deploy_token_set'])) {
    return false;
  }
  return (
    isUuid(value.id) &&
    typeof value.name === 'string' &&
    typeof value.deploy_token_set === 'boolean'
  );
}

export function isTenantList(value: unknown): value is TenantList {
  if (!isRecord(value) || !onlyKeys(value, ['items']) || !Array.isArray(value.items)) {
    return false;
  }
  return value.items.every((item) => isTenant(item));
}

export function isServiceAccepted(value: unknown): value is ServiceAccepted {
  if (
    !isRecord(value) ||
    !onlyKeys(value, ['service_id', 'job_id', 'target_branch', 'target_branch_source', 'status'])
  ) {
    return false;
  }
  if (!isUuid(value.service_id) || !isUuid(value.job_id)) {
    return false;
  }
  if (typeof value.status !== 'string' || !jobStatuses.has(value.status)) {
    return false;
  }
  if ('target_branch' in value && typeof value.target_branch !== 'string') {
    return false;
  }
  if (
    'target_branch_source' in value &&
    (typeof value.target_branch_source !== 'string' ||
      !branchSources.has(value.target_branch_source))
  ) {
    return false;
  }
  return true;
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (!isRecord(value) || !onlyKeys(value, ['error']) || !isRecord(value.error)) {
    return false;
  }
  const error = value.error;
  if (!onlyKeys(error, ['code', 'message', 'details'])) {
    return false;
  }
  return (
    typeof error.code === 'string' && typeof error.message === 'string' && isRecord(error.details)
  );
}

function isAliasCandidate(value: unknown): value is AliasCandidate {
  if (
    !isRecord(value) ||
    !onlyKeys(value, ['service_id', 'service_name', 'tenant_id', 'tenant_name'])
  ) {
    return false;
  }
  return (
    isUuid(value.service_id) &&
    typeof value.service_name === 'string' &&
    isUuid(value.tenant_id) &&
    typeof value.tenant_name === 'string'
  );
}

function isGraphNode(value: unknown): value is GraphNode {
  if (
    !isRecord(value) ||
    !onlyKeys(value, [
      'id',
      'kind',
      'label',
      'service_id',
      'tenant_id',
      'tenant_name',
      'parent_id',
      'stub_key',
      'foreign',
      'stale',
      'ambiguous',
      'candidates',
    ])
  ) {
    return false;
  }
  if (!isUuid(value.id) || typeof value.kind !== 'string' || !nodeKinds.has(value.kind)) {
    return false;
  }
  if (typeof value.label !== 'string') {
    return false;
  }
  if (!optionalUuid(value, 'service_id') || !optionalUuid(value, 'tenant_id')) {
    return false;
  }
  if (!optionalUuid(value, 'parent_id') || !optionalString(value, 'tenant_name')) {
    return false;
  }
  if (!optionalString(value, 'stub_key')) {
    return false;
  }
  if (
    typeof value.foreign !== 'boolean' ||
    typeof value.stale !== 'boolean' ||
    typeof value.ambiguous !== 'boolean' ||
    !Array.isArray(value.candidates)
  ) {
    return false;
  }
  return value.candidates.every((item) => isAliasCandidate(item));
}

function isBadge(value: unknown): value is GraphEdgeBadge {
  if (!isRecord(value) || !onlyKeys(value, ['http', 'grpc', 'broker', 'db'])) {
    return false;
  }
  return (['http', 'grpc', 'broker', 'db'] as const).every((key) => Number.isInteger(value[key]));
}

function isGraphEdge(value: unknown): value is GraphEdge {
  if (
    !isRecord(value) ||
    !onlyKeys(value, ['id', 'source', 'target', 'ui_state', 'bidirectional', 'badge'])
  ) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    isUuid(value.source) &&
    isUuid(value.target) &&
    typeof value.ui_state === 'string' &&
    edgeStates.has(value.ui_state) &&
    typeof value.bidirectional === 'boolean' &&
    isBadge(value.badge)
  );
}

export function isGraph(value: unknown): value is Graph {
  if (!isRecord(value) || !onlyKeys(value, ['nodes', 'edges'])) {
    return false;
  }
  return (
    Array.isArray(value.nodes) &&
    value.nodes.every((node) => isGraphNode(node)) &&
    Array.isArray(value.edges) &&
    value.edges.every((edge) => isGraphEdge(edge))
  );
}
