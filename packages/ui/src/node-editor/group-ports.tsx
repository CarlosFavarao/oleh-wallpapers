import type { Graph, GraphGroup, GroupId, GroupInputPort } from "@oleh-wallpapers/engine";
import { useId, useState } from "react";
import { Button, ColorField, TextField } from "../primitives";
import {
  checkGroupName,
  checkPortName,
  type PortSide,
  removeGroupPort,
  renameGroup,
  renameGroupPort,
  setGroupInputDefault,
} from "./group-port-ops";
import { NumberField, toHex } from "./value-fields";

export type EditGroups = (change: (graph: Graph) => Graph, message: string) => void;

function ValidatedField({
  label,
  value,
  check,
  onValid,
}: {
  label: string;
  value: string;
  check: (text: string) => string | null;
  onValid: (text: string) => void;
}) {
  const errorId = useId();
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const shown = editing ? draft : value;
  const problem = check(shown);
  const settle = () => {
    if (editing && draft !== value && check(draft) === null) onValid(draft);
  };
  return (
    <div data-part="validated-field">
      <TextField
        label={label}
        value={shown}
        describedBy={problem ? errorId : undefined}
        aria-invalid={problem !== null}
        onFocus={() => {
          setDraft(value);
          setEditing(true);
        }}
        onBlur={() => {
          settle();
          setEditing(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          settle();
        }}
        onChange={(text) => {
          setDraft(text);
          setEditing(true);
        }}
      />
      {problem ? (
        <p id={errorId} data-part="port-error">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

function DefaultField({
  port,
  onChange,
}: {
  port: GroupInputPort;
  onChange: (value: number | string | undefined) => void;
}) {
  const label = `${port.name} default`;
  if (port.type === "number") {
    return (
      <NumberField
        label={label}
        value={typeof port.default === "number" ? port.default : undefined}
        placeholder="0"
        onChange={onChange}
      />
    );
  }
  if (port.type === "color") {
    return (
      <ColorField
        label={label}
        value={toHex(typeof port.default === "string" ? port.default : "#ffffff")}
        onChange={onChange}
      />
    );
  }
  if (port.type === "char") {
    return (
      <TextField
        label={label}
        value={typeof port.default === "string" ? port.default : ""}
        placeholder="Space"
        onChange={(text) => onChange([...text].at(-1))}
      />
    );
  }
  return null;
}

export function GroupPortsEditor({
  group,
  side,
  onEdit,
}: {
  group: GraphGroup;
  side: PortSide;
  onEdit: EditGroups;
}) {
  const id: GroupId = group.id;
  const noun = side === "inputs" ? "input" : "output";
  const ports: readonly GroupInputPort[] = group[side];
  const rows = ports.map((port, index) => ({ port, index, key: `port-${index}` }));
  return (
    <ul data-part="group-ports" aria-label={`Group ${side}`}>
      {rows.map(({ port, index, key }) => (
        <li key={key} data-part="group-port">
          <ValidatedField
            label={`Name of ${noun} ${index + 1}`}
            value={port.name}
            check={(text) => checkPortName(group, side, index, text)}
            onValid={(text) =>
              onEdit(
                (graph) => renameGroupPort(graph, id, side, index, text),
                `Renamed ${noun} ${port.name} to ${text}`,
              )
            }
          />
          <span data-part="type-tag">{port.type}</span>
          {side === "inputs" && port.type !== "layer" ? (
            <DefaultField
              port={port}
              onChange={(value) =>
                onEdit(
                  (graph) => setGroupInputDefault(graph, id, index, value),
                  `Set the default of ${port.name}`,
                )
              }
            />
          ) : null}
          <Button
            aria-label={`Remove ${noun} ${port.name}`}
            disabled={side === "outputs" && ports.length <= 1}
            onClick={() =>
              onEdit(
                (graph) => removeGroupPort(graph, id, side, index),
                `Removed ${noun} ${port.name}`,
              )
            }
          >
            Remove
          </Button>
        </li>
      ))}
      {ports.length === 0 ? <li data-part="properties-empty">This group has no {side}.</li> : null}
    </ul>
  );
}

export function GroupNameField({ group, onEdit }: { group: GraphGroup; onEdit: EditGroups }) {
  return (
    <ValidatedField
      label="Group name"
      value={group.name}
      check={checkGroupName}
      onValid={(text) =>
        onEdit((graph) => renameGroup(graph, group.id, text), `Renamed the group to ${text}`)
      }
    />
  );
}
