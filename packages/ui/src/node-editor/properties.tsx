import type {
  Graph,
  GraphError,
  GraphNode,
  GraphValue,
  InputSpec,
  Manifest,
  Sprite,
  ValueSpec,
} from "@oleh-wallpapers/engine";
import { useId } from "react";
import { Button, ColorField, TextField } from "../primitives";
import { errorLine, nodeErrors, portErrorsOf } from "./flow-model";
import {
  compatibleSources,
  connect,
  disconnect,
  isPermanentNode,
  removeNodes,
  setValue,
  sourceOf,
  specOf,
} from "./graph-ops";
import { type EditGroups, GroupNameField, GroupPortsEditor } from "./group-ports";
import { findGroup, type ScopedGraph } from "./node-spec";
import { SpriteField } from "./sprite-field";
import { NumberField, SelectField, StopsField, TextAreaField, toHex } from "./value-fields";

export type PropertiesProps = {
  readonly graph: ScopedGraph;
  readonly manifest: Manifest;
  readonly errors: readonly GraphError[];
  readonly node: GraphNode | null;
  readonly sprites: readonly Sprite[];
  readonly onEdit: (graph: Graph, message: string) => void;
  readonly onEditGroups: EditGroups;
  readonly onOpenGroup: (id: string) => void;
  readonly onDeleted: () => void;
};

const NOT_CONNECTED = "";

function InputRow({
  input,
  node,
  graph,
  manifest,
  failure,
  onEdit,
}: {
  input: InputSpec;
  failure: string | undefined;
  node: GraphNode;
  graph: Graph;
  manifest: Manifest;
  onEdit: PropertiesProps["onEdit"];
}) {
  const errorId = useId();
  const target = { node: node.id, port: input.name };
  const linked = sourceOf(graph, target);
  const stored = node.values?.[input.name];
  const sources = compatibleSources(graph, manifest, node, input.name);
  const options = [{ value: NOT_CONNECTED, label: "Not connected" }].concat(
    sources.map((source) => ({
      value: `${source.ref.node}.${source.ref.port}`,
      label: source.label,
    })),
  );
  const linkedKey = linked ? `${linked.node}.${linked.port}` : NOT_CONNECTED;
  if (linked && !options.some((option) => option.value === linkedKey)) {
    options.push({ value: linkedKey, label: `${linked.node} · ${linked.port} (incompatible)` });
  }

  const edit = (value: GraphValue | undefined) =>
    onEdit(setValue(graph, node.id, input.name, value), `Set ${input.label} of ${node.id}`);

  const valueField = () => {
    if (input.type === "layer") return null;
    if (input.type === "number") {
      return (
        <NumberField
          label={`${input.label} value`}
          value={typeof stored === "number" ? stored : undefined}
          placeholder={String(input.default)}
          onChange={edit}
        />
      );
    }
    if (input.type === "char") {
      return (
        <TextField
          label={`${input.label} value`}
          value={typeof stored === "string" ? stored : ""}
          placeholder={String(input.default)}
          onChange={(text) => edit(text === "" ? undefined : ([...text].at(-1) ?? undefined))}
        />
      );
    }
    if (typeof stored !== "string" && input.default === null) {
      return (
        <div data-part="default-color">
          <span>{`${input.label} value`}</span>
          <span translate="no">Default</span>
          <Button
            onClick={() =>
              edit(
                input.name === "bg"
                  ? (manifest.render.background ?? "#000000")
                  : (manifest.render.foreground ?? "#ffffff"),
              )
            }
          >{`Set ${input.label}`}</Button>
        </div>
      );
    }
    return (
      <div data-part="color-value">
        <ColorField
          label={`${input.label} value`}
          value={toHex(typeof stored === "string" ? stored : String(input.default))}
          onChange={edit}
        />
        {input.default === null ? (
          <Button onClick={() => edit(undefined)}>{`Use default ${input.label}`}</Button>
        ) : null}
      </div>
    );
  };

  return (
    <fieldset
      data-part="input-row"
      data-type={input.type}
      aria-describedby={failure ? errorId : undefined}
    >
      <legend>
        {input.label} <span data-part="type-tag">{input.type}</span>
      </legend>
      {failure ? (
        <p id={errorId} data-part="port-error">
          {failure}
        </p>
      ) : null}
      {linked ? null : valueField()}
      <SelectField
        label={`Connect ${input.label} from…`}
        value={linkedKey}
        options={options}
        onChange={(key) => {
          if (key === NOT_CONNECTED) {
            return onEdit(disconnect(graph, target), `Disconnected ${input.label} of ${node.id}`);
          }
          const source = sources.find((item) => `${item.ref.node}.${item.ref.port}` === key);
          if (source) {
            onEdit(
              connect(graph, source.ref, target),
              `Connected ${source.label} to ${input.label} of ${node.id}`,
            );
          }
        }}
      />
    </fieldset>
  );
}

function ValueRow({
  spec,
  node,
  graph,
  manifest,
  sprites,
  onEdit,
}: {
  spec: ValueSpec;
  node: GraphNode;
  graph: Graph;
  manifest: Manifest;
  sprites: readonly Sprite[];
  onEdit: PropertiesProps["onEdit"];
}) {
  const stored = node.values?.[spec.name];
  const edit = (value: GraphValue | undefined) =>
    onEdit(setValue(graph, node.id, spec.name, value), `Set ${spec.label} of ${node.id}`);

  switch (spec.kind) {
    case "number":
      return (
        <NumberField
          label={spec.label}
          value={typeof stored === "number" ? stored : undefined}
          placeholder={String(spec.default)}
          onChange={edit}
        />
      );
    case "color":
      return (
        <ColorField
          label={spec.label}
          value={toHex(typeof stored === "string" ? stored : spec.default)}
          onChange={edit}
        />
      );
    case "char":
      return (
        <TextField
          label={spec.label}
          value={typeof stored === "string" ? stored : spec.default}
          onChange={(text) => edit([...text].at(-1) ?? undefined)}
        />
      );
    case "text":
      return (
        <TextAreaField
          label={spec.label}
          value={typeof stored === "string" ? stored : spec.default}
          rows={spec.maxLines === 1 ? 1 : 6}
          singleLine={spec.maxLines === 1}
          onChange={edit}
        />
      );
    case "integer":
      return (
        <NumberField
          label={spec.label}
          value={typeof stored === "number" ? stored : undefined}
          placeholder={String(spec.default)}
          step={1}
          integer
          {...(spec.min === undefined ? {} : { min: spec.min })}
          {...(spec.max === undefined ? {} : { max: spec.max })}
          onChange={edit}
        />
      );
    case "choice":
      return (
        <SelectField
          label={spec.label}
          value={typeof stored === "string" ? stored : spec.default}
          options={spec.options.map((option) => ({ value: option, label: option }))}
          onChange={edit}
        />
      );
    case "sprite":
      return (
        <SpriteField
          label={spec.label}
          value={typeof stored === "string" ? stored : ""}
          sprites={sprites}
          onChange={edit}
        />
      );
    case "param": {
      const names = Object.keys(manifest.params);
      const current = typeof stored === "string" ? stored : "";
      const options = [{ value: "", label: "Choose a parameter" }].concat(
        names.map((name) => ({ value: name, label: name })),
      );
      if (current !== "" && !names.includes(current)) {
        options.push({ value: current, label: `${current} (not in the manifest)` });
      }
      return (
        <SelectField
          label={spec.label}
          value={current}
          options={options}
          onChange={(name) => edit(name === "" ? undefined : name)}
        />
      );
    }
    case "stops":
      return (
        <StopsField
          stops={Array.isArray(stored) ? stored : spec.default}
          onChange={(stops) => edit(stops)}
        />
      );
  }
}

export function Properties({
  graph,
  manifest,
  errors,
  node,
  sprites,
  onEdit,
  onEditGroups,
  onOpenGroup,
  onDeleted,
}: PropertiesProps) {
  if (!node) {
    return (
      <section data-part="properties" aria-label="Node properties">
        <p data-part="properties-empty">Select a node to edit its values and links.</p>
      </section>
    );
  }
  const spec = specOf(node, graph);
  const own = nodeErrors(errors, node.id);
  const messages = own.map(errorLine);
  const portErrors = portErrorsOf(own);
  const used = node.type === "group" ? findGroup(graph, node.values?.group) : undefined;
  const owner = graph.owner;

  return (
    <section data-part="properties" aria-label="Node properties">
      <header data-part="properties-header">
        <h3 data-part="properties-title">{spec.label}</h3>
        <span data-part="properties-id" translate="no">
          {node.id}
        </span>
        {node.type === "group" ? (
          <Button onClick={() => onOpenGroup(node.id)}>Open group</Button>
        ) : null}
        {isPermanentNode(node.type) ? null : (
          <Button
            onClick={() => {
              onEdit(removeNodes(graph, new Set([node.id])), `Deleted ${node.id}`);
              onDeleted();
            }}
          >
            Delete node
          </Button>
        )}
      </header>
      {messages.length > 0 ? (
        <ul data-part="properties-errors" aria-label="Errors">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      <div data-part="properties-fields">
        {used ? <GroupNameField group={used} onEdit={onEditGroups} /> : null}
        {owner && node.type === "groupInput" ? (
          <GroupPortsEditor group={owner} side="inputs" onEdit={onEditGroups} />
        ) : null}
        {owner && node.type === "groupOutput" ? (
          <GroupPortsEditor group={owner} side="outputs" onEdit={onEditGroups} />
        ) : null}
        {spec.values.map((value) => (
          <ValueRow
            key={value.name}
            spec={value}
            node={node}
            graph={graph}
            manifest={manifest}
            sprites={sprites}
            onEdit={onEdit}
          />
        ))}
        {spec.inputs.map((input) => (
          <InputRow
            key={input.name}
            input={input}
            failure={portErrors[input.name]}
            node={node}
            graph={graph}
            manifest={manifest}
            onEdit={onEdit}
          />
        ))}
      </div>
    </section>
  );
}
