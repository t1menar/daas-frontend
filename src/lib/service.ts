import type {
  KeyEnvInput,
  LinkInput,
  LinkKind,
  LogGroupInput,
  LogSystem,
  ServiceCreate,
} from '../api/types.ts';

const namePattern = /^[a-z0-9][a-z0-9-]{0,62}$/;
const aliasPattern = /^[a-z0-9][a-z0-9._-]{0,62}$/;
const repoUrlPattern = /^(https:\/\/\S+|file:\/\/\/demo\/[A-Za-z0-9._/-]+)$/;
const linkUrlPattern = /^https?:\/\//;
const envNamePattern = /^[A-Z][A-Z0-9_]{0,63}$/;

export const linkKindOptions: readonly { value: LinkKind; label: string }[] = [
  { value: 'swagger', label: 'Swagger' },
  { value: 'grafana', label: 'Grafana' },
  { value: 'kibana', label: 'Kibana' },
  { value: 'readme', label: 'README' },
  { value: 'repo', label: 'Репозиторий' },
  { value: 'other', label: 'Другое' },
];

export const logSystemOptions: readonly { value: LogSystem; label: string }[] = [
  { value: 'logback', label: 'Logback' },
  { value: 'loki', label: 'Loki' },
  { value: 'elk', label: 'ELK' },
  { value: 'manual', label: 'Вручную' },
];

const linkKindValues = new Set<string>(linkKindOptions.map((item) => item.value));
const logSystemValues = new Set<string>(logSystemOptions.map((item) => item.value));

export type ServiceLinkDraft = {
  title: string;
  url: string;
  kind: string;
};

export type ServiceLogDraft = {
  system: string;
  selector: string;
  description: string;
};

export type ServiceEnvDraft = {
  name: string;
  description: string;
};

export type ServiceFormDraft = {
  name: string;
  repoUrl: string;
  repoPath: string;
  targetBranch: string;
  team: string;
  description: string;
  aliases: string;
  links: ServiceLinkDraft[];
  logGroups: ServiceLogDraft[];
  keyEnv: ServiceEnvDraft[];
};

export type ServiceFormErrors = Partial<{
  name: string;
  repoUrl: string;
  repoPath: string;
  targetBranch: string;
  team: string;
  description: string;
  aliases: string;
  links: string;
  logGroups: string;
  keyEnv: string;
}>;

export type ServiceDraftResult =
  { ok: true; body: ServiceCreate } | { ok: false; errors: ServiceFormErrors };

function isLinkKind(value: string): value is LinkKind {
  return linkKindValues.has(value);
}

function isLogSystem(value: string): value is LogSystem {
  return logSystemValues.has(value);
}

function validateLinks(rows: ServiceLinkDraft[]): { links?: LinkInput[]; error?: string } {
  const links: LinkInput[] = [];
  for (const [index, row] of rows.entries()) {
    const title = row.title.trim();
    const url = row.url.trim();
    const kind = row.kind.trim();
    if (title === '' && url === '' && kind === '') {
      continue;
    }
    const number = index + 1;
    if (title === '') {
      return { error: `Укажите заголовок ссылки ${number}` };
    }
    if (!linkUrlPattern.test(url)) {
      return { error: `URL ссылки ${number} должен начинаться с http:// или https://` };
    }
    if (!isLinkKind(kind)) {
      return { error: `Выберите вид ссылки ${number}` };
    }
    links.push({ title, url, kind });
  }
  return { links };
}

function validateLogs(rows: ServiceLogDraft[]): { logGroups?: LogGroupInput[]; error?: string } {
  const logGroups: LogGroupInput[] = [];
  for (const [index, row] of rows.entries()) {
    const system = row.system.trim();
    const selector = row.selector.trim();
    const description = row.description.trim();
    if (system === '' && selector === '' && description === '') {
      continue;
    }
    const number = index + 1;
    if (!isLogSystem(system)) {
      return { error: `Выберите систему логов ${number}` };
    }
    if (selector === '') {
      return { error: `Укажите селектор группы логов ${number}` };
    }
    if (description === '') {
      logGroups.push({ system, selector });
    } else {
      logGroups.push({ system, selector, description });
    }
  }
  return { logGroups };
}

function validateEnv(rows: ServiceEnvDraft[]): { keyEnv?: KeyEnvInput[]; error?: string } {
  const keyEnv: KeyEnvInput[] = [];
  for (const [index, row] of rows.entries()) {
    const name = row.name.trim();
    const description = row.description.trim();
    if (name === '' && description === '') {
      continue;
    }
    const number = index + 1;
    if (name === '') {
      return { error: `Укажите имя переменной ${number}` };
    }
    if (!envNamePattern.test(name)) {
      return { error: `Имя переменной ${number} записано неверно` };
    }
    if (description === '') {
      keyEnv.push({ name });
    } else {
      keyEnv.push({ name, description });
    }
  }
  return { keyEnv };
}

function validateAliases(aliases: string): { values?: string[]; error?: string } {
  const parts = aliases
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
  const seen = new Set<string>();
  for (const alias of parts) {
    if (!aliasPattern.test(alias)) {
      return { error: `Алиас «${alias}» записан неверно` };
    }
    if (seen.has(alias)) {
      return { error: `Алиас «${alias}» повторён` };
    }
    seen.add(alias);
  }
  return { values: parts };
}

export function validateServiceDraft(draft: ServiceFormDraft): ServiceDraftResult {
  const errors: ServiceFormErrors = {};
  const name = draft.name.trim();
  if (name === '') {
    errors.name = 'Укажите имя сервиса';
  } else if (!namePattern.test(name)) {
    errors.name = 'Имя сервиса записано неверно';
  }

  const repoUrl = draft.repoUrl.trim();
  if (repoUrl === '') {
    errors.repoUrl = 'Укажите URL репозитория';
  } else if (repoUrl.includes('..')) {
    errors.repoUrl = 'URL репозитория не должен содержать ..';
  } else if (!repoUrlPattern.test(repoUrl)) {
    errors.repoUrl = 'URL репозитория записан неверно';
  }

  const repoPath = draft.repoPath.trim();
  if (repoPath.includes('..')) {
    errors.repoPath = 'Путь в репозитории не должен содержать ..';
  }

  const aliases = validateAliases(draft.aliases);
  if (aliases.error !== undefined) {
    errors.aliases = aliases.error;
  }
  const links = validateLinks(draft.links);
  if (links.error !== undefined) {
    errors.links = links.error;
  }
  const logGroups = validateLogs(draft.logGroups);
  if (logGroups.error !== undefined) {
    errors.logGroups = logGroups.error;
  }
  const keyEnv = validateEnv(draft.keyEnv);
  if (keyEnv.error !== undefined) {
    errors.keyEnv = keyEnv.error;
  }

  if (
    Object.keys(errors).length > 0 ||
    aliases.values === undefined ||
    links.links === undefined ||
    logGroups.logGroups === undefined ||
    keyEnv.keyEnv === undefined
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    body: {
      name,
      repo_url: repoUrl,
      repo_path: repoPath,
      target_branch: draft.targetBranch.trim(),
      team: draft.team.trim(),
      description: draft.description.trim(),
      aliases: aliases.values,
      links: links.links,
      log_groups: logGroups.logGroups,
      key_env: keyEnv.keyEnv,
    },
  };
}
