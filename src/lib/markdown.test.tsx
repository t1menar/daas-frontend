import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { markdownOutline, MarkdownView } from './markdown.tsx';

const documented = [
  '## Оплата заказа',
  '',
  'Текст до таблицы.',
  '',
  '| Метод | Путь |',
  '| --- | --- |',
  '| GET | /orders |',
  '',
  '> [!NOTE]',
  '> Проверьте остаток на складе',
  '',
  '```go',
  'fmt.Println("ok")',
  '```',
].join('\n');

describe('MarkdownView', () => {
  it('пустой текст ничего не рисует', () => {
    expect(renderToStaticMarkup(<MarkdownView source="" />)).toBe('');
    expect(renderToStaticMarkup(<MarkdownView source={'  \n'} />)).toBe('');
  });

  it('экранирует текст и не падает', () => {
    expect(renderToStaticMarkup(<MarkdownView source={'a < b'} />)).toBe('<p>a &lt; b</p>');
  });

  it('AC-FRONTEND-011: заголовок даёт якорь, таблица, callout NOTE и код видны', () => {
    const html = renderToStaticMarkup(<MarkdownView source={documented} />);
    expect(html).toContain('<h2 id="оплата-заказа">');
    expect(html).toContain('href="#оплата-заказа"');
    expect(html).toContain('<table>');
    expect(html).toContain('<th>Метод</th>');
    expect(html).toContain('<td>/orders</td>');
    expect(html).toContain('callout-note');
    expect(html).toContain('Примечание');
    expect(html).toContain('Проверьте остаток на складе');
    expect(html).toContain(
      '<pre><code class="language-go">fmt.Println(&quot;ok&quot;)</code></pre>',
    );
    expect(html).not.toContain('<textarea');
    expect(html).not.toContain('contenteditable');
  });

  it('показывает callout WARNING и не исполняет разметку', () => {
    const html = renderToStaticMarkup(
      <MarkdownView source={'> [!WARNING]\n> Не удаляйте заказы\n\n<script>alert(1)</script>'} />,
    );
    expect(html).toContain('callout-warning');
    expect(html).toContain('Предупреждение');
    expect(html).toContain('Не удаляйте заказы');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script');
  });

  it('оставляет кросс-ссылку на slug и отбрасывает javascript', () => {
    const html = renderToStaticMarkup(
      <MarkdownView source={'См. [обзор](#overview) и [плохо](javascript:alert(1)).'} />,
    );
    expect(html).toContain('<a href="#overview">обзор</a>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('плохо');
  });

  it('рисует цитату, https-ссылку и встроенный код', () => {
    const html = renderToStaticMarkup(
      <MarkdownView
        source={
          '> Обычная цитата\n\nКод `id` и [репозиторий](https://github.com/example/checkout).'
        }
      />,
    );
    expect(html).toContain('<blockquote>');
    expect(html).toContain('Обычная цитата');
    expect(html).toContain('<code>id</code>');
    expect(html).toContain('href="https://github.com/example/checkout"');
  });
});

describe('markdownOutline', () => {
  it('собирает якоря заголовков по порядку', () => {
    expect(markdownOutline('# Обзор\n\n## Оплата\n\n## Оплата')).toEqual([
      { level: 1, id: 'обзор', text: 'Обзор' },
      { level: 2, id: 'оплата', text: 'Оплата' },
      { level: 2, id: 'оплата-2', text: 'Оплата' },
    ]);
  });
});
