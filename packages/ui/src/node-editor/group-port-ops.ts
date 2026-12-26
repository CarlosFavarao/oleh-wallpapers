import type {
  Graph,
  GraphEdge,
  GraphGroup,
  GraphNode,
  GraphValue,
  GroupId,
} from "@oleh-wallpapers/engine";

export type PortSide = "inputs" | "outputs";

const PORT_NAME = /^[a-zA-Z][a-zA-Z0-9]{0,31}$/;
const RESERVED_INPUT_NAME = "group";
const MAX_GROUP_NAME = 40;

export function checkPortName(
  group: GraphGroup,
  side: PortSide,
  index: number,
  name: string,
): string | null {
  if (!PORT_NAME.test(name)) {
    return "Use a letter first, then letters and digits, up to 32 characters.";
  }
  if (side === "inputs" && name === RESERVED_INPUT_NAME) {
    return `"${RESERVED_INPUT_NAME}" is reserved for the id of the group in a group node.`;
  }
  const taken = group[side].some((port, at) => at !== index && port.name === name);
  return taken
    ? `"${name}" is already used by another ${side === "inputs" ? "input" : "output"}.`
    : null;
}

export function checkGroupName(name: string): string | null {
  if (name.trim() === "") return "Give the group a name.";
  return name.length > MAX_GROUP_NAME ? `Use at most ${MAX_GROUP_NAME} characters.` : null;
}

function usesGroup(node: GraphNode, id: GroupId): boolean {
  return node.type === "group" && node.values?.group === id;
}

type PortEdit = {
  readonly side: PortSide;
  readonly name: string;
  readonly rename: string | null;
};

function editEdges(
  edges: readonly GraphEdge[],
  touches: (node: string) => boolean,
  edit: PortEdit,
  end: "from" | "to",
): GraphEdge[] {
  return edges.flatMap((edge) => {
    const ref = edge[end];
    if (!touches(ref.node) || ref.port !== edit.name) return [edge];
    if (edit.rename === null) return [];
    return [{ ...edge, [end]: { ...ref, port: edit.rename } }];
  });
}

function editValues(node: GraphNode, edit: PortEdit): GraphNode {
  if (edit.side !== "inputs" || node.values?.[edit.name] === undefined) return node;
  const { [edit.name]: moved, ...rest } = node.values;
  const values: Record<string, GraphValue> =
    edit.rename === null || moved === undefined ? rest : { ...rest, [edit.rename]: moved };
  const { values: _old, ...bare } = node;
  return Object.keys(values).length === 0 ? bare : { ...bare, values };
}

function mapScope(
  scope: { nodes: readonly GraphNode[]; edges: readonly GraphEdge[] },
  id: GroupId,
  edit: PortEdit,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const instances = new Set<string>(
    scope.nodes.filter((node) => usesGroup(node, id)).map((n) => n.id),
  );
  const end = edit.side === "inputs" ? "to" : "from";
  return {
    nodes: scope.nodes.map((node) => (instances.has(node.id) ? editValues(node, edit) : node)),
    edges: editEdges(scope.edges, (node) => instances.has(node), edit, end),
  };
}

function applyPortEdit(graph: Graph, id: GroupId, edit: PortEdit): Graph {
  const innerNode = edit.side === "inputs" ? "groupInput" : "groupOutput";
  const innerEnd = edit.side === "inputs" ? "from" : "to";
  const top = mapScope(graph, id, edit);
  return {
    ...graph,
    nodes: top.nodes,
    edges: top.edges,
    groups: (graph.groups ?? []).map((group) => {
      const mapped = mapScope(group, id, edit);
      if (group.id !== id) return { ...group, nodes: mapped.nodes, edges: mapped.edges };
      const inner = new Set<string>(
        group.nodes.filter((node) => node.type === innerNode).map((n) => n.id),
      );
      return {
        ...group,
        nodes: mapped.nodes,
        edges: editEdges(mapped.edges, (node) => inner.has(node), edit, innerEnd),
      };
    }),
  };
}

function withGroup(graph: Graph, id: GroupId, change: (group: GraphGroup) => GraphGroup): Graph {
  return {
    ...graph,
    groups: (graph.groups ?? []).map((group) => (group.id === id ? change(group) : group)),
  };
}

export function renameGroupPort(
  graph: Graph,
  id: GroupId,
  side: PortSide,
  index: number,
  name: string,
): Graph {
  const current = graph.groups?.find((group) => group.id === id)?.[side][index];
  if (!current || current.name === name) return graph;
  const renamed = withGroup(graph, id, (group) => ({
    ...group,
    [side]: group[side].map((port, at) => (at === index ? { ...port, name } : port)),
  }));
  return applyPortEdit(renamed, id, { side, name: current.name, rename: name });
}

export function removeGroupPort(graph: Graph, id: GroupId, side: PortSide, index: number): Graph {
  const current = graph.groups?.find((group) => group.id === id)?.[side][index];
  if (!current) return graph;
  const trimmed = withGroup(graph, id, (group) => ({
    ...group,
    [side]: group[side].filter((_, at) => at !== index),
  }));
  return applyPortEdit(trimmed, id, { side, name: current.name, rename: null });
}

export function setGroupInputDefault(
  graph: Graph,
  id: GroupId,
  index: number,
  value: number | string | undefined,
): Graph {
  return withGroup(graph, id, (group) => ({
    ...group,
    inputs: group.inputs.map((port, at) => {
      if (at !== index) return port;
      const { default: _old, ...bare } = port;
      return value === undefined ? bare : { ...bare, default: value };
    }),
  }));
}

export function renameGroup(graph: Graph, id: GroupId, name: string): Graph {
  return withGroup(graph, id, (group) => ({ ...group, name }));
}
