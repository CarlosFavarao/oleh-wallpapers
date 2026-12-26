import type { Manifest } from "../manifest/manifest";
import { findInput, findOutput, outputType, type PortType } from "./catalog";
import type { GraphGroup, GraphNode } from "./graph";

export type InputPort = { readonly type: PortType; readonly perFrame: boolean };
export type OutputPort = { readonly type: PortType | null };

export type PortLookup = {
  readonly known: (node: GraphNode) => boolean;
  readonly input: (node: GraphNode, port: string) => InputPort | undefined;
  readonly output: (node: GraphNode, port: string) => OutputPort | undefined;
};

export type GroupTable = ReadonlyMap<string, GraphGroup>;

export function referencedGroup(node: GraphNode, groups: GroupTable): GraphGroup | undefined {
  const id = node.values?.group;
  return node.type === "group" && typeof id === "string" ? groups.get(id) : undefined;
}

export function portLookup(
  groups: GroupTable,
  owner: GraphGroup | null,
  manifest: Manifest,
): PortLookup {
  return {
    known: (node) => node.type !== "group" || referencedGroup(node, groups) !== undefined,
    input(node, port) {
      if (node.type === "group" || node.type === "groupOutput") {
        const ports =
          node.type === "group" ? referencedGroup(node, groups)?.inputs : owner?.outputs;
        const found = ports?.find((candidate) => candidate.name === port);
        return found && { type: found.type, perFrame: false };
      }
      return findInput(node.type, port);
    },
    output(node, port) {
      if (node.type === "group" || node.type === "groupInput") {
        const ports =
          node.type === "group" ? referencedGroup(node, groups)?.outputs : owner?.inputs;
        const found = ports?.find((candidate) => candidate.name === port);
        return found && { type: found.type };
      }
      return findOutput(node.type, port) && { type: outputType(node, port, manifest) };
    },
  };
}
