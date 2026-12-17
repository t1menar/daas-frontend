import { useEffect, useState } from 'react';
import {
  ApiError,
  getPassport,
  getSection,
  listApiOperations,
  listSectionVersions,
  listSections,
  listServiceIntegrations,
  type RequestFn,
} from '../api/client.ts';
import type {
  ApiOperation,
  Integration,
  Passport,
  Section,
  SectionHead,
  SectionVersion,
} from '../api/types.ts';
import { groupSectionVersions } from '../lib/history.ts';
import { markdownOutline, MarkdownView } from '../lib/markdown.tsx';
import { externalUrl, sourceFileUrl } from '../lib/source-ref.ts';

const tabs = [
  ['overview', 'Обзор'],
  ['docs', 'Документация'],
  ['api', 'API'],
  ['integrations', 'Интеграции'],
  ['data', 'Данные'],
  ['links', 'Ссылки'],
  ['history', 'История'],
] as const;

type TabId = (typeof tabs)[number][0];

const versionSourceLabel: Record<SectionVersion['source'], string> = {
  init: 'инициализация',
  update: 'обновление',
  reanalyze: 'повторный анализ',
  diagnose: 'диагностика',
};

type PanelProps = {
  serviceId: string | null;
  label: string | null;
  request?: RequestFn;
};

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function syncLabel(mode: Integration['sync_mode']): string {
  return mode === 'sync' ? 'синхронно' : 'асинхронно';
}

function directionLabel(direction: Integration['direction']): string {
  return direction === 'out' ? 'исходящая' : 'входящая';
}

function stalenessLabel(value: Passport['staleness']): string {
  return value === 'fresh' ? 'актуальная' : 'может быть неактуальна';
}

function sortedHeads(items: readonly SectionHead[]): SectionHead[] {
  return [...items].sort(
    (left, right) => left.position - right.position || left.slug.localeCompare(right.slug),
  );
}

function ServiceBody({
  serviceId,
  label,
  request,
}: {
  serviceId: string;
  label: string | null;
  request: RequestFn;
}) {
  const [tab, setTab] = useState<TabId>('docs');
  const [passport, setPassport] = useState<Passport | null>(null);
  const [heads, setHeads] = useState<SectionHead[]>([]);
  const [slug, setSlug] = useState<string | null>(null);
  const [section, setSection] = useState<Section | null>(null);
  const [versions, setVersions] = useState<SectionVersion[]>([]);
  const [operations, setOperations] = useState<ApiOperation[]>([]);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listSections(serviceId, request)
      .then((list) => {
        if (!cancelled) {
          setHeads(list.items);
          setListError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setHeads([]);
          setListError(errorText(error, 'Документация недоступна'));
        }
      });
    getPassport(serviceId, request)
      .then((value) => {
        if (!cancelled) {
          setPassport(value);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPassport(null);
        }
      });
    listApiOperations(serviceId, request)
      .then((list) => {
        if (!cancelled) {
          setOperations(list.items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOperations([]);
        }
      });
    listServiceIntegrations(serviceId, request)
      .then((list) => {
        if (!cancelled) {
          setIntegrations(list.items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIntegrations([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [request, serviceId]);

  useEffect(() => {
    setSlug((current) => {
      if (current !== null && heads.some((item) => item.slug === current)) {
        return current;
      }
      return sortedHeads(heads)[0]?.slug ?? null;
    });
  }, [heads]);

  useEffect(() => {
    if (slug === null) {
      return;
    }
    let cancelled = false;
    setSection(null);
    setVersions([]);
    setSectionError(null);
    getSection(serviceId, slug, request)
      .then((value) => {
        if (!cancelled) {
          setSection(value);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSectionError(errorText(error, 'Раздел недоступен'));
        }
      });
    listSectionVersions(serviceId, slug, request)
      .then((list) => {
        if (!cancelled) {
          setVersions(list.items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVersions([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [request, serviceId, slug]);

  const outline = section === null ? [] : markdownOutline(section.body_md);
  const revision =
    section?.commit_sha || passport?.last_documented_sha || passport?.target_branch || '';

  return (
    <aside className="service-panel" aria-label="Панель узла">
      {label === null ? null : <h2>{label}</h2>}
      <div className="service-tabs" role="tablist" aria-label="Разделы сервиса">
        {tabs.map(([id, title]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`service-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`service-panel-${id}`}
            onClick={() => {
              setTab(id);
            }}
          >
            {title}
          </button>
        ))}
      </div>
      {tab === 'overview' ? (
        <div role="tabpanel" id="service-panel-overview" aria-labelledby="service-tab-overview">
          {passport === null ? (
            <p>Паспорт загружается</p>
          ) : (
            <dl className="passport">
              <dt>Описание</dt>
              <dd>{passport.description}</dd>
              <dt>Команда</dt>
              <dd>{passport.team}</dd>
              <dt>Тенант</dt>
              <dd>{passport.tenant_name}</dd>
              <dt>Репозиторий</dt>
              <dd>{passport.repo_url}</dd>
              <dt>Ветка</dt>
              <dd>
                {passport.target_branch === '' ? 'ветка по умолчанию' : passport.target_branch}
              </dd>
              <dt>Актуальность</dt>
              <dd>{stalenessLabel(passport.staleness)}</dd>
              <dt>Стек</dt>
              <dd>
                {passport.stack.length === 0
                  ? 'не указан'
                  : passport.stack.map((item) => `${item.name} ${item.version}`).join(', ')}
              </dd>
            </dl>
          )}
        </div>
      ) : null}
      {tab === 'docs' ? (
        <div role="tabpanel" id="service-panel-docs" aria-labelledby="service-tab-docs">
          {listError !== null ? <p role="alert">{listError}</p> : null}
          {listError === null && heads.length === 0 ? <p>Разделов пока нет</p> : null}
          {heads.length === 0 ? null : (
            <nav className="section-list" aria-label="Разделы документации">
              {sortedHeads(heads).map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  className={item.parent_slug ? 'section-child' : undefined}
                  aria-current={item.slug === slug ? 'true' : undefined}
                  onClick={() => {
                    setSlug(item.slug);
                  }}
                >
                  {item.title}
                </button>
              ))}
            </nav>
          )}
          {sectionError !== null ? <p role="alert">{sectionError}</p> : null}
          {section === null || section.slug !== slug ? null : (
            <>
              {outline.length === 0 ? null : (
                <nav aria-label="Оглавление">
                  <p>Оглавление</p>
                  <ol>
                    {outline.map((item) => (
                      <li key={item.id}>
                        <a href={`#${item.id}`}>{item.text}</a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
              <div className="markdown-body">
                <MarkdownView
                  source={section.body_md}
                  onSectionLink={(next) => {
                    setSlug(next);
                  }}
                />
              </div>
              {section.source_refs.length === 0 ? null : (
                <ul aria-label="Исходники">
                  {section.source_refs.map((ref, index) => {
                    const href = sourceFileUrl({
                      repoUrl: passport?.repo_url ?? '',
                      repoPath: passport?.repo_path ?? '',
                      revision,
                      path: ref.path,
                      startLine: ref.start_line,
                      endLine: ref.end_line,
                    });
                    return (
                      <li key={`${ref.path}-${ref.start_line}-${index}`}>
                        <a href={href ?? `#source-${index}`}>
                          {ref.path}:{ref.start_line}-{ref.end_line}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      ) : null}
      {tab === 'api' ? (
        <div role="tabpanel" id="service-panel-api" aria-labelledby="service-tab-api">
          {operations.length === 0 ? (
            <p>Операций нет</p>
          ) : (
            <ul>
              {operations.map((item) => (
                <li key={`${item.kind}-${item.method}-${item.path_or_name}`}>
                  <span>{item.method}</span> <span>{item.path_or_name}</span>
                  <p>{item.summary}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {tab === 'integrations' ? (
        <div
          role="tabpanel"
          id="service-panel-integrations"
          aria-labelledby="service-tab-integrations"
        >
          {integrations.length === 0 ? (
            <p>Интеграций нет</p>
          ) : (
            <ul>
              {integrations.map((item) => (
                <li key={item.id}>
                  <p>{item.description_ru}</p>
                  <p>
                    {item.kind} {syncLabel(item.sync_mode)} {directionLabel(item.direction)}{' '}
                    {item.method} {item.endpoint}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {tab === 'data' ? (
        <div role="tabpanel" id="service-panel-data" aria-labelledby="service-tab-data">
          {passport === null ? (
            <p>Паспорт загружается</p>
          ) : passport.databases.length === 0 && passport.brokers.length === 0 ? (
            <p>Баз и брокеров нет</p>
          ) : (
            <>
              <ul aria-label="Базы">
                {passport.databases.map((item) => (
                  <li key={`${item.engine}-${item.name}`}>
                    {item.engine} {item.name} {item.description}
                  </li>
                ))}
              </ul>
              <ul aria-label="Брокеры">
                {passport.brokers.map((item) => (
                  <li key={`${item.kind}-${item.name}`}>
                    {item.name} {item.description}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}
      {tab === 'links' ? (
        <div role="tabpanel" id="service-panel-links" aria-labelledby="service-tab-links">
          {passport === null ? (
            <p>Паспорт загружается</p>
          ) : passport.links.length === 0 && passport.log_groups.length === 0 ? (
            <p>Ссылок нет</p>
          ) : (
            <>
              <ul aria-label="Ссылки сервиса">
                {passport.links.map((item) => {
                  const href = externalUrl(item.url);
                  return (
                    <li key={`${item.kind}-${item.url}`}>
                      {href === null ? item.title : <a href={href}>{item.title}</a>}
                      {item.source === 'manual' ? (
                        <span className="manual-badge">вручную</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <ul aria-label="Группы логов">
                {passport.log_groups.map((item) => (
                  <li key={`${item.system}-${item.selector}`}>
                    {item.system} {item.selector} {item.description}
                    {item.source === 'manual' ? (
                      <span className="manual-badge">вручную</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}
      {tab === 'history' ? (
        <div role="tabpanel" id="service-panel-history" aria-labelledby="service-tab-history">
          {versions.length === 0 ? (
            <p>Версий пока нет</p>
          ) : (
            groupSectionVersions(versions).map((group) => (
              <section key={group.commitSha ?? 'none'}>
                <h3>{group.commitSha === null ? 'Без коммита' : `Коммит ${group.commitSha}`}</h3>
                <ul>
                  {group.versions.map((item) => (
                    <li key={item.id}>
                      <p>{item.title}</p>
                      <p>{versionSourceLabel[item.source]}</p>
                      <p>{item.created_at}</p>
                      <div className="markdown-body">
                        <MarkdownView source={item.body_md} />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      ) : null}
    </aside>
  );
}

export function NodePanel({ serviceId, label, request = fetch }: PanelProps) {
  if (serviceId === null) {
    return <aside aria-label="Панель узла">{label === null ? null : <h2>{label}</h2>}</aside>;
  }
  return <ServiceBody key={serviceId} serviceId={serviceId} label={label} request={request} />;
}
