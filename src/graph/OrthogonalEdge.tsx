import { BaseEdge, EdgeLabelRenderer, type EdgeProps } from '@xyflow/react';
import type { FlowEdge } from './edges.ts';
import type { RoutePoint } from './layout.ts';

function pathFromPoints(points: RoutePoint[]): string {
  const first = points[0];
  if (first === undefined) {
    return '';
  }
  let path = `M ${first.x} ${first.y}`;
  for (const point of points.slice(1)) {
    path += ` L ${point.x} ${point.y}`;
  }
  return path;
}

function labelPoint(points: RoutePoint[]): RoutePoint {
  if (points.length === 0) {
    return { x: 0, y: 0 };
  }
  const only = points[0];
  if (points.length === 1 || only === undefined) {
    return only ?? { x: 0, y: 0 };
  }
  const index = Math.floor((points.length - 1) / 2);
  const start = points[index] ?? only;
  const end = points[index + 1] ?? start;
  return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
}

export function OrthogonalEdge({
  id,
  source,
  target,
  data,
  markerEnd,
  markerStart,
  style,
}: EdgeProps<FlowEdge>) {
  const points = data?.points ?? [];
  const at = labelPoint(points);
  const badge = data?.badgeText ?? '';
  const review = data?.reviewText ?? null;
  return (
    <>
      <BaseEdge
        id={id}
        path={pathFromPoints(points)}
        markerEnd={markerEnd}
        markerStart={markerStart}
        style={style}
      />
      {badge === '' && review === null ? null : (
        <EdgeLabelRenderer>
          <div
            className="edge-badge nopan"
            data-testid={`edge-label-${id}`}
            data-source={source}
            data-target={target}
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`,
              pointerEvents: 'none',
            }}
          >
            {badge === '' ? null : <span className="edge-badge-counts">{badge}</span>}
            {review === null ? null : <span className="edge-review">{review}</span>}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
