export type MermaidInspection =
  { ok: true; source: string } | { ok: false; source: string; message: string };

export type MermaidDiagram =
  { ok: true; svg: string } | { ok: false; source: string; message: string };

type MermaidModule = typeof import('mermaid');

let mermaidModule: MermaidModule | null = null;

async function loadMermaid(): Promise<MermaidModule> {
  if (mermaidModule !== null) {
    return mermaidModule;
  }
  const loaded = await import('mermaid');
  loaded.default.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
  });
  mermaidModule = loaded;
  return loaded;
}

function russianMessage(error: unknown, ErrorClass: MermaidModule['MermaidError']): string {
  if (error instanceof ErrorClass && error.code === 'UNSUPPORTED_DIAGRAM') {
    return 'Тип диаграммы не распознан';
  }
  if (error instanceof ErrorClass && error.line > 0) {
    return `Синтаксис диаграммы не разобран, строка ${error.line}`;
  }
  return 'Синтаксис диаграммы не разобран';
}

function acceptDiagramSvg(svg: string): string | null {
  const text = svg.trim();
  if (!text.startsWith('<svg') || !text.endsWith('</svg>')) {
    return null;
  }
  const lower = text.toLowerCase();
  if (
    lower.includes('<script') ||
    lower.includes('javascript:') ||
    lower.includes('<foreignobject') ||
    /<[^>]*\son[a-z]+\s*=/.test(lower)
  ) {
    return null;
  }
  return text;
}

export async function inspectMermaid(source: string): Promise<MermaidInspection> {
  const text = source.trim();
  if (text === '') {
    return { ok: true, source: '' };
  }
  const { default: mermaid, MermaidError } = await loadMermaid();
  try {
    await mermaid.parse(text);
    return { ok: true, source: text };
  } catch (error) {
    return { ok: false, source: text, message: russianMessage(error, MermaidError) };
  }
}

export async function renderMermaidDiagram(id: string, source: string): Promise<MermaidDiagram> {
  const inspected = await inspectMermaid(source);
  if (!inspected.ok) {
    return inspected;
  }
  if (inspected.source === '') {
    return { ok: true, svg: '' };
  }
  const { default: mermaid } = await loadMermaid();
  try {
    const rendered = await mermaid.render(id, inspected.source);
    const svg = acceptDiagramSvg(rendered.svg);
    if (svg === null) {
      return {
        ok: false,
        source: inspected.source,
        message: 'Диаграмма не отобразилась',
      };
    }
    return { ok: true, svg };
  } catch {
    return {
      ok: false,
      source: inspected.source,
      message: 'Диаграмма не отобразилась',
    };
  }
}
