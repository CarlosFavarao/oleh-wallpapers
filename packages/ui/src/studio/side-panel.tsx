import type { Graph, GraphError, Manifest, Sprite } from "@oleh-wallpapers/engine";
import { forwardRef, type ReactNode, useState } from "react";
import { CodeEditor, type EditorMarker, ManifestEditor, type ManifestParse } from "../code-editor";
import { NodeEditor } from "../node-editor";
import { type ParamInput, type ParamInputs, ParamsPanel } from "../params-panel";
import { Button, type TabItem, Tabs } from "../primitives";
import { SpritesPanel } from "../sprites";
import { NoticeList, type PlaygroundNotice } from "./notice-list";
import styles from "./side-panel.module.css";
import { UndoBar } from "./undo-bar";

export type EditorTab = "nodes" | "code" | "sprites" | "manifest";

export type NodeWallpaper = {
  graph: Graph;
  errors: readonly GraphError[];
  session: number;
  onGraphChange: (graph: Graph) => void;
  onConvert: () => void;
};

export type SidePanelProps = {
  session: number;
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  code: string;
  onCodeChange: (code: string) => void;
  nodes: NodeWallpaper | null;
  sprites: readonly Sprite[];
  onSpritesChange: (sprites: readonly Sprite[]) => void;
  spritesOtherBytes: number;
  manifest: Manifest;
  manifestText: string;
  onManifestChange: (text: string, parsed: ManifestParse) => void;
  markers: readonly EditorMarker[];
  revealLine: { line: number; nonce: number } | undefined;
  params: ParamInputs;
  onParamChange: (key: string, value: ParamInput) => void;
  onParamsReset: () => void;
  notices: readonly PlaygroundNotice[];
  convertUndo: { onUndo: () => void; onDismiss: (hadFocus: boolean) => void } | null;
  blocked: boolean;
  drawer: { open: boolean; onClose: () => void } | null;
};

function tabItems(props: SidePanelProps, stageParams: ReactNode): TabItem<EditorTab>[] {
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
                sprites={props.sprites}
                onChange={nodes.onGraphChange}
                footer={stageParams}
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
          {nodes ? (
            <div className={styles.generated}>
              <div className={styles.generatedBar}>
                <p className={styles.generatedText}>Generated from the node graph. Read only.</p>
                <Button onClick={nodes.onConvert}>Convert to code</Button>
              </div>
              <div className={styles.generatedEditor}>
                <CodeEditor
                  label="Generated wallpaper code"
                  value={props.code}
                  onChange={props.onCodeChange}
                  manifest={props.manifest}
                  markers={props.markers}
                  revealLine={props.revealLine}
                  readOnly
                />
              </div>
            </div>
          ) : (
            <CodeEditor
              label="Wallpaper code"
              value={props.code}
              onChange={props.onCodeChange}
              manifest={props.manifest}
              markers={props.markers}
              revealLine={props.revealLine}
            />
          )}
        </div>
      ),
    },
    {
      value: "sprites",
      label: "Sprites",
      panel: (
        <div className={styles.editor}>
          <SpritesPanel
            key={props.session}
            sprites={props.sprites}
            onChange={props.onSpritesChange}
            otherBytes={props.spritesOtherBytes}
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
  const [stored, setStored] = useState({ session: props.session, open: true });
  const paramsOpen = stored.session === props.session ? stored.open : true;
  const paramsInStage = props.tab === "nodes" && props.nodes !== null;
  const params = (
    <ParamsPanel
      disclosure={
        paramsInStage
          ? {
              open: paramsOpen,
              onOpenChange: (open) => setStored({ session: props.session, open }),
            }
          : undefined
      }
      params={props.manifest.params}
      values={props.params}
      onChange={props.onParamChange}
      onReset={props.onParamsReset}
    />
  );
  const items = tabItems(props, paramsInStage ? params : null);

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
      {props.convertUndo ? (
        <UndoBar
          message="Converted to code. The node graph is gone."
          onUndo={props.convertUndo.onUndo}
          onDismiss={props.convertUndo.onDismiss}
        />
      ) : null}
      <div className={styles.tabs}>
        <Tabs label="Source" value={props.tab} onChange={props.onTabChange} items={items} />
      </div>
      {paramsInStage ? null : <div className={styles.params}>{params}</div>}
    </aside>
  );
});
