import type { ReactNode } from 'react';
import {
  markdownOutline,
  parseInlines,
  parseMarkdown,
  type MarkdownInline,
} from './markdown-parse.ts';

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
