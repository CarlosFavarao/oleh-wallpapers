import {
  type Graph,
  type GraphNode,
  type GroupId,
  graphRates,
  type NodeId,
  type Sprite,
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
  useNodesInitialized,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../primitives";
import { buildEdges, buildNodes, edgeId, type FlowNode } from "./flow-model";
import {
  addNode,
  canConnect,
  connect,
  isPermanentNode,
  isSinkNode,
  moveNodes,
  removeEdges,
  removeNodes,
  specOf,
} from "./graph-ops";
import { createGroup } from "./group-ops";
import type { EditGroups } from "./group-ports";
import {
  estimateHeight,
  type FrameBox,
  initialFrame,
  isInView,
  MIN_ZOOM,
  SUBSET_ZOOM,
  type View,
} from "./initial-view";
import styles from "./layout.module.css";
import { findGroup, type ScopedGraph } from "./node-spec";
import { usableGroups as listUsableGroups } from "./scope";
import "./node-editor.css";
import { NodeCard } from "./node-card";
import { type PlacementBox, placeNode } from "./node-placement";
import { type NodeChoice, Palette } from "./palette";
import { Properties } from "./properties";
import type { NodeEditorProps } from "./props";
import { Trail, type TrailItem } from "./trail";

const NODE_TYPES = { oleh: NodeCard };
const KEEP_SCROLL = { preventScroll: true };
const MIN_TOP_PADDING = 72;
const TOOLBAR_OFFSET = 12;
const TOOLBAR_CLEARANCE = 16;
const PADDING_PX = { top: MIN_TOP_PADDING, right: 24, bottom: 24, left: 64 };
const NODE_WIDTH = 184;
const NODE_GAP = 16;

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

type WorkspaceProps = Pick<NodeEditorProps, "manifest" | "errors" | "footer"> & {
  readonly graph: ScopedGraph;
  readonly sprites: readonly Sprite[];
  readonly trail: readonly TrailItem[];
  readonly initialFocus: string | null;
  readonly restoreView: View | null;
  readonly canUndo: boolean;
  readonly commit: (graph: Graph, message: string) => void;
  readonly commitGroups: EditGroups;
  readonly announce: (text: string) => void;
  readonly undo: () => void;
  readonly undoTarget: () => Graph | null;
  readonly onEnter: (via: NodeId, group: GroupId, view: View) => void;
  readonly onLeaveTo: (depth: number) => void;
};

export function Workspace({
  graph,
  manifest,
  errors,
  sprites,
  footer,
  trail,
  initialFocus,
  restoreView,
  canUndo,
  commit,
  commitGroups,
  announce,
  undo,
  undoTarget,
  onEnter,
  onLeaveTo,
}: WorkspaceProps) {
  const [nodes, setNodes] = useState<FlowNode[]>(() =>
    buildNodes(graph, manifest, errors, [], graphRates(graph)),
  );
  const [edges, setEdges] = useState<Edge[]>(() => buildEdges(graph, [], errors));
  const [paletteOpen, setPaletteOpen] = useState(false);
  const usableGroups = useMemo(
    () =>
      listUsableGroups(graph, graph.owner?.id).map((group) => ({ id: group.id, name: group.name })),
    [graph],
  );
  const selected = nodes.filter((node) => node.selected);
  const selectedNode =
    selected.length === 1
      ? (graph.nodes.find((node) => node.id === selected[0]?.id) ?? null)
      : null;
  const latest = useRef({ graph, manifest, nodes });
  latest.current = { graph, manifest, nodes };
  const pendingFocus = useRef<string | null>(initialFocus);
  const arriving = useRef(initialFocus !== null);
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
  const toolbar = useRef<HTMLDivElement>(null);
  const framePadding = () => ({
    ...PADDING_PX,
    top: Math.max(
      MIN_TOP_PADDING,
      (toolbar.current?.offsetHeight ?? 0) + TOOLBAR_OFFSET + TOOLBAR_CLEARANCE,
    ),
  });
  const fitPadding = () => {
    const { top, right, bottom, left } = framePadding();
    return {
      top: `${top}px` as const,
      right: `${right}px` as const,
      bottom: `${bottom}px` as const,
      left: `${left}px` as const,
    };
  };
  const undoAndRefocus = useCallback(() => {
    const active = document.activeElement;
    const focusedId =
      active instanceof HTMLElement
        ? active.closest(".react-flow__node")?.getAttribute("data-id")
        : null;
    const restored = undoTarget();
    if (focusedId && restored && !restored.nodes.some((node) => node.id === focusedId)) {
      stage.current?.focus(KEEP_SCROLL);
    }
    undo();
  }, [undo, undoTarget]);
  const frameView = useRef(async () => {});
  frameView.current = async () => {
    const element = stage.current;
    if (viewTouched.current || !nodesReady || !element) return;
    const { clientWidth: width, clientHeight: height } = element;
    if (width === 0 || height === 0) return;
    const nodes = flow.getNodes();
    const boxes: FrameBox[] = nodes.map((node) => ({
      id: node.id,
      isOutput: isSinkNode(node.data.node.type),
      x: node.position.x,
      y: node.position.y,
      width: node.measured?.width ?? NODE_WIDTH,
      height: node.measured?.height ?? estimateHeight(node.data.spec),
    }));
    const padding = framePadding();
    const smallestWholeZoom = graph.graphVersion === 2 ? SUBSET_ZOOM : MIN_ZOOM;
    const subset = initialFrame(boxes, { width, height }, padding, smallestWholeZoom);
    await flow.fitView(
      subset
        ? {
            padding: fitPadding(),
            nodes: subset.map((id) => ({ id })),
            minZoom: SUBSET_ZOOM,
            maxZoom: SUBSET_ZOOM,
          }
        : { padding: fitPadding() },
    );
  };

  const arriveView = useRef(async () => {});
  arriveView.current = async () => {
    if (restoreView) {
      await flow.setViewport(restoreView);
      viewTouched.current = true;
    } else {
      await frameView.current();
    }
    const element = stage.current;
    const arrival = initialFocus ? flow.getNode(initialFocus) : null;
    if (!element || !arrival || element.clientWidth === 0) return;
    const box = {
      x: arrival.position.x,
      y: arrival.position.y,
      width: arrival.measured?.width ?? NODE_WIDTH,
      height: arrival.measured?.height ?? estimateHeight(arrival.data.spec),
    };
    const view = flow.getViewport();
    const size = { width: element.clientWidth, height: element.clientHeight };
    if (isInView(box, view, size, framePadding())) return;
    viewTouched.current = true;
    await flow.setCenter(box.x + box.width / 2, box.y + box.height / 2, { zoom: view.zoom });
  };

  const framedOnce = useRef(false);
  useEffect(() => {
    if (!nodesReady || framedOnce.current) return;
    framedOnce.current = true;
    void arriveView.current();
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
      const built = buildNodes(graph, manifest, errors, previous, graphRates(graph));
      return focusId ? built.map((node) => ({ ...node, selected: node.id === focusId })) : built;
    });
    setEdges((previous) => buildEdges(graph, previous, errors));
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

  const enterNode = useCallback(
    (id: string) => {
      const node = latest.current.graph.nodes.find((item) => item.id === id);
      const group = findGroup(latest.current.graph, node?.values?.group);
      if (node?.type === "group" && group) onEnter(node.id, group.id, flow.getViewport());
    },
    [onEnter, flow],
  );

  const [refusal, setRefusal] = useState<{ text: string; selection: string } | null>(null);
  const selection = selected.map((node) => node.id).join("\u0000");
  const notice = refusal?.selection === selection ? refusal.text : null;

  const groupSelection = useCallback(() => {
    const ids = new Set(
      latest.current.nodes.filter((node) => node.selected).map((node) => node.id),
    );
    const result = createGroup(latest.current.graph, ids, latest.current.manifest);
    if (!result.ok) {
      setRefusal({ text: result.reason, selection: ids.size === 0 ? "" : [...ids].join("\u0000") });
      return;
    }
    pendingFocus.current = result.nodeId;
    commit(result.graph, `Grouped ${ids.size} nodes into ${result.nodeId}`);
  }, [commit]);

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
    const doomed = [...selectedNodes].filter((id) => {
      const type = current.nodes.find((node) => node.id === id)?.type;
      return type !== undefined && !isPermanentNode(type);
    });
    if (doomed.length === 0 && selectedEdges.length === 0) {
      if (selectedNodes.size > 0) announce("This node cannot be deleted");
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

  const addFromPalette = (choice: NodeChoice) => {
    const bounds = stage.current?.getBoundingClientRect();
    const left = bounds?.left ?? 0;
    const top = bounds?.top ?? 0;
    const width = bounds?.width ?? 0;
    const height = bounds?.height ?? 0;
    const center = screenToFlowPosition({ x: left + width / 2, y: top + height / 2 });
    const topLeft = screenToFlowPosition({
      x: left + PADDING_PX.left,
      y: top + framePadding().top,
    });
    const bottomRight = screenToFlowPosition({
      x: left + width - PADDING_PX.right,
      y: top + height - PADDING_PX.bottom,
    });
    const visible: PlacementBox = {
      x: topLeft.x,
      y: topLeft.y,
      width: bottomRight.x - topLeft.x,
      height: bottomRight.y - topLeft.y,
    };
    const taken: PlacementBox[] = latest.current.nodes.map((node) => ({
      x: node.position.x,
      y: node.position.y,
      width: node.measured?.width ?? NODE_WIDTH,
      height: node.measured?.height ?? estimateHeight(node.data.spec),
    }));
    const probe: GraphNode = {
      id: "probe" as NodeId,
      type: choice.type,
      position: center,
      ...(choice.group ? { values: { group: choice.group } } : {}),
    };
    const spec = specOf(probe, latest.current.graph);
    const position = placeNode(
      center,
      { width: NODE_WIDTH, height: estimateHeight(spec) },
      taken,
      visible,
      NODE_GAP,
    );
    const next = addNode(latest.current.graph, choice.type, position, {
      ...(choice.group ? { idBase: choice.group, values: probe.values } : {}),
    });
    const added = next.nodes.at(-1);
    pendingFocus.current = added?.id ?? null;
    setPaletteOpen(false);
    commit(next, `Added ${spec.label} node ${added?.id}`);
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
    if (event.key === "Escape" && trail.length > 0 && !paletteOpen) {
      event.preventDefault();
      onLeaveTo(trail.length - 1);
    }
    if (event.key === "Enter" && onCanvas && target instanceof HTMLElement) {
      const card = target.closest<HTMLElement>(".react-flow__node");
      if (card?.dataset.id) enterNode(card.dataset.id);
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undoAndRefocus();
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "g") {
      event.preventDefault();
      if (graph.graphVersion === 2) groupSelection();
    }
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
          if (target.matches(":focus-visible")) {
            if (arriving.current) arriving.current = false;
            else touchView();
          }
        }}
      >
        <div ref={toolbar} className={styles.toolbar}>
          <div className={styles.toolbarRow}>
            <Button ref={addButton} onClick={() => setPaletteOpen(true)}>
              Add node
            </Button>
            {graph.graphVersion === 2 ? (
              <Button disabled={selected.length < 2} onClick={groupSelection}>
                Group selection
              </Button>
            ) : null}
            <Button disabled={!canUndo} onClick={undoAndRefocus}>
              Undo
            </Button>
          </div>
          {trail.length > 0 ? <Trail items={trail} onGoTo={onLeaveTo} /> : null}
          {notice ? (
            <p data-part="editor-notice" role="status">
              {notice}
            </p>
          ) : null}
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
          panActivationKeyCode={null}
          edgesReconnectable={false}
          minZoom={MIN_ZOOM}
          {...(restoreView ? { defaultViewport: restoreView } : {})}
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
          onNodeDoubleClick={(_event, node) => enterNode(node.id)}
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
            fitViewOptions={{ padding: fitPadding() }}
            onZoomIn={touchView}
            onZoomOut={touchView}
            onFitView={touchView}
          />
        </ReactFlow>
        {paletteOpen ? (
          <Palette
            graphVersion={graph.graphVersion}
            groups={usableGroups}
            onAdd={addFromPalette}
            onClose={closePalette}
          />
        ) : null}
      </div>
      <div className={styles.lower}>
        <Properties
          key={selectedNode?.id ?? "none"}
          graph={graph}
          manifest={manifest}
          errors={errors}
          node={selectedNode}
          sprites={sprites}
          onEdit={commit}
          onEditGroups={commitGroups}
          onOpenGroup={enterNode}
          onDeleted={() => stage.current?.focus(KEEP_SCROLL)}
        />
        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
    </div>
  );
}
