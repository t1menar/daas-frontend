export type SourceFileInput = {
  repoUrl: string;
  repoPath: string;
  revision: string;
  path: string;
  startLine: number;
  endLine: number;
};

function relativeParts(path: string): string[] | null {
  if (path.trim() === '' || path.includes('\\') || path.includes('?') || path.includes('#')) {
    return null;
  }
  const parts = path.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..')) {
    return null;
  }
  return parts;
}

function revisionParts(revision: string): string[] | null {
  if (revision.trim() === '' || revision !== revision.trim()) {
    return null;
  }
  return relativeParts(revision);
}

export function externalUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (
    (url.protocol !== 'https:' && url.protocol !== 'http:') ||
    url.username !== '' ||
    url.password !== ''
  ) {
    return null;
  }
  return url.toString();
}

export function sourceFileUrl(input: SourceFileInput): string | null {
  if (!Number.isInteger(input.startLine) || !Number.isInteger(input.endLine)) {
    return null;
  }
  if (input.startLine < 1 || input.endLine < input.startLine) {
    return null;
  }
  const fileParts = relativeParts(input.path);
  const repoParts = input.repoPath === '' ? [] : relativeParts(input.repoPath);
  const revParts = revisionParts(input.revision);
  if (fileParts === null || repoParts === null || revParts === null) {
    return null;
  }
  let repo: URL;
  try {
    repo = new URL(input.repoUrl);
  } catch {
    return null;
  }
  if (repo.protocol !== 'https:' || repo.username !== '' || repo.password !== '') {
    return null;
  }
  const pathname = repo.pathname.replace(/\/+$/, '').replace(/\.git$/, '');
  const encoded = ['blob', ...revParts, ...repoParts, ...fileParts]
    .map((part) => encodeURIComponent(part))
    .join('/');
  const lines =
    input.startLine === input.endLine
      ? `#L${input.startLine}`
      : `#L${input.startLine}-L${input.endLine}`;
  return `${repo.origin}${pathname}/${encoded}${lines}`;
}
