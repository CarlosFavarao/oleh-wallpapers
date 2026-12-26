import type {
  Graph,
  GraphEdge,
  GraphGroup,
  GraphNode,
  GroupId,
  GroupInputPort,
  GroupOutputPort,
  Manifest,
  NodeId,
  PortRef,
  PortType,
} from "@oleh-wallpapers/engine";
import { inputTypeOf, isPermanentNode, outputTypeOf, specOf, uniqueId } from "./graph-ops";
import { estimateHeight } from "./initial-view";
import { type PlacementBox, placeNode } from "./node-placement";
import { findGroup, type ScopedGraph } from "./node-spec";

const MAX_GROUP_INPUTS = 16;
const MAX_GROUP_OUTPUTS = 8;
const MAX_GROUP_NAME = 40;
const MAX_PORT_NAME = 32;
const RESERVED_INPUT_NAME = "group";
const MAX_GROUPS = 32;
const MAX_GROUP_DEPTH = 4;
const NODE_WIDTH = 184;
const FRAME_GAP = 80;
const LANE_OFFSET = 260;
const PLACEMENT_GAP = 16;
const SEARCH_MARGIN = 400;

function boundsOf(boxes: readonly PlacementBox[]): PlacementBox {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function grown(box: PlacementBox): PlacementBox {
  return {
    x: box.x - SEARCH_MARGIN,
    y: box.y - SEARCH_MARGIN,
    width: box.width + 2 * SEARCH_MARGIN,
    height: box.height + 2 * SEARCH_MARGIN,
  };
}

export type GroupCreation =
  | {
      readonly ok: true;
      readonly graph: Graph;
      readonly groupId: GroupId;
      readonly nodeId: NodeId;
    }
  | { readonly ok: false; readonly reason: string };

type Crossing = {
  readonly name: string;
  readonly type: PortType;
  readonly source: PortRef;
};

type Crossings = { readonly found: readonly Crossing[]; readonly nameOf: (ref: PortRef) => string };

function keyOf(ref: PortRef): string {
  return `${ref.node}\u0000${ref.port}`;
}

function portName(base: string, taken: ReadonlySet<string>): string {
  const clean = base.replace(/[^a-zA-Z0-9]/g, "") || "value";
  const start = /^[a-zA-Z]/.test(clean) ? clean : `v${clean}`;
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "" : String(n);
    const candidate = `${start.slice(0, MAX_PORT_NAME - suffix.length)}${suffix}`;
    if (!taken.has(candidate) && candidate !== RESERVED_INPUT_NAME) return candidate;
  }
}

export function newGroupName(groups: readonly GraphGroup[]): { id: GroupId; name: string } {
  const ids = new Set(groups.map((group) => group.id as string));
  const id = uniqueId("group", ids);
  const suffix = id === "group" ? "" : ` ${id.slice("group-".length)}`;
  return { id: id as unknown as GroupId, name: `Group${suffix}`.slice(0, MAX_GROUP_NAME) };
}

function crossings(
  edges: readonly GraphEdge[],
  portOf: (edge: GraphEdge) => string,
  typeOf: (edge: GraphEdge) => PortType | null,
): Crossings | string {
  const found: Crossing[] = [];
  const byKey = new Map<string, string>();
  const names = new Set<string>();
  for (const edge of edges) {
    const key = keyOf(edge.from);
    if (byKey.has(key)) continue;
    const type = typeOf(edge);
    if (type === null) return `The link at ${edge.from.node} has no known type.`;
    const name = portName(portOf(edge), names);
    names.add(name);
    found.push({ name, type, source: edge.from });
    byKey.set(key, name);
  }
  return { found, nameOf: (ref) => byKey.get(keyOf(ref)) ?? "" };
}

function placeAt(
  nodes: readonly GraphNode[],
  inside: ReadonlySet<string>,
  groupNode: GraphNode,
): GraphNode[] {
  const first = nodes.findIndex((node) => inside.has(node.id));
  const placed: GraphNode[] = [];
  nodes.forEach((node, index) => {
    if (index === first) placed.push(groupNode);
    if (!inside.has(node.id)) placed.push(node);
  });
  return placed;
}

function groupHeight(graph: Graph, group: GraphGroup, seen: ReadonlySet<string>): number {
  if (seen.has(group.id)) return 0;
  return 1 + nodesHeight(graph, group.nodes, new Set([...seen, group.id]));
}

function nodesHeight(graph: Graph, nodes: readonly GraphNode[], seen: ReadonlySet<string>): number {
  let tallest = 0;
  for (const node of nodes) {
    const used = node.type === "group" ? findGroup(graph, node.values?.group) : undefined;
    if (used) tallest = Math.max(tallest, groupHeight(graph, used, seen));
  }
  return tallest;
}

function groupLevel(graph: Graph, id: GroupId, seen: ReadonlySet<string>): number {
  const uses = (nodes: readonly GraphNode[]) =>
    nodes.some((node) => node.type === "group" && node.values?.group === id);
  let level = uses(graph.nodes) ? 1 : 0;
  for (const group of graph.groups ?? []) {
    if (group.id === id || seen.has(group.id) || !uses(group.nodes)) continue;
    level = Math.max(level, 1 + groupLevel(graph, group.id, new Set([...seen, id])));
  }
  return Math.max(level, 1);
}

function nestingTooDeep(graph: ScopedGraph, chosen: readonly GraphNode[]): boolean {
  const above = graph.owner ? groupLevel(graph, graph.owner.id, new Set()) : 0;
  return above + 1 + nodesHeight(graph, chosen, new Set()) > MAX_GROUP_DEPTH;
}

export function createGroup(
  graph: ScopedGraph,
  ids: ReadonlySet<string>,
  manifest: Manifest,
): GroupCreation {
  if (graph.graphVersion === 1) {
    return { ok: false, reason: "Groups need a scene graph. This graph is a version 1 graph." };
  }
  if ((graph.groups?.length ?? 0) >= MAX_GROUPS) {
    return { ok: false, reason: `A graph has at most ${MAX_GROUPS} groups.` };
  }
  const chosen = graph.nodes.filter((node) => ids.has(node.id));
  if (chosen.length < 2) return { ok: false, reason: "Select at least two nodes to group." };
  const blocked = chosen.find((node) => isPermanentNode(node.type));
  if (blocked) {
    return {
      ok: false,
      reason: `${specOf(blocked, graph).label} cannot go into a group. Deselect it first.`,
    };
  }
  if (nestingTooDeep(graph, chosen)) {
    return { ok: false, reason: `Groups nest at most ${MAX_GROUP_DEPTH} levels deep.` };
  }
  const inside = new Set(chosen.map((node) => node.id as string));
  const nodeOf = (id: string) => graph.nodes.find((node) => node.id === id);
  const entering = graph.edges.filter(
    (edge) => !inside.has(edge.from.node) && inside.has(edge.to.node),
  );
  const leaving = graph.edges.filter(
    (edge) => inside.has(edge.from.node) && !inside.has(edge.to.node),
  );

  const incoming = crossings(
    entering,
    (edge) => edge.to.port,
    (edge) => {
      const target = nodeOf(edge.to.node);
      return target ? inputTypeOf(graph, target, edge.to.port) : null;
    },
  );
  if (typeof incoming === "string") return { ok: false, reason: incoming };
  const outgoing = crossings(
    leaving,
    (edge) => edge.from.port,
    (edge) => {
      const source = nodeOf(edge.from.node);
      return source ? outputTypeOf(graph, source, edge.from.port, manifest) : null;
    },
  );
  if (typeof outgoing === "string") return { ok: false, reason: outgoing };
  if (outgoing.found.length === 0) {
    return {
      ok: false,
      reason: "A group needs an output. Select nodes that feed something outside the selection.",
    };
  }
  if (incoming.found.length > MAX_GROUP_INPUTS) {
    return { ok: false, reason: `A group takes at most ${MAX_GROUP_INPUTS} inputs.` };
  }
  if (outgoing.found.length > MAX_GROUP_OUTPUTS) {
    return { ok: false, reason: `A group gives at most ${MAX_GROUP_OUTPUTS} outputs.` };
  }

  const left = Math.min(...chosen.map((node) => node.position.x));
  const right = Math.max(...chosen.map((node) => node.position.x)) + NODE_WIDTH;
  const top = Math.min(...chosen.map((node) => node.position.y));
  const inputId = uniqueId("groupInput", inside);
  const outputId = uniqueId("groupOutput", inside);
  const { id: groupId, name } = newGroupName(graph.groups ?? []);
  const remaining = graph.nodes.filter((node) => !inside.has(node.id));
  const nodeId = uniqueId(groupId, new Set(remaining.map((node) => node.id as string)));

  const definition: GraphGroup = {
    id: groupId,
    name,
    inputs: incoming.found.map(
      (crossing): GroupInputPort => ({ name: crossing.name, type: crossing.type }),
    ),
    outputs: outgoing.found.map(
      (crossing): GroupOutputPort => ({ name: crossing.name, type: crossing.type }),
    ),
    nodes: [
      { id: inputId, type: "groupInput", position: { x: left - LANE_OFFSET, y: top } },
      ...chosen,
      { id: outputId, type: "groupOutput", position: { x: right + FRAME_GAP, y: top } },
    ],
    edges: [
      ...graph.edges.filter((edge) => inside.has(edge.from.node) && inside.has(edge.to.node)),
      ...entering.map((edge) => ({
        from: { node: inputId, port: incoming.nameOf(edge.from) },
        to: edge.to,
      })),
      ...outgoing.found.map((crossing) => ({
        from: crossing.source,
        to: { node: outputId, port: crossing.name },
      })),
    ],
  };

  const withGroup: ScopedGraph = { ...graph, groups: [...(graph.groups ?? []), definition] };
  const boxOf = (node: GraphNode): PlacementBox => ({
    x: node.position.x,
    y: node.position.y,
    width: NODE_WIDTH,
    height: estimateHeight(specOf(node, withGroup)),
  });
  const groupProbe: GraphNode = {
    id: nodeId,
    type: "group",
    position: { x: left, y: top },
    values: { group: groupId },
  };
  const selectionBounds = boundsOf(chosen.map(boxOf));
  const taken = remaining.map(boxOf);
  const groupNode: GraphNode = {
    ...groupProbe,
    position: placeNode(
      {
        x: selectionBounds.x + selectionBounds.width / 2,
        y: selectionBounds.y + selectionBounds.height / 2,
      },
      { width: NODE_WIDTH, height: boxOf(groupProbe).height },
      taken,
      grown(boundsOf([...taken, selectionBounds])),
      PLACEMENT_GAP,
    ),
  };
  const wired = incoming.found.map((crossing) => ({
    from: crossing.source,
    to: { node: nodeId, port: crossing.name },
  }));
  const rewired = leaving.map((edge) => ({
    from: { node: nodeId, port: outgoing.nameOf(edge.from) },
    to: edge.to,
  }));
  const kept = graph.edges.filter(
    (edge) => !inside.has(edge.from.node) && !inside.has(edge.to.node),
  );
  const { owner: _owner, ...plain } = graph;

  return {
    ok: true,
    groupId,
    nodeId,
    graph: {
      ...plain,
      groups: [...(graph.groups ?? []), definition],
      nodes: placeAt(graph.nodes, inside, groupNode),
      edges: [...kept, ...wired, ...rewired],
    },
  };
}
