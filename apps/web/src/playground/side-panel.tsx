import type { Graph, GraphError, Manifest } from "@oleh-wallpapers/engine";
import {
  Button,
  CodeEditor,
  type EditorMarker,
  ManifestEditor,
  type ManifestParse,
  NodeEditor,
  type ParamInput,
  type ParamInputs,
  ParamsPanel,
  type TabItem,
  Tabs,
} from "@oleh-wallpapers/ui";
import { forwardRef } from "react";
import { NoticeList, type PlaygroundNotice } from "./notice-list";
import styles from "./side-panel.module.css";

export type EditorTab = "nodes" | "code" | "manifest";

export type NodeWallpaper = {
  graph: Graph;
  errors: readonly GraphError[];
  session: number;
  onGraphChange: (graph: Graph) => void;
};

export type SidePanelProps = {
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  code: string;
  onCodeChange: (code: string) => void;
  nodes: NodeWallpaper | null;
  manifest: Manifest;
  manifestText: string;
  onManifestChange: (text: string, parsed: ManifestParse) => void;
  markers: readonly EditorMarker[];
  revealLine: { line: number; nonce: number } | undefined;
  params: ParamInputs;
  onParamChange: (key: string, value: ParamInput) => void;
  onParamsReset: () => void;
  notices: readonly PlaygroundNotice[];
  blocked: boolean;
  drawer: { open: boolean; onClose: () => void } | null;
};

function tabItems(props: SidePanelProps): TabItem<EditorTab>[] {
  const { nodes } = props;
  const nodesTab: TabItem<EditorTab>[] = nodes
    ? [
        {
          value: "nodes",
          label: "Nodes",
          panel: (
            <div className={styles.editor}>
              <NodeEditor
                key={nodes.session}
                graph={nodes.graph}
                manifest={props.manifest}
                errors={nodes.errors}
                onChange={nodes.onGraphChange}
              />
            </div>
          ),
        },
      ]
    : [];
  return [
    ...nodesTab,
    {
      value: "code",
      label: "Code",
      panel: (
        <div className={styles.editor}>
          <CodeEditor
            label={nodes ? "Generated wallpaper code" : "Wallpaper code"}
            value={props.code}
            onChange={props.onCodeChange}
            manifest={props.manifest}
            markers={props.markers}
            revealLine={props.revealLine}
            readOnly={nodes !== null}
          />
        </div>
      ),
    },
    {
      value: "manifest",
      label: "Manifest",
      panel: (
        <div className={styles.editor}>
          <ManifestEditor
            label="Wallpaper manifest"
            value={props.manifestText}
            onChange={props.onManifestChange}
          />
        </div>
      ),
    },
  ];
}

export const SidePanel = forwardRef<HTMLElement, SidePanelProps>(function SidePanel(props, ref) {
  const { drawer } = props;
  const hidden = drawer !== null && !drawer.open;
  const items = tabItems(props);

  return (
    <aside
      ref={ref}
      id="editor"
      tabIndex={-1}
      aria-label="Editor"
      data-part="side-panel"
      data-drawer={drawer !== null}
      data-wide={props.tab === "nodes"}
      data-open={drawer?.open ?? true}
      inert={hidden || props.blocked}
      className={styles.panel}
      onKeyDown={(event) => {
        if (event.key === "Escape" && drawer?.open && !event.defaultPrevented) drawer.onClose();
      }}
    >
      {drawer ? (
        <div className={styles.drawerBar}>
          <Button onClick={drawer.onClose}>Close</Button>
        </div>
      ) : null}
      <NoticeList notices={props.notices} />
      <div className={styles.tabs}>
        <Tabs label="Source" value={props.tab} onChange={props.onTabChange} items={items} />
      </div>
      <div className={styles.params}>
        <ParamsPanel
          params={props.manifest.params}
          values={props.params}
          onChange={props.onParamChange}
          onReset={props.onParamsReset}
        />
      </div>
    </aside>
  );
});
