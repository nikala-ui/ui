import {
  For,
  Show,
  children,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  splitProps,
  type JSX,
} from "solid-js";
import { createStore, produce } from "solid-js/store";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/components/ui/context-menu";
import { createClipboard } from "@/hooks/create-clipboard";
import {
  getGroupBox,
  type CreateNodeGraphReturn,
  type GraphConnection,
  type GraphEdge,
  type GraphGroup,
  type GraphNode,
  type NewNodeConnection,
  type NodePosition,
} from "@/hooks/create-node-graph";
import { createPanZoom } from "@/hooks/create-pan-zoom";
import { createElementSize } from "@/hooks/create-resize-observer";
import { cn } from "@/lib/cn";
import { parseNodes, serializeNodes } from "./clipboard.js";
import {
  DEFAULT_NODE_SIZE,
  DRAG_THRESHOLD,
  KEYBOARD_STEP,
  NodeEditorContext,
  getCompatibleTemplates,
  isEditable,
  type Bounds,
  type HandleRef,
  type MenuTarget,
  type NodeEditorContextValue,
  type NodeGeometry,
  type NodeHandleType,
  type NodeStatus,
  type NodeTemplate,
  type PickerRequest,
} from "./context.js";
import { EdgeLayer } from "./edges.js";
import { EditorMenuItems } from "./editor-menu.js";
import { GroupItem } from "./group.js";
import { NodePicker } from "./node-picker.js";
import { NodeItem } from "./node.js";
import { NoteContent } from "./note.js";

const FIT_PADDING = 48;
const NODE_GAP = 60;
const NOTE_TYPE = "note";

function toConnection(from: HandleRef, to: HandleRef): GraphConnection | undefined {
  if (from.type === to.type) return undefined;
  const [source, target] = from.type === "source" ? [from, to] : [to, from];
  return {
    source: source.nodeId,
    sourceHandle: source.handleId,
    target: target.nodeId,
    targetHandle: target.handleId,
  };
}

function readHandle(element: HTMLElement): HandleRef {
  return {
    nodeId: element.closest<HTMLElement>("[data-node-id]")!.dataset.nodeId!,
    type: element.dataset.handleType as NodeHandleType,
    handleId: element.dataset.handleId,
  };
}

export interface NodeEditorProps<T> extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "children"> {
  /** Graph state returned by createNodeGraph */
  graph: CreateNodeGraphReturn<T>;
  /**
   * Renders the content of a node, usually a NodeCard with NodeHandles. Nodes of the type
   * "note" are rendered by the editor and use data.label and data.color.
   */
  renderNode: (node: GraphNode<T>) => JSX.Element;
  /** Node types offered by the add menu and the canvas context menu */
  nodeTemplates?: NodeTemplate<T>[];
  /** Animates matching edges, e.g. while data flows through them */
  isEdgeActive?: (edge: GraphEdge) => boolean;
  /** Snaps dragged nodes to a grid of this size in pixels */
  snapToGrid?: number;
  /** Fits all nodes into view on first render. Defaults to true. */
  fitOnMount?: boolean;
  minZoom?: number;
  maxZoom?: number;
  /** Overlays such as NodeEditorControls and NodeEditorMinimap */
  children?: JSX.Element;
  class?: string;
}

/** A pan and zoom canvas for connecting draggable nodes. */
export function NodeEditor<T>(props: NodeEditorProps<T>) {
  const [local, rest] = splitProps(props, [
    "graph",
    "renderNode",
    "nodeTemplates",
    "isEdgeActive",
    "snapToGrid",
    "fitOnMount",
    "minZoom",
    "maxZoom",
    "children",
    "class",
  ]);

  let rootRef!: HTMLDivElement;
  const [surface, setSurface] = createSignal<HTMLDivElement>();
  const viewport = createElementSize(surface);
  const panZoom = createPanZoom({
    origin: "top-left",
    minScale: props.minZoom ?? 0.2,
    maxScale: props.maxZoom ?? 2,
  });

  const nodeElements = new Map<string, HTMLElement>();
  const [geometry, setGeometry] = createStore<Record<string, NodeGeometry | undefined>>({});
  const [connectingFrom, setConnectingFrom] = createSignal<HandleRef>();
  const [connectionPoint, setConnectionPoint] = createSignal<NodePosition>();
  const [detachedEdgeId, setDetachedEdgeId] = createSignal<string>();
  const [pickerRequest, setPickerRequest] = createSignal<PickerRequest>();

  const measureNode = (id: string) => {
    const element = nodeElements.get(id);
    if (!element?.isConnected) return;

    const scale = panZoom.scale();
    const nodeRect = element.getBoundingClientRect();
    const handles: Record<string, NodePosition> = {};
    for (const handle of element.querySelectorAll<HTMLElement>("[data-node-handle]")) {
      const rect = handle.getBoundingClientRect();
      handles[handle.dataset.nodeHandle!] = {
        x: (rect.left + rect.width / 2 - nodeRect.left) / scale,
        y: (rect.top + rect.height / 2 - nodeRect.top) / scale,
      };
    }
    setGeometry(
      produce((state) => {
        state[id] = { width: element.offsetWidth, height: element.offsetHeight, handles };
      })
    );
  };

  const registerNode = (id: string, element: HTMLElement) => {
    nodeElements.set(id, element);
    onCleanup(() => {
      nodeElements.delete(id);
      setGeometry(
        produce((state) => {
          delete state[id];
        })
      );
    });
  };

  const getSize = (id: string) => geometry[id];
  const collapsedGroups = createMemo(
    () => new Map(local.graph.groups().flatMap((group) => (group.collapsed ? [[group.id, group]] : [])))
  );
  const getCollapsedGroup = (nodeId: string) =>
    collapsedGroups().get(local.graph.getNode(nodeId)?.groupId ?? "");
  const getGroupBounds = (group: GraphGroup) =>
    getGroupBox(local.graph.getGroupNodes(group.id), Boolean(group.collapsed), getSize);

  /** Boxes of everything visible: single nodes and collapsed groups with their node IDs. */
  const visibleBoxes = () => [
    ...local.graph
      .nodes()
      .filter((node) => !getCollapsedGroup(node.id))
      .map((node) => {
        const { width, height } = geometry[node.id] ?? DEFAULT_NODE_SIZE;
        return { ids: [node.id], x: node.position.x, y: node.position.y, width, height };
      }),
    ...[...collapsedGroups().values()].map((group) => ({
      ids: local.graph.getGroupNodes(group.id).map((node) => node.id),
      ...getGroupBounds(group),
    })),
  ];

  const [renamingGroupId, setRenamingGroupId] = createSignal<string>();
  const [nodeStatus, setNodeStatus] = createStore<Record<string, NodeStatus | undefined>>({});

  const isGroupSelected = (groupId: string) =>
    local.graph.getGroupNodes(groupId).every((node) => local.graph.isNodeSelected(node.id));

  const getGroupHandles = (groupId: string, type: NodeHandleType): HandleRef[] => {
    const [inner, outer] = type === "target" ? (["target", "source"] as const) : (["source", "target"] as const);
    const nodes = local.graph.getGroupNodes(groupId);
    const ids = new Set(nodes.map((node) => node.id));
    const edges = local.graph.edges();
    const direction = type === "target" ? 1 : -1;

    return nodes
      .flatMap((node) =>
        Object.keys(geometry[node.id]?.handles ?? {})
          .filter((key) => key.startsWith(`${type}:`))
          .map((key) => {
            const handleId = key.slice(type.length + 1) || undefined;
            const handleKey = type === "target" ? "targetHandle" : "sourceHandle";
            return {
              handle: { nodeId: node.id, type, handleId },
              x: node.position.x * direction,
              /* The first and last nodes of a group have no neighbor inside on that side. */
              isInner: edges.some((edge) => edge[inner] === node.id && ids.has(edge[outer])),
              isUsed: edges.some((edge) => edge[inner] === node.id && edge[handleKey] === handleId),
            };
          })
      )
      .sort(
        (a, b) =>
          Number(a.isInner) - Number(b.isInner) || Number(a.isUsed) - Number(b.isUsed) || a.x - b.x
      )
      .map((item) => item.handle);
  };

  const isNote = (id: string) => local.graph.getNode(id)?.type === NOTE_TYPE;

  const getMovingPositions = () => {
    const nodes = local.graph.nodes();
    const ids = new Set(local.graph.selectedNodeIds());
    for (const note of nodes) {
      const area = geometry[note.id];
      if (!ids.has(note.id) || !area || !isNote(note.id)) continue;
      for (const box of visibleBoxes()) {
        const x = box.x + box.width / 2 - note.position.x;
        const y = box.y + box.height / 2 - note.position.y;
        const isSmaller = box.width * box.height < area.width * area.height;
        if (isSmaller && x > 0 && x < area.width && y > 0 && y < area.height) {
          box.ids.forEach((id) => ids.add(id));
        }
      }
    }
    return Object.fromEntries(
      nodes.filter((node) => ids.has(node.id)).map((node) => [node.id, { ...node.position }])
    );
  };

  const nodeBounds = createMemo<Bounds | undefined>(() => {
    const openGroups = local.graph.groups().filter((group) => !group.collapsed);
    const boxes: Bounds[] = [...visibleBoxes(), ...openGroups.map(getGroupBounds)];
    if (boxes.length === 0) return undefined;

    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const box of boxes) {
      left = Math.min(left, box.x);
      top = Math.min(top, box.y);
      right = Math.max(right, box.x + box.width);
      bottom = Math.max(bottom, box.y + box.height);
    }
    return { x: left, y: top, width: right - left, height: bottom - top };
  });

  const fitView = () => {
    const bounds = nodeBounds();
    if (!bounds || !viewport.width() || !viewport.height()) return panZoom.reset();

    panZoom.setScale(
      Math.min(
        viewport.width() / (bounds.width + FIT_PADDING * 2),
        viewport.height() / (bounds.height + FIT_PADDING * 2),
        1
      )
    );
    const scale = panZoom.scale();
    panZoom.panTo(
      viewport.width() / 2 - (bounds.x + bounds.width / 2) * scale,
      viewport.height() / 2 - (bounds.y + bounds.height / 2) * scale
    );
  };

  let hasFitted = props.fitOnMount === false;
  createEffect(() => {
    if (hasFitted || !viewport.width() || !viewport.height()) return;
    if (!local.graph.nodes().every((node) => geometry[node.id])) return;
    hasFitted = true;
    fitView();
  });

  const toCanvasPoint = (clientX: number, clientY: number): NodePosition => {
    const rect = surface()!.getBoundingClientRect();
    return {
      x: (clientX - rect.left - panZoom.x()) / panZoom.scale(),
      y: (clientY - rect.top - panZoom.y()) / panZoom.scale(),
    };
  };

  const addFromTemplate = (
    template: NodeTemplate<T>,
    point?: NodePosition,
    connection?: NewNodeConnection
  ) => {
    const scale = panZoom.scale();
    const position = point ?? {
      x: (viewport.width() / 2 - panZoom.x()) / scale - DEFAULT_NODE_SIZE.width / 2,
      y: (viewport.height() / 2 - panZoom.y()) / scale - DEFAULT_NODE_SIZE.height / 2,
    };
    let { x, y } = { x: Math.round(position.x), y: Math.round(position.y) };
    const isTaken = () =>
      local.graph
        .nodes()
        .some((node) => Math.abs(node.position.x - x) < 20 && Math.abs(node.position.y - y) < 20);
    while (isTaken()) {
      x += 24;
      y += 24;
    }

    const id = local.graph.addNode(
      { type: template.type, position: { x, y }, data: template.data },
      connection
    );
    local.graph.select({ nodes: [id] });
    return id;
  };

  const insertFromTemplate = (template: NodeTemplate<T>, edgeId: string, point: NodePosition) => {
    const graph = local.graph;
    const edge = graph.edges().find((item) => item.id === edgeId);
    const source = edge && graph.getNode(edge.source);
    const target = edge && graph.getNode(edge.target);
    if (!edge || !source || !target) return;

    const position = {
      x: Math.round(point.x - DEFAULT_NODE_SIZE.width / 2),
      y: Math.round(point.y - DEFAULT_NODE_SIZE.height / 2),
    };
    const start = source.position.x + (geometry[source.id] ?? DEFAULT_NODE_SIZE).width;
    const missingSpace = DEFAULT_NODE_SIZE.width + NODE_GAP * 2 - (target.position.x - start);

    if (target.position.x > start && missingSpace > 0) {
      position.x = Math.round(start + NODE_GAP);
      const downstream = new Set([edge.target]);
      for (const id of downstream) {
        for (const next of graph.edges()) {
          if (next.source === id && next.target !== edge.source) downstream.add(next.target);
        }
      }
      const positions: Record<string, NodePosition> = {};
      for (const id of downstream) {
        const node = graph.getNode(id);
        if (node && node.position.x > start) {
          positions[id] = { x: Math.round(node.position.x + missingSpace), y: node.position.y };
        }
      }
      graph.moveNodes(positions, { transient: true });
    }

    const id = graph.insertNode(
      edgeId,
      { type: template.type, position, data: template.data },
      { input: template.input || undefined, output: template.output || undefined }
    );
    if (id) graph.select({ nodes: [id] });
    else graph.rollback();
  };

  const [isMenuOpen, setIsMenuOpen] = createSignal(false);
  const [menuTarget, setMenuTarget] = createSignal<MenuTarget>();

  const updateMenuTarget = (event: MouseEvent) => {
    const element = event.target as Element;
    const nodeId = element.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
    const edgeElement = element.closest<HTMLElement>("[data-edge-id], [data-edge-actions]");
    const edgeId = edgeElement?.dataset.edgeId ?? edgeElement?.dataset.edgeActions;
    const groupId = element.closest<HTMLElement>("[data-group-id]")?.dataset.groupId;
    setMenuTarget({
      type: nodeId ? "node" : edgeId ? "edge" : groupId ? "group" : "canvas",
      id: nodeId ?? edgeId ?? groupId,
      point: toCanvasPoint(event.clientX, event.clientY),
    });
  };

  /* Menu actions apply to the selection, so the clicked item has to be part of it. */
  const handleMenuOpenChange = (isOpen: boolean) => {
    setIsMenuOpen(isOpen);
    const target = menuTarget();
    if (!isOpen || !target?.id) return;
    cancelConnection();
    if (target.type === "edge") local.graph.select({ edges: [target.id] });
    else if (target.type === "group") {
      if (isGroupSelected(target.id)) return;
      local.graph.select({ nodes: local.graph.getGroupNodes(target.id).map((node) => node.id) });
    }
    else if (!local.graph.isNodeSelected(target.id)) local.graph.select({ nodes: [target.id] });
  };

  const restoreFocus = (event: Event) => {
    event.preventDefault();
    if (pickerRequest()) return;
    if (renamingGroupId()) {
      const input = rootRef.querySelector<HTMLInputElement>("[data-group-name]");
      input?.focus({ preventScroll: true });
      input?.select();
      return;
    }
    const element = nodeElements.get(menuTarget()?.id ?? "") ?? rootRef;
    element.focus({ preventScroll: true });
  };

  const cancelConnection = () => {
    setConnectingFrom(undefined);
    setConnectionPoint(undefined);
    setDetachedEdgeId(undefined);
    setPickerRequest(undefined);
  };

  const canConnectTo = (to: HandleRef) => {
    const from = connectingFrom();
    const connection = from && toConnection(from, to);
    return Boolean(connection && local.graph.canConnect(connection, detachedEdgeId()));
  };

  const finishConnection = (to?: HandleRef) => {
    const from = connectingFrom();
    const connection = from && to && toConnection(from, to);
    const edgeId = detachedEdgeId();
    cancelConnection();
    if (!connection) return;
    if (edgeId) local.graph.reconnect(edgeId, connection);
    else local.graph.connect(connection);
  };

  const dropConnection = (clientX: number, clientY: number) => {
    const from = connectingFrom();
    const element = document.elementFromPoint(clientX, clientY);
    if (!from || !element || !surface()?.contains(element)) return cancelConnection();

    const groupId = element.closest<HTMLElement>("[data-group-id][data-collapsed]")?.dataset.groupId;
    if (groupId) {
      const isOwnGroup = local.graph.getNode(from.nodeId)?.groupId === groupId;
      const type = from.type === "source" ? "target" : "source";
      return finishConnection(
        isOwnGroup ? undefined : getGroupHandles(groupId, type).find(canConnectTo)
      );
    }

    const handleElement = element.closest<HTMLElement>("[data-node-handle]");
    if (handleElement) return finishConnection(readHandle(handleElement));

    const nodeElement = element.closest<HTMLElement>("[data-node-id]");
    if (nodeElement && !isNote(nodeElement.dataset.nodeId!)) {
      const handles = [...nodeElement.querySelectorAll<HTMLElement>("[data-node-handle]")];
      return finishConnection(handles.map(readHandle).find(canConnectTo));
    }

    const edgeId = detachedEdgeId();
    if (edgeId) {
      cancelConnection();
      return local.graph.removeEdges([edgeId]);
    }

    if (getCompatibleTemplates(local.nodeTemplates ?? [], from).length === 0) {
      return cancelConnection();
    }
    const point = toCanvasPoint(clientX, clientY);
    setConnectionPoint(point);
    setPickerRequest({ from, point, anchor: { x: clientX, y: clientY } });
  };

  const tidyUp = () => {
    const ids = local.graph
      .nodes()
      .filter((node) => node.type !== NOTE_TYPE)
      .map((node) => node.id);
    local.graph.layout({ ids, getSize });
    fitView();
  };

  const groupSelection = () => {
    const ids = local.graph.selectedNodeIds();
    if (local.graph.groupNodes(ids, { getSize })) local.graph.select({ nodes: ids });
  };
  const ungroupSelection = () =>
    local.graph.ungroupNodes(local.graph.selectedNodeIds(), { getSize });
  const toggleGroup = (groupId: string) => {
    const group = local.graph.groups().find((item) => item.id === groupId);
    if (group) local.graph.setGroupCollapsed(groupId, !group.collapsed, { getSize });
  };

  const clipboard = createClipboard();
  let lastCopied: string | undefined;
  let pointer: NodePosition | undefined;

  const serializeSelection = () => {
    const ids = local.graph.selectedNodeIds();
    if (ids.length === 0) return undefined;
    lastCopied = serializeNodes(local.graph.copyNodes(ids));
    return lastCopied;
  };

  const pasteText = (text: string | undefined, point?: NodePosition) => {
    const nodes = text ? parseNodes(text) : undefined;
    if (!nodes) return false;
    local.graph.pasteNodes(nodes, point && { x: Math.round(point.x), y: Math.round(point.y) });
    return true;
  };

  const handleCopy = (event: ClipboardEvent) => {
    if (isEditable(event.target as Element)) return;
    const text = serializeSelection();
    if (!text) return;
    event.clipboardData?.setData("text/plain", text);
    event.preventDefault();
    if (event.type === "cut") local.graph.removeSelected();
  };

  const handlePaste = (event: ClipboardEvent) => {
    if (isEditable(event.target as Element)) return;
    if (pasteText(event.clipboardData?.getData("text/plain"), pointer)) event.preventDefault();
  };

  const pasteAt = async (point?: NodePosition) => {
    /* Reading the clipboard can be denied, so the last copy in this editor is the fallback. */
    const text = await navigator.clipboard?.readText().catch(() => undefined);
    if (!pasteText(text, point)) pasteText(lastCopied, point);
  };

  const toggleSelectionDisabled = () => {
    const ids = local.graph.selectedNodeIds();
    const isAnyEnabled = ids.some((id) => !local.graph.getNode(id)?.disabled);
    local.graph.setNodesDisabled(ids, isAnyEnabled);
  };

  const context: NodeEditorContextValue = {
    get graph() {
      return local.graph;
    },
    templates: () => local.nodeTemplates ?? [],
    addFromTemplate,
    isMenuOpen,
    panZoom,
    viewport,
    geometry,
    registerNode,
    measureNode,
    getMovingPositions,
    toCanvasPoint,
    nodeBounds,
    fitView,
    tidyUp,
    addNote: (point) =>
      addFromTemplate({ type: NOTE_TYPE, label: "Note", data: { label: "" } as T }, point),
    copySelection: () => {
      const text = serializeSelection();
      if (text) void clipboard.copy(text);
    },
    pasteAt,
    toggleSelectionDisabled,
    snapToGrid: () => local.snapToGrid,
    getCollapsedGroup,
    getGroupBounds,
    isGroupSelected,
    getGroupHandles,
    groupSelection,
    ungroupSelection,
    toggleGroup,
    renamingGroupId,
    setRenamingGroupId,
    nodeStatus,
    setNodeStatus,
    connectingFrom,
    connectionPoint,
    detachedEdgeId,
    openPicker: setPickerRequest,
    insertFromTemplate,
    startConnection: (from, point, edgeId) => {
      setDetachedEdgeId(edgeId);
      setConnectionPoint(point);
      setConnectingFrom(from);
    },
    moveConnection: setConnectionPoint,
    finishConnection,
    canConnectTo,
    dropConnection,
    pickerRequest,
  };

  /* Shift+drag on the empty canvas selects the nodes inside a box. */
  const [selectionBox, setSelectionBox] = createSignal<Bounds>();
  let boxStart: { point: NodePosition; selected: string[] } | undefined;

  const updateSelectionBox = (event: PointerEvent) => {
    if (!boxStart) return;
    const { point: start, selected } = boxStart;
    const end = toCanvasPoint(event.clientX, event.clientY);
    const box = {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x),
      height: Math.abs(end.y - start.y),
    };
    setSelectionBox(box);

    const inside = visibleBoxes().filter(
      (item) =>
        item.x < box.x + box.width &&
        item.x + item.width > box.x &&
        item.y < box.y + box.height &&
        item.y + item.height > box.y
    );
    local.graph.select({ nodes: [...new Set([...selected, ...inside.flatMap((item) => item.ids)])] });
  };

  const endSelectionBox = () => {
    boxStart = undefined;
    setSelectionBox(undefined);
  };

  /* A click on the empty canvas clears the selection, a pan does not. */
  let pressPoint: NodePosition | undefined;
  const handleSurfacePointerDown = (event: PointerEvent) => {
    updateMenuTarget(event);
    pressPoint =
      event.button === 0 && event.target === surface()
        ? { x: event.clientX, y: event.clientY }
        : undefined;

    if (pressPoint && event.shiftKey) {
      boxStart = {
        point: toCanvasPoint(event.clientX, event.clientY),
        selected: local.graph.selectedNodeIds(),
      };
      surface()?.setPointerCapture(event.pointerId);
    }
  };
  const handleSurfacePointerMove = (event: PointerEvent) => {
    pointer = toCanvasPoint(event.clientX, event.clientY);
    updateSelectionBox(event);
  };
  const handleSurfacePointerUp = (event: PointerEvent) => {
    endSelectionBox();
    if (!pressPoint) return;
    const distance = Math.hypot(event.clientX - pressPoint.x, event.clientY - pressPoint.y);
    pressPoint = undefined;
    if (distance <= DRAG_THRESHOLD && !event.shiftKey) local.graph.clearSelection();
  };

  const moveSelectionBy = (dx: number, dy: number) => {
    const positions: Record<string, NodePosition> = {};
    for (const [id, position] of Object.entries(getMovingPositions())) {
      positions[id] = { x: position.x + dx, y: position.y + dy };
    }
    local.graph.moveNodes(positions, { transient: true });
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const target = event.target as Element;
    /* Portaled menus bubble through the component tree but are not part of the canvas. */
    if (!rootRef.contains(target) || isEditable(target)) return;

    const graph = local.graph;
    const key = event.key.toLowerCase();

    if (event.ctrlKey || event.metaKey) {
      if (key === "z") event.shiftKey ? graph.redo() : graph.undo();
      else if (key === "y") graph.redo();
      else if (key === "a") graph.selectAll();
      else if (key === "d") graph.duplicateNodes(graph.selectedNodeIds());
      else if (key === "g") event.shiftKey ? ungroupSelection() : groupSelection();
      else return;
      event.preventDefault();
      return;
    }

    if (key === "escape") {
      if (connectingFrom()) cancelConnection();
      else graph.clearSelection();
      return;
    }

    if (key === "d" && graph.selectedNodeIds().length > 0) {
      toggleSelectionDisabled();
      return;
    }

    if (key === "delete" || key === "backspace") {
      if (graph.selectedNodeIds().length + graph.selectedEdgeIds().length === 0) return;
      event.preventDefault();
      graph.removeSelected();
      rootRef.focus({ preventScroll: true });
      return;
    }

    const step = {
      arrowup: [0, -1],
      arrowdown: [0, 1],
      arrowleft: [-1, 0],
      arrowright: [1, 0],
    }[key];
    if (!step || target.closest("button") || graph.selectedNodeIds().length === 0) return;
    event.preventDefault();
    const size = local.snapToGrid ?? KEYBOARD_STEP;
    moveSelectionBy(step[0] * size, step[1] * size);
  };

  const handleKeyUp = (event: KeyboardEvent) => {
    if (event.key.startsWith("Arrow")) local.graph.commit();
  };

  return (
    <NodeEditorContext.Provider value={context}>
      <div
        ref={rootRef}
        role="application"
        aria-label="Node editor"
        tabindex={0}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onCopy={handleCopy}
        onCut={handleCopy}
        onPaste={handlePaste}
        class={cn(
          "relative isolate h-96 w-full overflow-hidden rounded-lg border border-border bg-background text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          local.class
        )}
        {...rest}
      >
        <ContextMenu onOpenChange={handleMenuOpenChange}>
          <ContextMenuTrigger
            ref={(element: HTMLDivElement) => {
              setSurface(element);
              panZoom.setContainerRef(element);
            }}
            onContextMenu={updateMenuTarget}
            onPointerDown={handleSurfacePointerDown}
            onPointerMove={handleSurfacePointerMove}
            onPointerUp={handleSurfacePointerUp}
            onPointerCancel={endSelectionBox}
            onPointerLeave={() => (pointer = undefined)}
            class={cn(
              "absolute inset-0 touch-none select-none overflow-hidden",
              panZoom.isPanning() ? "cursor-grabbing" : "cursor-grab"
            )}
            style={{
              "background-image": "radial-gradient(var(--border) 1.5px, transparent 1.5px)",
              "background-size": `${20 * panZoom.scale()}px ${20 * panZoom.scale()}px`,
              "background-position": `${panZoom.x()}px ${panZoom.y()}px`,
            }}
          >
            <div class="pointer-events-none absolute left-0 top-0 size-0" style={panZoom.transformStyle()}>
              <For each={local.graph.groups()}>{(group) => <GroupItem group={group} />}</For>
              <EdgeLayer isEdgeActive={local.isEdgeActive} />
              <For each={local.graph.nodes()}>
                {(node) => (
                  <NodeItem node={node}>
                    <Show when={node.type === NOTE_TYPE} fallback={local.renderNode(node)}>
                      <NoteContent data={node.data as { label?: string; color?: string }} />
                    </Show>
                  </NodeItem>
                )}
              </For>
              <Show when={selectionBox()}>
                {(box) => (
                  <div
                    data-selection-box=""
                    class="absolute z-20 rounded-sm border border-primary bg-primary/10"
                    style={{
                      left: `${box().x}px`,
                      top: `${box().y}px`,
                      width: `${box().width}px`,
                      height: `${box().height}px`,
                    }}
                  />
                )}
              </Show>
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent class="w-52" onCloseAutoFocus={restoreFocus}>
            <EditorMenuItems target={menuTarget()} />
          </ContextMenuContent>
        </ContextMenu>
        <NodePicker
          onClose={() => {
            cancelConnection();
            rootRef.focus({ preventScroll: true });
          }}
        />
        {local.children}
      </div>
    </NodeEditorContext.Provider>
  );
}
