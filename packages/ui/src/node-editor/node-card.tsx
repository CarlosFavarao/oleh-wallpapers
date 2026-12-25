import { Handle, type NodeProps, Position } from "@xyflow/react";
import type { FlowNode } from "./flow-model";

export function NodeCard({ data, selected }: NodeProps<FlowNode>) {
  const { node, spec, outputTypes, connected, linkedOutputs, errors, summary } = data;
  const invalid = errors.length > 0;

  return (
    <div
      data-part="node"
      data-type={node.type}
      data-selected={selected || undefined}
      data-invalid={invalid || undefined}
      title={invalid ? errors.join("\n") : undefined}
    >
      <div data-part="node-title">
        <span data-part="node-name">{spec.label}</span>
        {invalid ? <span data-part="node-dot" aria-hidden="true" /> : null}
        {node.id === node.type ? null : (
          <span data-part="node-id" translate="no">
            {node.id}
          </span>
        )}
      </div>
      <div data-part="node-ports">
        <ul data-part="node-inputs">
          {spec.inputs.map((input) => (
            <li key={input.name} data-part="port-row">
              <Handle
                id={input.name}
                type="target"
                position={Position.Left}
                data-part="port"
                data-type={input.type}
                data-connected={connected.includes(input.name) || undefined}
              />
              <span data-part="port-label">{input.label}</span>
            </li>
          ))}
        </ul>
        <ul data-part="node-outputs">
          {spec.outputs.map((out) => (
            <li key={out.name} data-part="port-row">
              <span data-part="port-label">{out.label}</span>
              <Handle
                id={out.name}
                type="source"
                position={Position.Right}
                data-part="port"
                data-type={outputTypes[out.name] ?? "unknown"}
                data-connected={linkedOutputs.includes(out.name) || undefined}
              />
            </li>
          ))}
        </ul>
      </div>
      {summary.length > 0 ? (
        <dl data-part="node-values">
          {summary.map((entry) => (
            <div key={entry.label} data-part="node-value">
              <dt>{entry.label}</dt>
              <dd translate="no">{entry.text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
