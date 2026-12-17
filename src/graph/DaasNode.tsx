import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { CanvasNode } from './nodes.ts';

export function DaasNode({ id, data }: NodeProps<CanvasNode>) {
  return (
    <div className="daas-node" data-testid={`graph-node-${id}`}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <div className="daas-node-title">{data.label}</div>
      {data.foreign && data.tenantName !== null ? (
        <span className="tenant-badge">{data.tenantName}</span>
      ) : null}
      {data.captions.map((caption) => (
        <div key={caption} className="node-caption">
          {caption}
        </div>
      ))}
      {data.ambiguous ? (
        <ul className="node-candidates">
          {data.candidates.map((candidate) => (
            <li key={candidate.service_id}>
              <span className="candidate-service">{candidate.service_name}</span>
              <span className="candidate-tenant">{candidate.tenant_name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}
