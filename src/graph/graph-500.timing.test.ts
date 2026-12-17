import { describe, expect, it } from 'vitest';
import { buildGraph500 } from './graph-500.ts';
import { layoutGraph } from './layout.ts';

describe('AC-FRONTEND-004 layout 500', () => {
  it('раскладывает 500 узлов и 700 рёбер быстрее 3000 мс и отдаёт координаты всем', async () => {
    const graph = buildGraph500(500);
    const started = performance.now();
    const placed = await layoutGraph(
      graph.nodes.map((node) => ({ id: node.id, width: 180, height: 48 })),
      graph.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target })),
    );
    const elapsed = performance.now() - started;
    expect(elapsed).toBeLessThan(3000);
    expect(placed.nodes).toHaveLength(500);
    expect(placed.edges).toHaveLength(700);
    for (const node of placed.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
      expect(node.x !== 0 || node.y !== 0).toBe(true);
    }
  });
});
