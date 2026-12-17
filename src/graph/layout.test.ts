import { describe, expect, it } from 'vitest';
import { layoutGraph } from './layout.ts';

const node = { id: 'a', width: 180, height: 48 };

describe('layoutGraph', () => {
  it('на пустом графе возвращает пустой список', async () => {
    await expect(layoutGraph([], [])).resolves.toEqual([]);
  });

  it('даёт конечные координаты одному узлу', async () => {
    const placed = await layoutGraph([node], []);
    expect(placed).toHaveLength(1);
    expect(placed[0]).toMatchObject({ id: 'a', width: 180, height: 48 });
    expect(Number.isFinite(placed[0]?.x)).toBe(true);
    expect(Number.isFinite(placed[0]?.y)).toBe(true);
  });

  it('раскладывает два узла, соединённых ребром', async () => {
    const placed = await layoutGraph(
      [node, { id: 'b', width: 180, height: 48 }],
      [{ id: 'e', source: 'a', target: 'b' }],
    );
    expect(placed.map((item) => item.id).sort()).toEqual(['a', 'b']);
    for (const item of placed) {
      expect(Number.isFinite(item.x)).toBe(true);
      expect(Number.isFinite(item.y)).toBe(true);
    }
  });

  it('не падает на ребре с отсутствующим концом', async () => {
    const placed = await layoutGraph([node], [{ id: 'e', source: 'a', target: 'missing' }]);
    expect(placed.map((item) => item.id)).toEqual(['a']);
  });
});
