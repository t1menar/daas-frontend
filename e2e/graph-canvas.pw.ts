import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const checkout = '00000000-0000-4000-8000-0000000000a1';
const billing = '00000000-0000-4000-8000-0000000000a2';
const orders = '00000000-0000-4000-8000-0000000000d1';
const catalog = '00000000-0000-4000-8000-0000000000a3';
const stub = '00000000-0000-4000-8000-0000000000c1';
const candidateBilling = '00000000-0000-4000-8000-0000000000b1';
const candidateReporter = '00000000-0000-4000-8000-0000000000b2';
const paymentsTenant = '00000000-0000-4000-8000-000000000011';
const auditTenant = '00000000-0000-4000-8000-000000000012';

function nodeId(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

function serviceNode(id: string, label: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    kind: 'service',
    label,
    foreign: false,
    stale: false,
    ambiguous: false,
    candidates: [],
    ...extra,
  };
}

const richGraph = {
  nodes: [
    serviceNode(checkout, 'checkout'),
    serviceNode(billing, 'billing', { foreign: true, stale: true, tenant_name: 'payments' }),
    serviceNode(catalog, 'catalog'),
    {
      id: orders,
      kind: 'database',
      label: 'orders',
      parent_id: checkout,
      foreign: false,
      stale: false,
      ambiguous: false,
      candidates: [],
    },
    {
      id: stub,
      kind: 'stub',
      label: 'alias',
      foreign: false,
      stale: false,
      ambiguous: true,
      candidates: [
        {
          service_id: candidateBilling,
          service_name: 'billing',
          tenant_id: paymentsTenant,
          tenant_name: 'payments',
        },
        {
          service_id: candidateReporter,
          service_name: 'reporter',
          tenant_id: auditTenant,
          tenant_name: 'audit',
        },
      ],
    },
  ],
  edges: [
    {
      id: 'pair',
      source: billing,
      target: orders,
      ui_state: 'assumed',
      bidirectional: true,
      badge: { http: 7, grpc: 3, broker: 0, db: 0 },
    },
    {
      id: 'solid',
      source: checkout,
      target: catalog,
      ui_state: 'confirmed',
      bidirectional: false,
      badge: { http: 0, grpc: 0, broker: 1, db: 2 },
    },
    {
      id: 'stub-edge',
      source: checkout,
      target: stub,
      ui_state: 'confirmed',
      bidirectional: false,
      badge: { http: 1, grpc: 0, broker: 0, db: 0 },
    },
  ],
};

function chainGraph(size: number) {
  const nodes = Array.from({ length: size }, (_item, index) =>
    serviceNode(nodeId(index), `svc-${index}`),
  );
  const edges = nodes.slice(0, -1).map((node, index) => ({
    id: `e${index}`,
    source: node.id,
    target: nodeId(index + 1),
    ui_state: 'confirmed',
    bidirectional: false,
    badge: { http: 1, grpc: 0, broker: 0, db: 0 },
  }));
  return { nodes, edges };
}

const graph500 = JSON.parse(
  readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../src/graph/fixtures/graph-500.json'),
    'utf8',
  ),
) as { nodes: unknown[]; edges: unknown[] };

function orthogonal(path: string): boolean {
  const points = [...path.matchAll(/[ML]\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)].map(
    (match) => ({ x: Number(match[1]), y: Number(match[2]) }),
  );
  if (points.length < 2) {
    return false;
  }
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    if (previous === undefined || current === undefined) {
      return false;
    }
    const horizontal = Math.abs(previous.y - current.y) < 0.05;
    const vertical = Math.abs(previous.x - current.x) < 0.05;
    if (!horizontal && !vertical) {
      return false;
    }
  }
  return true;
}

async function mockGraph(page: Page, graph: unknown) {
  await page.route('**/api/v1/events**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'retry: 60000\n\n',
    });
  });
  await page.route('**/api/v1/tenants**', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    });
  });
  await page.route('**/api/v1/graph**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(graph),
    });
  });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
});

test('AC-FRONTEND-004: ELK один раз, рёбра ортогональные, drag и zoom не пересчитывают', async ({
  page,
}) => {
  await mockGraph(page, chainGraph(20));
  await page.goto('/');
  await expect(page.getByTestId('graph-canvas')).toHaveAttribute('data-layout-runs', '1');
  await expect(page.locator('.react-flow__node')).toHaveCount(20);
  const paths = page.locator('.react-flow__edge-path');
  await expect(paths).toHaveCount(19);
  const commands = await paths.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('d') ?? ''),
  );
  expect(commands.every((command) => orthogonal(command))).toBe(true);

  const node = page.locator('.react-flow__node').first();
  const before = await node.boundingBox();
  if (before === null) {
    throw new Error('узел вне экрана');
  }
  await page.mouse.move(before.x + 12, before.y + 12);
  await page.mouse.down();
  await page.mouse.move(before.x + 140, before.y + 36, { steps: 8 });
  await page.mouse.up();
  const after = await node.boundingBox();
  expect(after).not.toBeNull();
  expect(
    Math.abs((after?.x ?? 0) - before.x) + Math.abs((after?.y ?? 0) - before.y),
  ).toBeGreaterThan(20);

  const canvas = page.getByTestId('graph-canvas');
  const canvasBox = await canvas.boundingBox();
  if (canvasBox === null) {
    throw new Error('нет холста');
  }
  await page.mouse.move(canvasBox.x + 40, canvasBox.y + canvasBox.height - 8);
  await page.mouse.wheel(0, -240);
  await node.click();
  await page.locator('.react-flow__edge').first().click({ force: true });
  await expect(canvas).toHaveAttribute('data-layout-runs', '1');
});

test('AC-FRONTEND-004: 500 узлов быстрее 5 с, pan не даёт больше двух long task', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await mockGraph(page, graph500);
  await page.goto('/');
  await page.waitForFunction(() => {
    const nodes = [...document.querySelectorAll('.react-flow__node')];
    if (nodes.length !== 500) {
      return false;
    }
    const ready = nodes.every((node) => {
      const matrix = new DOMMatrix(getComputedStyle(node).transform);
      return (
        Number.isFinite(matrix.e) && Number.isFinite(matrix.f) && (matrix.e !== 0 || matrix.f !== 0)
      );
    });
    if (ready && !('__graphReadyAt' in window)) {
      Object.assign(window, { __graphReadyAt: performance.now() });
    }
    return ready;
  });
  const elapsed = await page.evaluate(() => {
    const mark = (window as Window & { __graphReadyAt?: number }).__graphReadyAt;
    return mark ?? Number.POSITIVE_INFINITY;
  });
  expect(elapsed).toBeLessThan(5000);
  await expect(page.getByTestId('graph-canvas')).toHaveAttribute('data-layout-runs', '1');

  const canvas = page.getByTestId('graph-canvas');
  const point = await page.evaluate(() => {
    const host = document.querySelector('[data-testid="graph-canvas"]');
    if (!(host instanceof HTMLElement)) {
      return null;
    }
    const rect = host.getBoundingClientRect();
    for (let y = rect.top + 6; y < rect.bottom - 6; y += 8) {
      for (let x = rect.left + 6; x < rect.left + rect.width * 0.45; x += 8) {
        const hit = document.elementFromPoint(x, y);
        if (
          hit?.closest('.react-flow__pane') &&
          !hit.closest('.react-flow__node') &&
          !hit.closest('.react-flow__edge')
        ) {
          return { x, y };
        }
      }
    }
    return null;
  });
  if (point === null) {
    throw new Error('нет свободного места для pan');
  }
  const viewport = page.locator('.react-flow__viewport');
  const before = await viewport.getAttribute('style');
  await page.evaluate(() => {
    const host = window as Window & {
      __longtasks?: PerformanceEntry[];
      __panStart?: number;
    };
    host.__longtasks = [];
    const observer = new PerformanceObserver((list) => {
      host.__longtasks?.push(...list.getEntries());
    });
    observer.observe({ type: 'longtask', buffered: false });
    host.__panStart = performance.now();
  });
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step += 1) {
    await page.mouse.move(point.x + step * 20, point.y);
    await page.waitForTimeout(100);
  }
  await page.mouse.up();
  await page.waitForFunction(() => {
    const start = (window as Window & { __panStart?: number }).__panStart ?? 0;
    return performance.now() >= start + 3000;
  });
  const observed = await page.evaluate(() => {
    const host = window as Window & { __longtasks?: PerformanceEntry[]; __panStart?: number };
    const start = host.__panStart ?? 0;
    const end = start + 3000;
    const tasks = (host.__longtasks ?? []).filter(
      (entry) => entry.startTime >= start && entry.startTime <= end,
    );
    return {
      count: tasks.length,
      transform: document.querySelector('.react-flow__viewport')?.getAttribute('style') ?? '',
    };
  });
  expect(observed.transform).not.toBe(before ?? '');
  expect(observed.count).toBeLessThanOrEqual(2);
  await expect(canvas).toHaveAttribute('data-layout-runs', '1');
});

test('AC-FRONTEND-005, AC-FRONTEND-008, AC-FRONTEND-030: база, бейдж, стрелки и состояния', async ({
  page,
}) => {
  await mockGraph(page, richGraph);
  await page.goto('/');
  await expect(page.getByTestId('edge-label-pair')).toBeVisible();

  const service = await page.locator(`[data-id="${checkout}"]`).boundingBox();
  const database = await page.locator(`[data-id="${orders}"]`).boundingBox();
  if (service === null || database === null) {
    throw new Error('нет рамки узла');
  }
  expect(database.x).toBeGreaterThanOrEqual(service.x - 1);
  expect(database.y).toBeGreaterThanOrEqual(service.y - 1);
  expect(database.x + database.width).toBeLessThanOrEqual(service.x + service.width + 1);
  expect(database.y + database.height).toBeLessThanOrEqual(service.y + service.height + 1);

  const pair = page.getByTestId('edge-label-pair');
  await expect(pair).toContainText('HTTP 7 · gRPC 3');
  await expect(pair).toContainText('требует проверки');
  const pairPath = page.locator('.react-flow__edge[data-id="pair"] .react-flow__edge-path');
  await expect(pairPath).toHaveAttribute('marker-end', /url\(/);
  await expect(pairPath).toHaveAttribute('marker-start', /url\(/);
  const dashed = await pairPath.evaluate((element) => getComputedStyle(element).strokeDasharray);
  expect(dashed).not.toBe('none');

  const solid = page.locator('.react-flow__edge[data-id="solid"] .react-flow__edge-path');
  await expect(solid).toHaveAttribute('marker-end', /url\(/);
  await expect(solid).not.toHaveAttribute('marker-start', /url\(/);
  const solidDash = await solid.evaluate((element) => getComputedStyle(element).strokeDasharray);
  expect(solidDash === 'none' || solidDash === '0px').toBe(true);
  await expect(page.getByTestId('edge-label-solid')).not.toContainText('требует проверки');
  await expect(page.getByTestId('edge-label-solid')).toContainText('Broker 1 · DB 2');

  await expect(page.locator(`[data-id="${billing}"]`)).toHaveClass(/foreign-tenant/);
  await expect(page.locator(`[data-id="${billing}"]`)).toHaveCSS('opacity', '0.45');
  await expect(page.locator(`[data-id="${billing}"]`)).toContainText('payments');
  await expect(page.locator(`[data-id="${billing}"]`)).toContainText(
    'документация может быть неактуальна',
  );

  const stubNode = page.locator(`[data-id="${stub}"]`);
  await expect(stubNode).toHaveCSS('border-top-style', 'dashed');
  await expect(stubNode).toContainText('неоднозначно');
  await expect(stubNode).toContainText('reporter');
  await expect(stubNode).toContainText('audit');
  await expect(page.getByTestId('edge-label-stub-edge')).toHaveAttribute('data-target', stub);
  await expect(page.getByTestId('edge-label-stub-edge')).not.toHaveAttribute(
    'data-target',
    candidateReporter,
  );
});
