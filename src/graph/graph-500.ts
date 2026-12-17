import type { Graph, GraphEdge, GraphNode } from '../api/types.ts';

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function graphNodeId(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

export function buildGraph500(seed = 500): Graph {
  const random = mulberry32(seed);
  const nodes: GraphNode[] = [];
  for (let index = 0; index < 500; index += 1) {
    nodes.push({
      id: graphNodeId(index),
      kind: 'service',
      label: `svc-${index}`,
      foreign: false,
      stale: false,
      ambiguous: false,
      candidates: [],
    });
  }
  const edges: GraphEdge[] = [];
  const used = new Set<string>();
  const add = (source: number, target: number): boolean => {
    if (source === target || source < 0 || target < 0 || target >= 500) {
      return false;
    }
    const key = `${source}>${target}`;
    if (used.has(key)) {
      return false;
    }
    used.add(key);
    edges.push({
      id: `e${edges.length}`,
      source: graphNodeId(source),
      target: graphNodeId(target),
      ui_state: 'confirmed',
      bidirectional: false,
      badge: { http: 1, grpc: 0, broker: 0, db: 0 },
    });
    return true;
  };
  for (let index = 0; index < 499; index += 1) {
    add(index, index + 1);
  }
  let guard = 0;
  while (edges.length < 700 && guard < 100000) {
    guard += 1;
    const source = Math.floor(random() * 498);
    const span = 1 + Math.floor(random() * 6);
    add(source, Math.min(499, source + span));
  }
  if (edges.length !== 700) {
    throw new Error(`Ожидалось 700 рёбер, собрано ${edges.length}`);
  }
  return { nodes, edges };
}
