// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MarkdownView } from './markdown.tsx';

afterEach(() => {
  cleanup();
});

describe('MarkdownView mermaid', () => {
  it('рисует валидную диаграмму и оставляет соседний текст', async () => {
    const source = [
      'Текст до диаграммы.',
      '',
      '```mermaid',
      'graph TD',
      '  Касса-->Оплата',
      '```',
      '',
      'Текст после диаграммы.',
    ].join('\n');
    render(<MarkdownView source={source} />);
    const diagram = await screen.findByRole('figure', { name: 'Диаграмма' });
    expect(diagram.querySelector('svg')).not.toBeNull();
    expect(diagram.textContent).toContain('Касса');
    expect(diagram.textContent).toContain('Оплата');
    expect(screen.getByText('Текст до диаграммы.')).toBeTruthy();
    expect(screen.getByText('Текст после диаграммы.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('AC-FRONTEND-012: битая диаграмма показывает ошибку на русском и не прячет абзац', async () => {
    const source = [
      '```mermaid',
      'graph TD',
      '  A -->',
      '```',
      '',
      'Абзац после битой диаграммы.',
    ].join('\n');
    render(<MarkdownView source={source} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Синтаксис диаграммы не разобран, строка 2');
    expect(alert.textContent).toContain('graph TD');
    expect(alert.textContent).toContain('A -->');
    expect(alert.textContent).not.toMatch(/[\u2014\u2013]/);
    expect(screen.getByText('Абзац после битой диаграммы.')).toBeTruthy();
    expect(document.querySelector('svg')).toBeNull();
  });

  it('рисует несколько диаграмм в одном разделе и изолирует битую', async () => {
    const source = [
      '```mermaid',
      'graph TD',
      '  A-->B',
      '```',
      '',
      'Между диаграммами.',
      '',
      '```mermaid',
      'graph LR',
      '  C-->D',
      '```',
      '',
      '```mermaid',
      'graph TD',
      '  A -->',
      '```',
      '',
      'После всех диаграмм.',
    ].join('\n');
    render(<MarkdownView source={source} />);
    await waitFor(() => {
      expect(screen.getAllByRole('figure', { name: 'Диаграмма' })).toHaveLength(2);
    });
    const diagrams = screen.getAllByRole('figure', { name: 'Диаграмма' });
    expect(diagrams[0]?.textContent).toContain('A');
    expect(diagrams[0]?.textContent).toContain('B');
    expect(diagrams[1]?.textContent).toContain('C');
    expect(diagrams[1]?.textContent).toContain('D');
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Синтаксис диаграммы не разобран');
    expect(screen.getByText('Между диаграммами.')).toBeTruthy();
    expect(screen.getByText('После всех диаграмм.')).toBeTruthy();
  });

  it('пустой блок mermaid ничего не рисует', () => {
    const { container } = render(<MarkdownView source={'До\n\n```mermaid\n\n```\n\nПосле'} />);
    expect(screen.getByText('До')).toBeTruthy();
    expect(screen.getByText('После')).toBeTruthy();
    expect(container.querySelector('pre')).toBeNull();
    expect(container.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
