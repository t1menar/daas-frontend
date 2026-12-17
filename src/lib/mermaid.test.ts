import { describe, expect, it } from 'vitest';
import { inspectMermaid } from './mermaid.ts';

describe('inspectMermaid', () => {
  it('пустой текст не считается ошибкой', () => {
    expect(inspectMermaid('')).toEqual({ ok: true, source: '' });
    expect(inspectMermaid('   \n')).toEqual({ ok: true, source: '' });
  });

  it('непустой текст не бросает исключение', () => {
    const result = inspectMermaid('graph TD; A-->B');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.source).toBe('graph TD; A-->B');
      expect(result.message.length).toBeGreaterThan(0);
    }
  });
});
