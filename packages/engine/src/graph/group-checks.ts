import type { Graph, GraphError, GraphGroup, GraphNode } from "./graph";
import { type GroupTable, referencedGroup } from "./ports";
import { checkPortValue } from "./schema";

function nodeError(node: GraphNode, index: number, message: string): GraphError {
  return { node: node.id, port: null, path: `nodes.${index}`, message };
}

function checkPlacement(scope: Graph, owner: GraphGroup | null): GraphError[] {
  const errors: GraphError[] = [];
  const counts = { groupInput: 0, groupOutput: 0 };
  scope.nodes.forEach((node, index) => {
    if (owner === null && (node.type === "groupInput" || node.type === "groupOutput")) {
      errors.push(nodeError(node, index, `${node.type} only exists inside a group`));
    }
    if (owner !== null && (node.type === "output" || node.type === "scene")) {
      errors.push(nodeError(node, index, `${node.type} cannot be used inside a group`));
    }
    if (owner !== null && (node.type === "groupInput" || node.type === "groupOutput")) {
      counts[node.type] += 1;
      if (counts[node.type] > 1) {
        errors.push(nodeError(node, index, `is a second ${node.type}; a group has exactly one`));
      }
    }
  });
  if (owner === null) return errors;
  for (const type of ["groupInput", "groupOutput"] as const) {
    if (counts[type] === 0) {
      errors.push({ node: null, port: null, path: "nodes", message: `needs a ${type} node` });
    }
  }
  return errors;
}

function checkInstanceValues(scope: Graph, groups: GroupTable): GraphError[] {
  return scope.nodes.flatMap((node, index) => {
    const group = referencedGroup(node, groups);
    if (!group) return [];
    return Object.entries(node.values ?? {}).flatMap(([key, value]) => {
      if (key === "group") return [];
      const path = `nodes.${index}.values.${key}`;
      const input = group.inputs.find((candidate) => candidate.name === key);
      const message = input
        ? checkPortValue(input.type, value)
        : `is not an input of the group "${group.id}"`;
      return message ? [{ node: node.id, port: key, path, message }] : [];
    });
  });
}

export function checkGroupScope(
  scope: Graph,
  owner: GraphGroup | null,
  groups: GroupTable,
): GraphError[] {
  return [...checkPlacement(scope, owner), ...checkInstanceValues(scope, groups)];
}
