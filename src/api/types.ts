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

const slugPattern = /^[a-z0-9][a-z0-9-]{0,80}$/;
const linkKinds = new Set(['swagger', 'grafana', 'kibana', 'readme', 'repo', 'other']);
const logSystems = new Set(['logback', 'loki', 'elk', 'manual']);
const manualSources = new Set(['manual', 'auto']);
const brokerNodeKinds = new Set(['queue', 'topic']);
const stalenessValues = new Set(['fresh', 'stale']);
const stalenessReasons = new Set(['archived', 'no_commits']);
const apiKinds = new Set(['openapi', 'proto', 'asyncapi']);
const integrationKinds = new Set(['http', 'grpc', 'broker', 'db']);
const brokerProtocols = new Set(['kafka', 'rabbitmq', 'other']);
const apiStyles = new Set(['graphql', 'websocket']);
const syncModes = new Set(['sync', 'async']);
const directions = new Set(['out', 'in']);
const confidenceValues = new Set(['high', 'medium', 'low']);
const versionSources = new Set(['init', 'update', 'reanalyze', 'diagnose']);

export type StackItem = {
  name: string;
  version: string;
};

export type DatabaseInfo = {
  engine: string;
  name: string;
  description: string;
};

export type BrokerInfo = {
  kind: 'queue' | 'topic';
  name: string;
  description: string;
};

export type LogGroup = {
  system: LogSystem;
  selector: string;
  description: string;
  source: 'manual' | 'auto';
};

export type KeyEnv = {
  name: string;
  description: string;
  source: 'manual' | 'auto';
};

export type ServiceLink = {
  title: string;
  url: string;
  kind: LinkKind;
  source: 'manual' | 'auto';
};

export type Passport = {
  service_id: string;
  name: string;
  aliases: string[];
  tenant_id: string;
  tenant_name: string;
  team: string;
  description: string;
  stack: StackItem[];
  repo_url: string;
  target_branch: string;
  target_branch_source: BranchSource;
  repo_path: string;
  databases: DatabaseInfo[];
  brokers: BrokerInfo[];
  log_groups: LogGroup[];
  key_env: KeyEnv[];
  links: ServiceLink[];
  staleness: 'fresh' | 'stale';
  staleness_reason?: 'archived' | 'no_commits' | null;
  last_documented_sha?: string | null;
};

export type SectionHead = {
  slug: string;
  title: string;
  parent_slug?: string | null;
  position: number;
};

export type SectionList = {
  items: SectionHead[];
};

export type SourceRef = {
  path: string;
  start_line: number;
  end_line: number;
};

export type Section = {
  slug: string;
  title: string;
  parent_slug?: string | null;
  position: number;
  body_md: string;
  body_hash: string;
  commit_sha?: string | null;
  source_refs: SourceRef[];
};

export type SectionVersionSource = 'init' | 'update' | 'reanalyze' | 'diagnose';

export type SectionVersion = {
  id: string;
  slug: string;
  title: string;
  body_md: string;
  commit_sha: string | null;
  source: SectionVersionSource;
  created_at: string;
};

export type SectionVersionList = {
  items: SectionVersion[];
};

export type ApiOperation = {
  kind: 'openapi' | 'proto' | 'asyncapi';
  method: string;
  path_or_name: string;
  summary: string;
  code_path?: string | null;
  code_start?: number | null;
  code_end?: number | null;
};

export type ApiOperationList = {
  items: ApiOperation[];
};

export type Integration = {
  id: string;
  kind: 'http' | 'grpc' | 'broker' | 'db';
  broker_protocol: 'kafka' | 'rabbitmq' | 'other' | null;
  api_style: 'graphql' | 'websocket' | null;
  sync_mode: 'sync' | 'async';
  direction: 'out' | 'in';
  method: string;
  endpoint: string;
  description_ru: string;
  contract_kind?: 'openapi' | 'proto' | 'asyncapi' | null;
  contract_ref?: string | null;
  code_path?: string | null;
  code_start?: number | null;
  code_end?: number | null;
  confidence: 'high' | 'medium' | 'low';
  target_alias: string;
  ui_state: UiState;
  peer_confirmed?: boolean;
};

export type IntegrationList = {
  items: Integration[];
};

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isSlug(value: unknown): value is string {
  return typeof value === 'string' && slugPattern.test(value);
}

function isDateTime(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isEnum(value: unknown, allowed: ReadonlySet<string>): value is string {
  return typeof value === 'string' && allowed.has(value);
}

function isNullOrEnum(value: unknown, allowed: ReadonlySet<string>): boolean {
  return value === null || isEnum(value, allowed);
}

function optionalNullOrEnum(
  value: Record<string, unknown>,
  key: string,
  allowed: ReadonlySet<string>,
): boolean {
  return !(key in value) || isNullOrEnum(value[key], allowed);
}

function optionalNullOrString(value: Record<string, unknown>, key: string): boolean {
  return !(key in value) || value[key] === null || typeof value[key] === 'string';
}

function optionalNullOrInteger(value: Record<string, unknown>, key: string): boolean {
  return !(key in value) || value[key] === null || isInteger(value[key]);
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

function isStackItem(value: unknown): value is StackItem {
  if (!isRecord(value) || !onlyKeys(value, ['name', 'version'])) {
    return false;
  }
  return typeof value.name === 'string' && typeof value.version === 'string';
}

function isDatabaseInfo(value: unknown): value is DatabaseInfo {
  if (!isRecord(value) || !onlyKeys(value, ['engine', 'name', 'description'])) {
    return false;
  }
  return (
    typeof value.engine === 'string' &&
    typeof value.name === 'string' &&
    typeof value.description === 'string'
  );
}

function isBrokerInfo(value: unknown): value is BrokerInfo {
  if (!isRecord(value) || !onlyKeys(value, ['kind', 'name', 'description'])) {
    return false;
  }
  return (
    isEnum(value.kind, brokerNodeKinds) &&
    typeof value.name === 'string' &&
    typeof value.description === 'string'
  );
}

function isLogGroup(value: unknown): value is LogGroup {
  if (!isRecord(value) || !onlyKeys(value, ['system', 'selector', 'description', 'source'])) {
    return false;
  }
  return (
    isEnum(value.system, logSystems) &&
    typeof value.selector === 'string' &&
    typeof value.description === 'string' &&
    isEnum(value.source, manualSources)
  );
}

function isKeyEnv(value: unknown): value is KeyEnv {
  if (!isRecord(value) || !onlyKeys(value, ['name', 'description', 'source'])) {
    return false;
  }
  return (
    typeof value.name === 'string' &&
    typeof value.description === 'string' &&
    isEnum(value.source, manualSources)
  );
}

function isServiceLink(value: unknown): value is ServiceLink {
  if (!isRecord(value) || !onlyKeys(value, ['title', 'url', 'kind', 'source'])) {
    return false;
  }
  return (
    typeof value.title === 'string' &&
    typeof value.url === 'string' &&
    isEnum(value.kind, linkKinds) &&
    isEnum(value.source, manualSources)
  );
}

const passportKeys = [
  'service_id',
  'name',
  'aliases',
  'tenant_id',
  'tenant_name',
  'team',
  'description',
  'stack',
  'repo_url',
  'target_branch',
  'target_branch_source',
  'repo_path',
  'databases',
  'brokers',
  'log_groups',
  'key_env',
  'links',
  'staleness',
  'staleness_reason',
  'last_documented_sha',
] as const;

const passportRequired = [
  'service_id',
  'name',
  'aliases',
  'tenant_id',
  'tenant_name',
  'team',
  'description',
  'stack',
  'repo_url',
  'target_branch',
  'target_branch_source',
  'repo_path',
  'databases',
  'brokers',
  'log_groups',
  'key_env',
  'links',
  'staleness',
];

export function isPassport(value: unknown): value is Passport {
  if (!isRecord(value) || !onlyKeys(value, passportKeys)) {
    return false;
  }
  if (!passportRequired.every((key) => key in value)) {
    return false;
  }
  if (!isUuid(value.service_id) || !isUuid(value.tenant_id)) {
    return false;
  }
  if (
    typeof value.name !== 'string' ||
    typeof value.tenant_name !== 'string' ||
    typeof value.team !== 'string' ||
    typeof value.description !== 'string' ||
    typeof value.repo_url !== 'string' ||
    typeof value.target_branch !== 'string' ||
    typeof value.repo_path !== 'string'
  ) {
    return false;
  }
  if (
    !isEnum(value.target_branch_source, branchSources) ||
    !isEnum(value.staleness, stalenessValues)
  ) {
    return false;
  }
  if (
    !isStringList(value.aliases) ||
    !Array.isArray(value.stack) ||
    !value.stack.every(isStackItem)
  ) {
    return false;
  }
  if (!Array.isArray(value.databases) || !value.databases.every(isDatabaseInfo)) {
    return false;
  }
  if (!Array.isArray(value.brokers) || !value.brokers.every(isBrokerInfo)) {
    return false;
  }
  if (!Array.isArray(value.log_groups) || !value.log_groups.every(isLogGroup)) {
    return false;
  }
  if (!Array.isArray(value.key_env) || !value.key_env.every(isKeyEnv)) {
    return false;
  }
  if (!Array.isArray(value.links) || !value.links.every(isServiceLink)) {
    return false;
  }
  if (!optionalNullOrEnum(value, 'staleness_reason', stalenessReasons)) {
    return false;
  }
  return optionalNullOrString(value, 'last_documented_sha');
}

function isParentSlug(value: Record<string, unknown>): boolean {
  return optionalNullOrString(value, 'parent_slug');
}

export function isSectionHead(value: unknown): value is SectionHead {
  if (!isRecord(value) || !onlyKeys(value, ['slug', 'title', 'parent_slug', 'position'])) {
    return false;
  }
  return (
    isSlug(value.slug) &&
    typeof value.title === 'string' &&
    isInteger(value.position) &&
    isParentSlug(value)
  );
}

export function isSectionList(value: unknown): value is SectionList {
  if (!isRecord(value) || !onlyKeys(value, ['items']) || !Array.isArray(value.items)) {
    return false;
  }
  return value.items.every((item) => isSectionHead(item));
}

export function isSourceRef(value: unknown): value is SourceRef {
  if (!isRecord(value) || !onlyKeys(value, ['path', 'start_line', 'end_line'])) {
    return false;
  }
  return typeof value.path === 'string' && isInteger(value.start_line) && isInteger(value.end_line);
}

export function isSection(value: unknown): value is Section {
  if (
    !isRecord(value) ||
    !onlyKeys(value, [
      'slug',
      'title',
      'parent_slug',
      'position',
      'body_md',
      'body_hash',
      'commit_sha',
      'source_refs',
    ])
  ) {
    return false;
  }
  if (!isSlug(value.slug) || typeof value.title !== 'string' || !isInteger(value.position)) {
    return false;
  }
  if (typeof value.body_md !== 'string' || typeof value.body_hash !== 'string') {
    return false;
  }
  if (!isParentSlug(value) || !optionalNullOrString(value, 'commit_sha')) {
    return false;
  }
  return Array.isArray(value.source_refs) && value.source_refs.every((item) => isSourceRef(item));
}

export function isSectionVersion(value: unknown): value is SectionVersion {
  if (
    !isRecord(value) ||
    !onlyKeys(value, ['id', 'slug', 'title', 'body_md', 'commit_sha', 'source', 'created_at'])
  ) {
    return false;
  }
  return (
    isUuid(value.id) &&
    isSlug(value.slug) &&
    typeof value.title === 'string' &&
    typeof value.body_md === 'string' &&
    (value.commit_sha === null || typeof value.commit_sha === 'string') &&
    isEnum(value.source, versionSources) &&
    isDateTime(value.created_at)
  );
}

export function isSectionVersionList(value: unknown): value is SectionVersionList {
  if (!isRecord(value) || !onlyKeys(value, ['items']) || !Array.isArray(value.items)) {
    return false;
  }
  return value.items.every((item) => isSectionVersion(item));
}

export function isApiOperation(value: unknown): value is ApiOperation {
  if (
    !isRecord(value) ||
    !onlyKeys(value, [
      'kind',
      'method',
      'path_or_name',
      'summary',
      'code_path',
      'code_start',
      'code_end',
    ])
  ) {
    return false;
  }
  if (
    !isEnum(value.kind, apiKinds) ||
    typeof value.method !== 'string' ||
    typeof value.path_or_name !== 'string' ||
    typeof value.summary !== 'string'
  ) {
    return false;
  }
  return (
    optionalNullOrString(value, 'code_path') &&
    optionalNullOrInteger(value, 'code_start') &&
    optionalNullOrInteger(value, 'code_end')
  );
}

export function isApiOperationList(value: unknown): value is ApiOperationList {
  if (!isRecord(value) || !onlyKeys(value, ['items']) || !Array.isArray(value.items)) {
    return false;
  }
  return value.items.every((item) => isApiOperation(item));
}

const integrationKeys = [
  'id',
  'kind',
  'broker_protocol',
  'api_style',
  'sync_mode',
  'direction',
  'method',
  'endpoint',
  'description_ru',
  'contract_kind',
  'contract_ref',
  'code_path',
  'code_start',
  'code_end',
  'confidence',
  'target_alias',
  'ui_state',
  'peer_confirmed',
] as const;

export function isIntegration(value: unknown): value is Integration {
  if (!isRecord(value) || !onlyKeys(value, integrationKeys)) {
    return false;
  }
  const required = [
    'id',
    'kind',
    'broker_protocol',
    'api_style',
    'sync_mode',
    'direction',
    'method',
    'endpoint',
    'description_ru',
    'confidence',
    'target_alias',
    'ui_state',
  ];
  if (!required.every((key) => key in value)) {
    return false;
  }
  if (!isUuid(value.id) || !isEnum(value.kind, integrationKinds)) {
    return false;
  }
  if (
    !isNullOrEnum(value.broker_protocol, brokerProtocols) ||
    !isNullOrEnum(value.api_style, apiStyles)
  ) {
    return false;
  }
  if (
    !isEnum(value.sync_mode, syncModes) ||
    !isEnum(value.direction, directions) ||
    typeof value.method !== 'string' ||
    typeof value.endpoint !== 'string' ||
    typeof value.description_ru !== 'string' ||
    !isEnum(value.confidence, confidenceValues) ||
    typeof value.target_alias !== 'string' ||
    !isEnum(value.ui_state, edgeStates)
  ) {
    return false;
  }
  if (
    !optionalNullOrEnum(value, 'contract_kind', apiKinds) ||
    !optionalNullOrString(value, 'contract_ref')
  ) {
    return false;
  }
  if (!optionalNullOrString(value, 'code_path') || !optionalNullOrInteger(value, 'code_start')) {
    return false;
  }
  if (!optionalNullOrInteger(value, 'code_end')) {
    return false;
  }
  return !('peer_confirmed' in value) || typeof value.peer_confirmed === 'boolean';
}

export function isIntegrationList(value: unknown): value is IntegrationList {
  if (!isRecord(value) || !onlyKeys(value, ['items']) || !Array.isArray(value.items)) {
    return false;
  }
  return value.items.every((item) => isIntegration(item));
}
