import { afterEach, describe, expect, it, vi } from 'vitest';
import mermaid from 'mermaid';
import { inspectMermaid, renderMermaidDiagram } from './mermaid.ts';

const validDiagram = 'graph TD\n  Касса-->Оплата';
const brokenDiagram = 'graph TD\n  A -->';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('inspectMermaid', () => {
  it('пустой текст не считается ошибкой и не вызывает mermaid.parse', async () => {
    const parse = vi.spyOn(mermaid, 'parse');
    expect(await inspectMermaid('')).toEqual({ ok: true, source: '' });
    expect(await inspectMermaid('   \n')).toEqual({ ok: true, source: '' });
    expect(parse).not.toHaveBeenCalled();
  });

  it('валидная диаграмма проходит mermaid.parse и возвращает исходный текст', async () => {
    const parse = vi.spyOn(mermaid, 'parse');
    const result = await inspectMermaid(`\n${validDiagram}\n`);
    expect(parse).toHaveBeenCalledWith(validDiagram);
    expect(result).toEqual({ ok: true, source: validDiagram });
  });

  it('синтаксически битая диаграмма возвращает исходный текст и сообщение на русском', async () => {
    const parse = vi.spyOn(mermaid, 'parse');
    const render = vi.spyOn(mermaid, 'render');
    const result = await inspectMermaid(brokenDiagram);
    expect(parse).toHaveBeenCalledWith(brokenDiagram);
    expect(render).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: false,
      source: brokenDiagram,
      message: 'Синтаксис диаграммы не разобран, строка 2',
    });
    if (!result.ok) {
      expect(result.message).not.toMatch(/[\u2014\u2013]/);
      expect(result.message).not.toMatch(/[A-Za-z]/);
    }
  });

  it('неизвестная ошибка разбора остаётся русским сообщением', async () => {
    vi.spyOn(mermaid, 'parse').mockRejectedValue(new Error('boom'));
    const result = await inspectMermaid(validDiagram);
    expect(result).toEqual({
      ok: false,
      source: validDiagram,
      message: 'Синтаксис диаграммы не разобран',
    });
  });

  it('нераспознанный тип диаграммы не бросает исключение', async () => {
    const result = await inspectMermaid('this is not mermaid');
    expect(result).toEqual({
      ok: false,
      source: 'this is not mermaid',
      message: 'Тип диаграммы не распознан',
    });
  });
});

describe('renderMermaidDiagram', () => {
  it('вызывает mermaid.parse до отрисовки и возвращает svg с подписями', async () => {
    const parse = vi.spyOn(mermaid, 'parse');
    const render = vi.spyOn(mermaid, 'render');
    const result = await renderMermaidDiagram('diagram-kassa', validDiagram);
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.svg).toContain('<svg');
      expect(result.svg).toContain('Касса');
      expect(result.svg).toContain('Оплата');
      expect(result.svg.toLowerCase()).not.toContain('<script');
    }
    expect(parse.mock.invocationCallOrder[0]).toBeLessThan(render.mock.invocationCallOrder[0] ?? 0);
    expect(render).toHaveBeenCalledWith('diagram-kassa', validDiagram);
  });

  it('не рисует битую диаграмму и оставляет русское сообщение', async () => {
    const render = vi.spyOn(mermaid, 'render');
    const result = await renderMermaidDiagram('diagram-broken', brokenDiagram);
    expect(render).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: false,
      source: brokenDiagram,
      message: 'Синтаксис диаграммы не разобран, строка 2',
    });
  });

  it('пустой текст не рисует svg', async () => {
    const render = vi.spyOn(mermaid, 'render');
    expect(await renderMermaidDiagram('diagram-empty', '  \n')).toEqual({ ok: true, svg: '' });
    expect(render).not.toHaveBeenCalled();
  });

  it('ошибка отрисовки после разбора не бросает исключение', async () => {
    vi.spyOn(mermaid, 'render').mockRejectedValue(new Error('layout failed'));
    const result = await renderMermaidDiagram('diagram-layout', validDiagram);
    expect(result).toEqual({
      ok: false,
      source: validDiagram,
      message: 'Диаграмма не отобразилась',
    });
  });

  it('не отдаёт svg со встроенным script', async () => {
    vi.spyOn(mermaid, 'render').mockResolvedValue({
      svg: '<svg><script>alert(1)</script></svg>',
      diagramType: 'flowchart-v2',
      width: 1,
      height: 1,
      warnings: [],
    });
    const result = await renderMermaidDiagram('diagram-script', validDiagram);
    expect(result).toEqual({
      ok: false,
      source: validDiagram,
      message: 'Диаграмма не отобразилась',
    });
  });

  it('не отдаёт svg с foreignObject, javascript или обработчиком события', async () => {
    const render = vi.spyOn(mermaid, 'render');
    const unsafe = [
      '<svg><foreignObject>x</foreignObject></svg>',
      '<svg><a href="javascript:alert(1)">A</a></svg>',
      '<svg><g onclick="alert(1)"></g></svg>',
      '<div>нет svg</div>',
    ];
    for (const svg of unsafe) {
      render.mockResolvedValueOnce({
        svg,
        diagramType: 'flowchart-v2',
        width: 1,
        height: 1,
        warnings: [],
      });
      const result = await renderMermaidDiagram(`diagram-unsafe-${svg.length}`, validDiagram);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toBe('Диаграмма не отобразилась');
      }
    }
  });
});
