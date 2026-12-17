import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isGraph } from '../api/types.ts';
import { buildGraph500 } from './graph-500.ts';

describe('AC-FRONTEND-004 fixture 500', () => {
  it('файл graph-500.json совпадает с генератором seed 500 и проходит схему Graph', () => {
    const graph = buildGraph500(500);
    expect(graph.nodes).toHaveLength(500);
    expect(graph.edges).toHaveLength(700);
    expect(isGraph(graph)).toBe(true);
    const fixture = JSON.parse(
      readFileSync(resolve(process.cwd(), 'src/graph/fixtures/graph-500.json'), 'utf8'),
    ) as unknown;
    expect(fixture).toEqual(graph);
  });
});
