import { type LibraryEntry, newWallpaperId } from "@oleh-wallpapers/ui/library-store";
import cellCode from "@oleh-wallpapers/wallpapers/templates/cell/main.js?raw";
import cellManifest from "@oleh-wallpapers/wallpapers/templates/cell/manifest.json";
import gridCode from "@oleh-wallpapers/wallpapers/templates/grid/main.js?raw";
import gridManifest from "@oleh-wallpapers/wallpapers/templates/grid/manifest.json";
import nodesGraph from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import nodesCode from "@oleh-wallpapers/wallpapers/templates/nodes/main.js?raw";
import nodesManifest from "@oleh-wallpapers/wallpapers/templates/nodes/manifest.json";
import sceneGraph from "@oleh-wallpapers/wallpapers/templates/scene/graph.json";
import sceneCode from "@oleh-wallpapers/wallpapers/templates/scene/main.js?raw";
import sceneManifest from "@oleh-wallpapers/wallpapers/templates/scene/manifest.json";
import { bundledPackage } from "./bundled-wallpapers";

export type TemplateKind = "nodes" | "scene" | "cell" | "grid";

const TEMPLATES: Record<
  TemplateKind,
  { manifest: Record<string, unknown>; code: string; graph?: unknown }
> = {
  nodes: { manifest: nodesManifest, code: nodesCode, graph: nodesGraph },
  scene: { manifest: sceneManifest, code: sceneCode, graph: sceneGraph },
  cell: { manifest: cellManifest, code: cellCode },
  grid: { manifest: gridManifest, code: gridCode },
};

function untitledId(number: number): string {
  return number === 1 ? "untitled" : `untitled-${number}`;
}

function untitledName(number: number): string {
  return number === 1 ? "Untitled" : `Untitled ${number}`;
}

function firstFreeNumber(taken: ReadonlySet<string>): number {
  let number = 1;
  while (taken.has(untitledId(number))) number += 1;
  return number;
}

export function newEntryFromTemplate(
  kind: TemplateKind,
  existing: readonly LibraryEntry[],
): LibraryEntry {
  const takenIds = new Set(existing.map((entry) => entry.pkg.manifest.id));
  const number = firstFreeNumber(takenIds);
  const template = TEMPLATES[kind];
  const pkg = bundledPackage(
    {
      ...template.manifest,
      id: untitledId(number),
      name: untitledName(number),
    },
    template.code,
    template.graph,
  );
  return { id: newWallpaperId(), origin: "user", updatedAt: Date.now(), pkg };
}
