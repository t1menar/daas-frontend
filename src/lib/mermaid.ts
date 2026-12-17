export type MermaidInspection =
  { ok: true; source: '' } | { ok: false; source: string; message: string };

export function inspectMermaid(source: string): MermaidInspection {
  const text = source.trim();
  if (text === '') {
    return { ok: true, source: '' };
  }
  return {
    ok: false,
    source: text,
    message: 'Синтаксис диаграммы не разобран',
  };
}
