export type MarkdownHeading = {
  level: number;
  id: string;
  text: string;
};

export type MarkdownInline =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: number; id: string; text: string }
  | { type: 'paragraph'; inlines: MarkdownInline[] }
  | { type: 'code'; language: string | null; text: string }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'callout'; kind: 'note' | 'warning'; lines: string[] }
  | { type: 'quote'; lines: string[] };

const slugHref = /^#[a-z0-9][a-z0-9-]{0,80}$/;
const headingHref = /^#[\p{L}\p{N}][\p{L}\p{N}-]*$/u;

export function safeMarkdownHref(raw: string): string | null {
  if (slugHref.test(raw) || headingHref.test(raw)) {
    return raw;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') {
    return null;
  }
  return url.toString();
}

export function parseInlines(text: string): MarkdownInline[] {
  const result: MarkdownInline[] = [];
  const pattern = /(`+)([^`]+)\1|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index;
    if (index > last) {
      result.push({ type: 'text', text: text.slice(last, index) });
    }
    if (match[2] !== undefined) {
      result.push({ type: 'code', text: match[2] });
    } else {
      const href = safeMarkdownHref(match[4] ?? '');
      const label = match[3] ?? '';
      if (href === null) {
        result.push({ type: 'text', text: label });
      } else {
        result.push({ type: 'link', text: label, href });
      }
    }
    last = index + match[0].length;
  }
  if (last < text.length) {
    result.push({ type: 'text', text: text.slice(last) });
  }
  if (result.length === 0) {
    result.push({ type: 'text', text: '' });
  }
  return result;
}

function headingStem(text: string): string {
  const stem = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return stem === '' ? 'razdel' : stem;
}

function nextHeadingId(text: string, used: Map<string, number>): string {
  const stem = headingStem(text);
  const seen = used.get(stem) ?? 0;
  used.set(stem, seen + 1);
  return seen === 0 ? stem : `${stem}-${seen + 1}`;
}

function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isSeparator(line: string): boolean {
  if (!line.includes('-')) {
    return false;
  }
  const cells = splitRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isTableStart(lines: string[], index: number): boolean {
  const header = lines[index] ?? '';
  const separator = lines[index + 1] ?? '';
  return header.includes('|') && isSeparator(separator);
}

function languageOf(info: string): string | null {
  const token = info.trim().split(/\s+/)[0] ?? '';
  if (!/^[A-Za-z0-9_+-]+$/.test(token)) {
    return null;
  }
  return token;
}

function blockStarts(lines: string[], index: number): boolean {
  const line = lines[index] ?? '';
  return (
    line.startsWith('```') ||
    /^(#{1,6})\s+\S/.test(line) ||
    line.startsWith('>') ||
    isTableStart(lines, index)
  );
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  const used = new Map<string, number>();
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (line.trim() === '') {
      index += 1;
      continue;
    }

    if (line.startsWith('```')) {
      const language = languageOf(line.slice(3));
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? '').startsWith('```')) {
        body.push(lines[index] ?? '');
        index += 1;
      }
      if (index < lines.length) {
        index += 1;
      }
      blocks.push({ type: 'code', language, text: body.join('\n') });
      continue;
    }

    const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const text = (heading[2] ?? '').replace(/\s+#+$/, '').trim();
      blocks.push({
        type: 'heading',
        level,
        text,
        id: nextHeadingId(text, used),
      });
      index += 1;
      continue;
    }

    if (line.startsWith('>')) {
      const quoted: string[] = [];
      while (index < lines.length && (lines[index] ?? '').startsWith('>')) {
        quoted.push((lines[index] ?? '').replace(/^>\s?/, ''));
        index += 1;
      }
      const marker = /^\[!(NOTE|WARNING)\]\s*$/i.exec((quoted[0] ?? '').trim());
      const body = (marker ? quoted.slice(1) : quoted).map((item) => item.trimEnd());
      if (marker) {
        const kind = marker[1].toLowerCase() === 'warning' ? 'warning' : 'note';
        blocks.push({ type: 'callout', kind, lines: body });
      } else {
        blocks.push({ type: 'quote', lines: body });
      }
      continue;
    }

    if (isTableStart(lines, index)) {
      const header = splitRow(line);
      index += 2;
      const rows: string[][] = [];
      while (
        index < lines.length &&
        (lines[index] ?? '').trim() !== '' &&
        (lines[index] ?? '').includes('|')
      ) {
        rows.push(splitRow(lines[index] ?? ''));
        index += 1;
      }
      blocks.push({ type: 'table', header, rows });
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length &&
      (lines[index] ?? '').trim() !== '' &&
      !blockStarts(lines, index)
    ) {
      paragraph.push(lines[index] ?? '');
      index += 1;
    }
    blocks.push({ type: 'paragraph', inlines: parseInlines(paragraph.join('\n')) });
  }

  return blocks;
}

export function markdownOutline(source: string): MarkdownHeading[] {
  return parseMarkdown(source).flatMap((block) =>
    block.type === 'heading' ? [{ level: block.level, id: block.id, text: block.text }] : [],
  );
}
