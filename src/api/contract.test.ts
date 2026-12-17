import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  isApiErrorBody,
  isGraph,
  isOrganization,
  isPassport,
  isSection,
  isSectionVersion,
  isServiceAccepted,
  isTenant,
} from './types.ts';

function loadSpec(): unknown {
  const path =
    process.env.DAAS_OPENAPI ??
    resolve(process.cwd(), 'spec/docs/contracts/openapi/daas-core.yaml');
  return parse(readFileSync(path, 'utf8'));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function dig(root: unknown, path: string[]): unknown {
  let current = root;
  for (const key of path) {
    if (!isRecord(current) || !(key in current)) {
      throw new Error(`В спеке нет пути ${path.join('.')}`);
    }
    current = current[key];
  }
  return current;
}

const nodeId = '00000000-0000-4000-8000-0000000000a1';
const otherId = '00000000-0000-4000-8000-0000000000a2';

describe('примеры OpenAPI', () => {
  it('пример организации проходит тип Organization', () => {
    const example = dig(loadSpec(), [
      'paths',
      '/api/v1/org',
      'get',
      'responses',
      '200',
      'content',
      'application/json',
      'example',
    ]);
    expect(isOrganization(example)).toBe(true);
  });

  it('пример созданного тенанта проходит тип Tenant', () => {
    const example = dig(loadSpec(), [
      'paths',
      '/api/v1/tenants',
      'post',
      'responses',
      '201',
      'content',
      'application/json',
      'example',
    ]);
    expect(isTenant(example)).toBe(true);
  });

  it('схема TenantCreate требует только имя', () => {
    const required = dig(loadSpec(), ['components', 'schemas', 'TenantCreate', 'required']);
    expect(required).toEqual(['name']);
    const token = dig(loadSpec(), [
      'components',
      'schemas',
      'TenantCreate',
      'properties',
      'deploy_token',
      'type',
    ]);
    expect(token).toBe('string');
  });

  it('пример тенанта из списка проходит тип Tenant', () => {
    const example = dig(loadSpec(), [
      'paths',
      '/api/v1/tenants',
      'get',
      'responses',
      '200',
      'content',
      'application/json',
      'example',
    ]);
    expect(isRecord(example)).toBe(true);
    if (!isRecord(example) || !Array.isArray(example.items)) {
      throw new Error('Пример списка тенантов без items');
    }
    expect(isTenant(example.items[0])).toBe(true);
  });

  it('пример создания сервиса содержит ветку, ссылки и группы логов', () => {
    const example = dig(loadSpec(), [
      'paths',
      '/api/v1/tenants/{tenantId}/services',
      'post',
      'requestBody',
      'content',
      'application/json',
      'example',
    ]);
    expect(isRecord(example)).toBe(true);
    if (!isRecord(example)) {
      return;
    }
    expect(example.target_branch).toBe('');
    expect(example.links).toEqual([]);
    expect(example.log_groups).toEqual([]);
    const required = dig(loadSpec(), ['components', 'schemas', 'ServiceCreate', 'required']);
    expect(required).toEqual(['name', 'repo_url']);
  });

  it('пример 202 ServiceAccepted проходит тип', () => {
    const example = dig(loadSpec(), [
      'paths',
      '/api/v1/tenants/{tenantId}/services',
      'post',
      'responses',
      '202',
      'content',
      'application/json',
      'example',
    ]);
    expect(isServiceAccepted(example)).toBe(true);
  });

  it('пример ошибки проходит тип Error', () => {
    const example = dig(loadSpec(), [
      'paths',
      '/api/v1/events',
      'get',
      'responses',
      '409',
      'content',
      'application/json',
      'example',
    ]);
    expect(isApiErrorBody(example)).toBe(true);
  });

  it('пустой граф закрывает обязательные поля схемы Graph', () => {
    const required = dig(loadSpec(), ['components', 'schemas', 'Graph', 'required']);
    expect(required).toEqual(['nodes', 'edges']);
    expect(isGraph({ nodes: [], edges: [] })).toBe(true);
  });

  it('минимальный узел и ребро проходят схему Graph', () => {
    const nodeRequired = dig(loadSpec(), ['components', 'schemas', 'GraphNode', 'required']);
    const edgeRequired = dig(loadSpec(), ['components', 'schemas', 'GraphEdge', 'required']);
    expect(nodeRequired).toEqual([
      'id',
      'kind',
      'label',
      'foreign',
      'stale',
      'ambiguous',
      'candidates',
    ]);
    expect(edgeRequired).toEqual(['id', 'source', 'target', 'ui_state', 'bidirectional', 'badge']);
    expect(
      isGraph({
        nodes: [
          {
            id: nodeId,
            kind: 'service',
            label: 'checkout',
            foreign: false,
            stale: false,
            ambiguous: false,
            candidates: [],
          },
        ],
        edges: [
          {
            id: 'e1',
            source: nodeId,
            target: otherId,
            ui_state: 'confirmed',
            bidirectional: false,
            badge: { http: 0, grpc: 0, broker: 0, db: 0 },
          },
        ],
      }),
    ).toBe(true);
  });

  it('пример паспорта проходит тип Passport', () => {
    const example = dig(loadSpec(), [
      'paths',
      '/api/v1/services/{serviceId}/passport',
      'get',
      'responses',
      '200',
      'content',
      'application/json',
      'example',
    ]);
    expect(isPassport(example)).toBe(true);
  });

  it('раздел и версия закрывают обязательные поля схем', () => {
    expect(dig(loadSpec(), ['components', 'schemas', 'Section', 'required'])).toEqual([
      'slug',
      'title',
      'position',
      'body_md',
      'body_hash',
      'source_refs',
    ]);
    expect(dig(loadSpec(), ['components', 'schemas', 'SectionVersion', 'required'])).toEqual([
      'id',
      'slug',
      'title',
      'body_md',
      'commit_sha',
      'source',
      'created_at',
    ]);
    expect(
      isSection({
        slug: 'overview',
        title: 'Обзор',
        position: 0,
        body_md: 'Текст',
        body_hash: 'abc',
        source_refs: [{ path: 'README.md', start_line: 1, end_line: 2 }],
      }),
    ).toBe(true);
    expect(
      isSectionVersion({
        id: nodeId,
        slug: 'overview',
        title: 'Обзор',
        body_md: 'Текст',
        commit_sha: null,
        source: 'init',
        created_at: '2026-12-17T00:00:00Z',
      }),
    ).toBe(true);
  });

  it('отклоняет граф без рёбер и узел с чужим kind', () => {
    expect(isGraph({ nodes: [] })).toBe(false);
    expect(
      isGraph({
        nodes: [
          {
            id: nodeId,
            kind: 'queue',
            label: 'checkout',
            foreign: false,
            stale: false,
            ambiguous: false,
            candidates: [],
          },
        ],
        edges: [],
      }),
    ).toBe(false);
  });
});
