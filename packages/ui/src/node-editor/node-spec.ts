import {
  type Graph,
  type GraphGroup,
  type GraphNode,
  type GroupInputPort,
  type GroupOutputPort,
  type InputSpec,
  NODE_CATALOG,
  type NodeSpec,
  type OutputSpec,
  type PortType,
} from "@oleh-wallpapers/engine";

export type ScopedGraph = Graph & { readonly owner?: GraphGroup };

const GROUP_INPUT_DEFAULTS: Readonly<Record<PortType, number | string | null>> = {
  number: 0,
  color: "#ffffff",
  char: " ",
  layer: null,
};

export function findGroup(graph: Graph, id: unknown): GraphGroup | undefined {
  return typeof id === "string" ? graph.groups?.find((group) => group.id === id) : undefined;
}

function inputSpecOf(port: GroupInputPort | GroupOutputPort): InputSpec {
  const stored = "default" in port ? port.default : undefined;
  return {
    name: port.name,
    label: port.name,
    type: port.type,
    default:
      typeof stored === "number" || typeof stored === "string"
        ? stored
        : GROUP_INPUT_DEFAULTS[port.type],
    perFrame: false,
  };
}

function outputSpecOf(port: GroupInputPort | GroupOutputPort): OutputSpec {
  return { name: port.name, label: port.name, type: port.type };
}

export function resolveSpec(node: GraphNode, graph: ScopedGraph): NodeSpec {
  const base = NODE_CATALOG[node.type];
  if (node.type === "group") {
    const group = findGroup(graph, node.values?.group);
    if (!group) return base;
    return {
      ...base,
      label: group.name,
      values: [],
      inputs: group.inputs.map(inputSpecOf),
      outputs: group.outputs.map(outputSpecOf),
    };
  }
  if (node.type === "groupInput") {
    return {
      ...base,
      label: "Group input",
      outputs: (graph.owner?.inputs ?? []).map(outputSpecOf),
    };
  }
  if (node.type === "groupOutput") {
    return {
      ...base,
      label: "Group output",
      inputs: (graph.owner?.outputs ?? []).map(inputSpecOf),
    };
  }
  return base;
}
