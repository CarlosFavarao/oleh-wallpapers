import { type Graph, parseGraph, parseManifest } from "@oleh-wallpapers/engine";
import { defaultTheme, ThemeProvider } from "@oleh-wallpapers/ui";
import nodesGraphJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import nodesManifestJson from "@oleh-wallpapers/wallpapers/templates/nodes/manifest.json";
import { render, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { SidePanel } from "./side-panel";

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

function mountPanel(drawer: boolean) {
  const manifest = parsedManifest();
  render(
    <ThemeProvider theme={defaultTheme}>
      <div style={{ display: "grid", width: "100vw", height: "100vh" }}>
        <SidePanel
          tab="nodes"
          onTabChange={vi.fn()}
          code=""
          onCodeChange={vi.fn()}
          nodes={{
            graph: parsedGraph(),
            errors: [],
            session: 1,
            onGraphChange: vi.fn(),
            onConvert: vi.fn(),
          }}
          manifest={manifest}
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
    </ThemeProvider>,
  );
}

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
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
    mountPanel(drawer);
    await waitFor(() => element('[data-part="node-editor"][data-state="ready"]'), {
      timeout: 5000,
    });
    const stage = element('[data-part="node-editor"] > [tabindex="-1"]').getBoundingClientRect();
    const editor = element('[data-part="node-editor"]').getBoundingClientRect();
    expect(stage.height).toBeGreaterThanOrEqual(editor.height * 0.6 - 1);
    expect(stage.height).toBeGreaterThanOrEqual(height * 0.5);
  },
);

it("keeps the stage the same size when a node is selected", async () => {
  await page.viewport(1280, 720);
  mountPanel(false);
  await waitFor(() => element('[data-part="node-editor"][data-state="ready"]'), {
    timeout: 5000,
  });
  const stageHeight = () =>
    element('[data-part="node-editor"] > [tabindex="-1"]').getBoundingClientRect().height;
  const before = stageHeight();

  await userEvent.click(element('.react-flow__node[data-id="level"]'));
  await waitFor(() => expect(element('[data-part="properties-title"]')).toBeTruthy());
  expect(stageHeight()).toBe(before);
});
