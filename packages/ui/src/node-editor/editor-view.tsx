import {
  type Graph,
  NODE_CATALOG,
  type NodeId,
  type NodeSpec,
  type NodeType,
} from "@oleh-wallpapers/engine";
import {
  Background,
  BackgroundVariant,
  type Connection,
  Controls,
  type Edge,
  type EdgeChangeset,
  type NodeChangeset,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../primitives";
import { buildEdges, buildNodes, edgeId, type FlowNode } from "./flow-model";
import { addNode, canConnect, connect, moveNodes, removeEdges, removeNodes } from "./graph-ops";
import { estimateHeight, type FrameBox, initialFrame, MIN_ZOOM, SUBSET_ZOOM } from "./initial-view";
import styles from "./layout.module.css";
import "./node-editor.css";
import { NodeCard } from "./node-card";
import { Palette } from "./palette";
import { Properties } from "./properties";
import type { NodeEditorProps } from "./props";

const NODE_TYPES = { oleh: NodeCard };
const KEEP_SCROLL = { preventScroll: true };
const FIT_PADDING = {
  padding: { top: "72px", right: "24px", bottom: "24px", left: "64px" },
} as const;

const PADDING_PX = { top: 72, right: 24, bottom: 24, left: 64 };
const NODE_WIDTH = 184;
const NODE_GAP = 16;

function freePosition(
  existing: readonly FlowNode[],
  spec: NodeSpec,
  center: { x: number; y: number },
): { x: number; y: number } {
  const height = estimateHeight(spec);
  const position = { x: Math.round(center.x), y: Math.round(center.y - height / 2) };
  const boxes = existing.map((node) => ({
    x: node.position.x,
    y: node.position.y,
    width: node.measured?.width ?? NODE_WIDTH,
    height: node.measured?.height ?? estimateHeight(node.data.spec),
  }));
  for (let attempt = 0; attempt < boxes.length + 1; attempt++) {
    const hit = boxes.find(
      (box) =>
        position.x < box.x + box.width + NODE_GAP &&
        position.x + NODE_WIDTH + NODE_GAP > box.x &&
        position.y < box.y + box.height + NODE_GAP &&
        position.y + height + NODE_GAP > box.y,
    );
    if (!hit) break;
    position.y = Math.round(hit.y + hit.height + NODE_GAP);
  }
  return position;
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

function Workspace({ graph, manifest, errors, onChange, footer }: NodeEditorProps) {
  const [nodes, setNodes] = useState<FlowNode[]>(() => buildNodes(graph, manifest, errors, []));
  const [edges, setEdges] = useState<Edge[]>(() => buildEdges(graph, []));
  const [announcement, setAnnouncement] = useState({ text: "", count: 0 });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const selected = nodes.filter((node) => node.selected);
  const selectedNode =
    selected.length === 1
      ? (graph.nodes.find((node) => node.id === selected[0]?.id) ?? null)
      : null;
  const latest = useRef({ graph, manifest, nodes });
  latest.current = { graph, manifest, nodes };
  const pendingFocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const flow = useReactFlow<FlowNode>();
  const { screenToFlowPosition } = flow;
  const nodesReady = useNodesInitialized();
  const viewTouched = useRef(false);
  const touchView = useCallback(() => {
    viewTouched.current = true;
    pendingFocus.current = null;
  }, []);
  const frameView = useRef(() => {});
  frameView.current = () => {
    const element = stage.current;
    if (viewTouched.current || !nodesReady || !element) return;
    const { clientWidth: width, clientHeight: height } = element;
    if (width === 0 || height === 0) return;
    const nodes = flow.getNodes();
    const boxes: FrameBox[] = nodes.map((node) => ({
      id: node.id,
      isOutput: node.data.node.type === "output",
      x: node.position.x,
      y: node.position.y,
      width: node.measured?.width ?? NODE_WIDTH,
      height: node.measured?.height ?? estimateHeight(node.data.spec),
    }));
    const subset = initialFrame(boxes, { width, height }, PADDING_PX);
    void flow.fitView(
      subset
        ? {
            padding: FIT_PADDING.padding,
            nodes: subset.map((id) => ({ id })),
            minZoom: SUBSET_ZOOM,
            maxZoom: SUBSET_ZOOM,
          }
        : FIT_PADDING,
    );
  };

  const framedOnce = useRef(false);
  useEffect(() => {
    if (!nodesReady || framedOnce.current) return;
    framedOnce.current = true;
    frameView.current();
  }, [nodesReady]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => frameView.current());
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (pendingFocus.current && !graph.nodes.some((node) => node.id === pendingFocus.current)) {
      pendingFocus.current = null;
    }
    const focusId = pendingFocus.current;
    setNodes((previous) => {
      const built = buildNodes(graph, manifest, errors, previous);
      return focusId ? built.map((node) => ({ ...node, selected: node.id === focusId })) : built;
    });
    setEdges((previous) => buildEdges(graph, previous));
  }, [graph, manifest, errors]);

  useEffect(() => {
    const focusId = pendingFocus.current;
    if (!focusId) return;
    const element = stage.current?.querySelector<HTMLElement>(
      `.react-flow__node[data-id="${CSS.escape(focusId)}"]`,
    );
    if (!element) return;
    element.focus(KEEP_SCROLL);
    if (document.activeElement === element) pendingFocus.current = null;
  });

  const announce = useCallback((text: string) => {
    setAnnouncement((current) => ({ text, count: current.count + 1 }));
  }, []);

  const commit = useCallback(
    (next: Graph, message: string) => {
      onChange(next);
      announce(message);
    },
    [onChange, announce],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<FlowNode>) => {
      for (const removal of changes.getByType("remove")) changes.remove(removal);
      const kept = changes.toArray();
      const next = changes.applyTo(latest.current.nodes);
      setNodes(next);
      const settled = new Map<string, FlowNode["position"]>();
      for (const change of kept) {
        if (change.type !== "position" || change.dragging === true) continue;
        const node = next.find((item) => item.id === change.id);
        const stored = latest.current.graph.nodes.find((item) => item.id === change.id);
        if (!node || !stored) continue;
        if (node.position.x !== stored.position.x || node.position.y !== stored.position.y) {
          settled.set(change.id, node.position);
        }
      }
      if (settled.size > 0) {
        const [first] = settled.keys();
        const message = settled.size === 1 ? `Moved ${first}` : `Moved ${settled.size} nodes`;
        commit(moveNodes(latest.current.graph, settled), message);
      }
    },
    [commit],
  );

  const onEdgesChange = useCallback((changes: EdgeChangeset) => {
    for (const removal of changes.getByType("remove")) changes.remove(removal);
    setEdges((current) => changes.applyTo(current));
  }, []);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.sourceHandle || !connection.targetHandle) return;
      const from = { node: connection.source as NodeId, port: connection.sourceHandle };
      const to = { node: connection.target as NodeId, port: connection.targetHandle };
      commit(
        connect(latest.current.graph, from, to),
        `Connected ${from.node} ${from.port} to ${to.node} ${to.port}`,
      );
    },
    [commit],
  );

  const isValidConnection = useCallback((connection: Connection | Edge) => {
    if (!connection.sourceHandle || !connection.targetHandle) return false;
    return canConnect(
      latest.current.graph,
      latest.current.manifest,
      { node: connection.source as NodeId, port: connection.sourceHandle },
      { node: connection.target as NodeId, port: connection.targetHandle },
    );
  }, []);

  const deleteSelection = useCallback(() => {
    const { graph: current } = latest.current;
    const selectedNodes = new Set(
      latest.current.nodes.filter((node) => node.selected).map((node) => node.id),
    );
    const chosen = new Set(edges.filter((edge) => edge.selected).map((edge) => edge.id));
    const selectedEdges = current.edges.filter((edge) => chosen.has(edgeId(edge)));
    const doomed = [...selectedNodes].filter(
      (id) => current.nodes.find((node) => node.id === id)?.type !== "output",
    );
    if (doomed.length === 0 && selectedEdges.length === 0) {
      if (selectedNodes.size > 0) announce("The output node cannot be deleted");
      return;
    }
    stage.current?.focus(KEEP_SCROLL);
    const next = removeEdges(removeNodes(current, new Set(doomed)), selectedEdges);
    const parts = [
      doomed.length > 0 ? `${doomed.length} node${doomed.length === 1 ? "" : "s"}` : null,
      selectedEdges.length > 0
        ? `${selectedEdges.length} link${selectedEdges.length === 1 ? "" : "s"}`
        : null,
    ].filter(Boolean);
    commit(next, `Deleted ${parts.join(" and ")}`);
  }, [edges, commit, announce]);

  const addFromPalette = (type: NodeType) => {
    const bounds = stage.current?.getBoundingClientRect();
    const center = screenToFlowPosition({
      x: (bounds?.left ?? 0) + (bounds?.width ?? 0) / 2,
      y: (bounds?.top ?? 0) + (bounds?.height ?? 0) / 2,
    });
    const position = freePosition(latest.current.nodes, NODE_CATALOG[type], {
      x: center.x - NODE_WIDTH / 2,
      y: center.y,
    });
    const next = addNode(latest.current.graph, type, position);
    const added = next.nodes.at(-1);
    pendingFocus.current = added?.id ?? null;
    setPaletteOpen(false);
    commit(next, `Added ${NODE_CATALOG[type].label} node ${added?.id}`);
  };

  const focusStageUnlessInside = () => {
    const element = stage.current;
    if (element && !element.contains(document.activeElement)) element.focus(KEEP_SCROLL);
  };

  const closePalette = () => {
    setPaletteOpen(false);
    addButton.current?.focus(KEEP_SCROLL);
  };

  const onStageKey = useRef((_event: KeyboardEvent) => {});
  onStageKey.current = (event) => {
    if (isEditable(event.target)) return;
    const target = event.target;
    const onCanvas =
      target === stage.current ||
      (target instanceof HTMLElement && target.closest(".react-flow__node") !== null);
    if (onCanvas && (event.key === "Delete" || event.key === "Backspace")) deleteSelection();
    if (event.shiftKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "a") {
      event.preventDefault();
      setPaletteOpen(true);
    }
  };

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const listener = (event: KeyboardEvent) => onStageKey.current(event);
    element.addEventListener("keydown", listener);
    return () => element.removeEventListener("keydown", listener);
  }, []);

  return (
    <div ref={root} data-part="node-editor" data-state="ready" className={styles.root}>
      <div
        ref={stage}
        tabIndex={-1}
        className={styles.stage}
        onFocusCapture={(event) => {
          const target = event.target;
          if (!(target instanceof HTMLElement)) return;
          const node = target.closest<HTMLElement>(".react-flow__node");
          if (!node) return;
          if (node.dataset.id !== pendingFocus.current) pendingFocus.current = null;
          if (target.matches(":focus-visible")) touchView();
        }}
      >
        <div className={styles.addNode}>
          <Button ref={addButton} onClick={() => setPaletteOpen(true)}>
            Add node
          </Button>
        </div>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          isValidConnection={isValidConnection}
          deleteKeyCode={null}
          edgesReconnectable={false}
          minZoom={MIN_ZOOM}
          maxZoom={2}
          onMoveStart={(event) => {
            if (event) touchView();
          }}
          onNodeDragStart={touchView}
          edgesFocusable={false}
          attributionPosition="bottom-right"
          onPaneClick={() => {
            setPaletteOpen(false);
            stage.current?.focus(KEEP_SCROLL);
          }}
          onNodeClick={() => {
            pendingFocus.current = null;
            setPaletteOpen(false);
            focusStageUnlessInside();
          }}
          aria-label="Node graph"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={24}
            size={1.5}
            color="var(--color-line)"
          />
          <Controls
            showInteractive={false}
            fitViewOptions={FIT_PADDING}
            onZoomIn={touchView}
            onZoomOut={touchView}
            onFitView={touchView}
          />
        </ReactFlow>
        {paletteOpen ? <Palette onAdd={addFromPalette} onClose={closePalette} /> : null}
      </div>
      <div className={styles.lower}>
        <Properties
          key={selectedNode?.id ?? "none"}
          graph={graph}
          manifest={manifest}
          errors={errors}
          node={selectedNode}
          onEdit={commit}
          onDeleted={() => stage.current?.focus(KEEP_SCROLL)}
        />
        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
      <div className={styles.live} role="status" aria-live="polite">
        <span key={announcement.count}>{announcement.text}</span>
      </div>
    </div>
  );
}

export function EditorView(props: NodeEditorProps) {
  return (
    <ReactFlowProvider>
      <Workspace {...props} />
    </ReactFlowProvider>
  );
}
