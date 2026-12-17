import { Component, useEffect, useId, useState, type ReactNode } from 'react';
import {
  markdownOutline,
  parseInlines,
  parseMarkdown,
  type MarkdownInline,
} from './markdown-parse.ts';
import { renderMermaidDiagram } from './mermaid.ts';

export { markdownOutline };

const sectionSlug = /^[a-z0-9][a-z0-9-]{0,80}$/;

type MarkdownViewProps = {
  source: string;
  onSectionLink?: (slug: string) => void;
};

function renderInlines(
  inlines: MarkdownInline[],
  keyPrefix: string,
  onSectionLink?: (slug: string) => void,
): ReactNode[] {
  return inlines.map((item, index) => {
    const key = `${keyPrefix}-${index}`;
    if (item.type === 'text') {
      return item.text;
    }
    if (item.type === 'code') {
      return <code key={key}>{item.text}</code>;
    }
    const slug = item.href.startsWith('#') ? item.href.slice(1) : '';
    const sectionLink = onSectionLink !== undefined && sectionSlug.test(slug);
    return (
      <a
        key={key}
        href={item.href}
        onClick={
          sectionLink
            ? (event) => {
                event.preventDefault();
                onSectionLink(slug);
              }
            : undefined
        }
      >
        {item.text}
      </a>
    );
  });
}

function isMermaid(language: string | null): boolean {
  return language?.toLowerCase() === 'mermaid';
}

let diagramSequence = 0;

function nextDiagramId(reactId: string): string {
  diagramSequence += 1;
  const safe = reactId.replace(/[^A-Za-z0-9_-]/g, '') || 'diagram';
  return `daas-mermaid-${safe}-${diagramSequence}`;
}

function DiagramError({ source, message }: { source: string; message: string }) {
  return (
    <div className="mermaid-error" role="alert">
      <p>{message}</p>
      <pre>
        <code>{source}</code>
      </pre>
    </div>
  );
}

class MermaidGuard extends Component<{ source: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <DiagramError source={this.props.source.trim()} message="Диаграмма не отобразилась" />;
    }
    return this.props.children;
  }
}

type DiagramState =
  | { status: 'loading' }
  | { status: 'ready'; svg: string }
  | { status: 'error'; source: string; message: string };

function MermaidBlock({ source }: { source: string }) {
  const reactId = useId();
  const [state, setState] = useState<DiagramState>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    const id = nextDiagramId(reactId);
    void renderMermaidDiagram(id, source)
      .then((result) => {
        if (!alive) {
          return;
        }
        if (result.ok) {
          setState({ status: 'ready', svg: result.svg });
          return;
        }
        setState({ status: 'error', source: result.source, message: result.message });
      })
      .catch(() => {
        if (!alive) {
          return;
        }
        setState({
          status: 'error',
          source: source.trim(),
          message: 'Диаграмма не отобразилась',
        });
      });
    return () => {
      alive = false;
    };
  }, [reactId, source]);

  if (state.status === 'loading') {
    return <p className="mermaid-pending">Диаграмма строится</p>;
  }
  if (state.status === 'error') {
    return <DiagramError source={state.source} message={state.message} />;
  }
  if (state.svg === '') {
    return null;
  }
  return (
    <figure className="mermaid-diagram" aria-label="Диаграмма">
      <div dangerouslySetInnerHTML={{ __html: state.svg }} />
    </figure>
  );
}

function MermaidView({ source }: { source: string }) {
  if (source.trim() === '') {
    return null;
  }
  return (
    <MermaidGuard source={source}>
      <MermaidBlock source={source} />
    </MermaidGuard>
  );
}

function linesOf(text: string, keyPrefix: string, onSectionLink?: (slug: string) => void) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line, index) => (
      <p key={`${keyPrefix}-${index}`}>
        {renderInlines(parseInlines(line), keyPrefix, onSectionLink)}
      </p>
    ));
}

export function MarkdownView({ source, onSectionLink }: MarkdownViewProps) {
  if (source.trim() === '') {
    return null;
  }
  const blocks = parseMarkdown(source);
  if (blocks.length === 0) {
    return null;
  }
  return (
    <>
      {blocks.map((block, index) => {
        const key = `block-${index}`;
        if (block.type === 'heading') {
          const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
          return (
            <Tag key={key} id={block.id}>
              <a href={`#${block.id}`}>{block.text}</a>
            </Tag>
          );
        }
        if (block.type === 'code') {
          if (isMermaid(block.language)) {
            return <MermaidView key={key} source={block.text} />;
          }
          return (
            <pre key={key}>
              <code className={block.language === null ? undefined : `language-${block.language}`}>
                {block.text}
              </code>
            </pre>
          );
        }
        if (block.type === 'table') {
          return (
            <table key={key}>
              <thead>
                <tr>
                  {block.header.map((cell, cellIndex) => (
                    <th key={`${key}-h-${cellIndex}`}>
                      {renderInlines(parseInlines(cell), `${key}-h-${cellIndex}`, onSectionLink)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={`${key}-r-${rowIndex}`}>
                    {row.map((cell, cellIndex) => (
                      <td key={`${key}-c-${rowIndex}-${cellIndex}`}>
                        {renderInlines(
                          parseInlines(cell),
                          `${key}-c-${rowIndex}-${cellIndex}`,
                          onSectionLink,
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        }
        if (block.type === 'callout') {
          const label = block.kind === 'note' ? 'Примечание' : 'Предупреждение';
          return (
            <aside key={key} className={`callout callout-${block.kind}`}>
              <p className="callout-label">{label}</p>
              {linesOf(block.lines.join('\n'), key, onSectionLink)}
            </aside>
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote key={key}>{linesOf(block.lines.join('\n'), key, onSectionLink)}</blockquote>
          );
        }
        return <p key={key}>{renderInlines(block.inlines, key, onSectionLink)}</p>;
      })}
    </>
  );
}
