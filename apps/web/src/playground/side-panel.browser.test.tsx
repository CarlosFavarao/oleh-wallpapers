import { type Graph, parseGraph, parseManifest } from "@oleh-wallpapers/engine";
import { defaultTheme, ThemeProvider } from "@oleh-wallpapers/ui";
import nodesGraphJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import nodesManifestJson from "@oleh-wallpapers/wallpapers/templates/nodes/manifest.json";
import { render, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { type EditorTab, SidePanel } from "./side-panel";

function parsedGraph(): Graph {
  const result = parseGraph(nodesGraphJson);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

function parsedManifest() {
  const result = parseManifest(nodesManifestJson);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

function panelTree({ drawer, tab, session }: PanelOptions) {
  return (
    <ThemeProvider theme={defaultTheme}>
      <div style={{ display: "grid", width: "100vw", height: "100vh" }}>
        <SidePanel
          session={session}
          tab={tab}
          onTabChange={vi.fn()}
          code=""
          onCodeChange={vi.fn()}
          nodes={{
            graph: parsedGraph(),
            errors: [],
            session,
            onGraphChange: vi.fn(),
            onConvert: vi.fn(),
          }}
          sprites={[]}
          onSpritesChange={vi.fn()}
          spritesOtherBytes={0}
          manifest={parsedManifest()}
          manifestText=""
          onManifestChange={vi.fn()}
          markers={[]}
          revealLine={undefined}
          params={{}}
          onParamChange={vi.fn()}
          onParamsReset={vi.fn()}
          notices={[]}
          convertUndo={null}
          blocked={false}
          drawer={drawer ? { open: true, onClose: vi.fn() } : null}
        />
      </div>
    </ThemeProvider>
  );
}

type PanelOptions = { drawer: boolean; tab: EditorTab; session: number };

function mountPanel(options: Partial<PanelOptions> = {}) {
  const base: PanelOptions = { drawer: false, tab: "nodes", session: 1, ...options };
  const view = render(panelTree(base));
  return {
    update: (next: Partial<PanelOptions>) => view.rerender(panelTree({ ...base, ...next })),
  };
}

function element<T extends HTMLElement = HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
}

it.each([
  { width: 1280, height: 720, drawer: false },
  { width: 900, height: 800, drawer: true },
])(
  "gives the node stage most of the panel at $width x $height",
  async ({ width, height, drawer }) => {
    await page.viewport(width, height);
    mountPanel({ drawer });
    await waitFor(() => element('[data-part="node-editor"][data-state="ready"]'), {
      timeout: 10_000,
    });
    const stage = element('[data-part="node-editor"] > [tabindex="-1"]').getBoundingClientRect();
    const editor = element('[data-part="node-editor"]').getBoundingClientRect();
    expect(stage.height).toBeGreaterThanOrEqual(editor.height * 0.6 - 1);
    expect(stage.height).toBeGreaterThanOrEqual(height * 0.5);
  },
);

function summary(): HTMLElement {
  return element("details > summary");
}

it("collapses Parameters from the keyboard and keeps focus on the summary", async () => {
  await page.viewport(1280, 720);
  mountPanel();
  await waitFor(() => element('[data-part="node-editor"][data-state="ready"]'), {
    timeout: 10_000,
  });
  const details = element<HTMLDetailsElement>("details");
  expect(details.open).toBe(true);

  summary().focus();
  expect(document.activeElement).toBe(summary());
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(details.open).toBe(false));
  expect(document.activeElement).toBe(summary());

  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(details.open).toBe(true));
  expect(document.activeElement).toBe(summary());
});

it("keeps Parameters collapsed across tab switches and opens it again in a new session", async () => {
  await page.viewport(1280, 720);
  const { update } = mountPanel();
  await waitFor(() => element('[data-part="node-editor"][data-state="ready"]'), {
    timeout: 10_000,
  });
  await userEvent.click(summary());
  await waitFor(() => expect(element<HTMLDetailsElement>("details").open).toBe(false));

  update({ tab: "manifest" });
  expect(document.querySelector("details")).toBeNull();
  update({ tab: "nodes" });
  await waitFor(() => expect(element<HTMLDetailsElement>("details").open).toBe(false));

  update({ session: 2 });
  await waitFor(() => expect(element<HTMLDetailsElement>("details").open).toBe(true));
});

it("keeps the stage the same size when a node is selected or Parameters collapses", async () => {
  await page.viewport(1280, 720);
  mountPanel();
  await waitFor(() => element('[data-part="node-editor"][data-state="ready"]'), {
    timeout: 10_000,
  });
  const stageHeight = () =>
    element('[data-part="node-editor"] > [tabindex="-1"]').getBoundingClientRect().height;
  const before = stageHeight();

  await userEvent.click(element('.react-flow__node[data-id="level"]'));
  await waitFor(() => expect(element('[data-part="properties-title"]')).toBeTruthy());
  expect(stageHeight()).toBe(before);

  await userEvent.click(summary());
  await waitFor(() => expect(element<HTMLDetailsElement>("details").open).toBe(false));
  expect(stageHeight()).toBe(before);
});

it("draws a chevron on the Parameters summary that turns when it opens or closes", async () => {
  await page.viewport(1280, 720);
  mountPanel();
  await waitFor(() => element('[data-part="node-editor"][data-state="ready"]'), {
    timeout: 10_000,
  });
  const chevron = () => getComputedStyle(summary(), "::before").transform;
  const open = chevron();
  expect(summary().getBoundingClientRect().height).toBeGreaterThanOrEqual(32);

  await userEvent.click(summary());
  await waitFor(() => expect(element<HTMLDetailsElement>("details").open).toBe(false));
  await waitFor(() => expect(chevron()).not.toBe(open));
});

it("shows the sprites panel in its tab for a node wallpaper", async () => {
  await page.viewport(1280, 720);
  const { update } = mountPanel();
  await waitFor(() => element('[data-part="node-editor"][data-state="ready"]'), {
    timeout: 10_000,
  });
  const tabs = Array.from(document.querySelectorAll('[role="tab"]')).map((tab) => tab.textContent);
  expect(tabs).toEqual(["Nodes", "Code", "Sprites", "Manifest"]);

  update({ tab: "sprites" });
  await waitFor(() => element('[data-part="sprites-panel"]'));
  expect(document.querySelector('[data-part="sprites-panel"] input[type="file"]')).not.toBeNull();
});
