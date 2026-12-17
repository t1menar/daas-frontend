import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarkdownView } from './markdown.tsx';

describe('MarkdownView', () => {
  it('пустой текст ничего не рисует', () => {
    expect(renderToStaticMarkup(<MarkdownView source="" />)).toBe('');
    expect(renderToStaticMarkup(<MarkdownView source={'  \n'} />)).toBe('');
  });

  it('экранирует текст и не падает', () => {
    expect(renderToStaticMarkup(<MarkdownView source={'a < b'} />)).toBe('<p>a &lt; b</p>');
  });
});
