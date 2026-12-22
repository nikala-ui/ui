import {
  For,
  Match,
  Show,
  Switch,
  children,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  splitProps,
  useContext,
  type Accessor,
  type Component,
  type JSX,
} from "solid-js";
import { createStore, produce } from "solid-js/store";
import { Dynamic } from "solid-js/web";
import {
  BoxSelect,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Focus,
  Group,
  Maximize2,
  Minimize2,
  MoveDiagonal2,
  Network,
  Pencil,
  Plus,
  Power,
  Redo2,
  StickyNote,
  Trash2,
  Undo2,
  Ungroup,
  Unlink,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-solid";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { Status, type StatusProps } from "@/components/ui/status";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  getGroupBox,
  type CreateNodeGraphReturn,
  type GraphConnection,
  type GraphEdge,
  type GraphGroup,
  type GraphNode,
  type NewNodeConnection,
  type NodeGraphValue,
  type NodePosition,
  type NodeSize,
} from "@/hooks/create-node-graph";
import { createClipboard } from "@/hooks/create-clipboard";
import { createHover } from "@/hooks/create-hover";
import { createPanZoom, type CreatePanZoomReturn } from "@/hooks/create-pan-zoom";
import { createElementSize, createResizeObserver } from "@/hooks/create-resize-observer";
import { cn } from "@/lib/cn";

const FIT_PADDING = 48;
const DRAG_THRESHOLD = 3;
const KEYBOARD_STEP = 10;
const NODE_GAP = 60;
const DEFAULT_NODE_SIZE = { width: 208, height: 64 };
const NOTE_TYPE = "note";
const DEFAULT_NOTE_SIZE = { width: 240, height: 120 };
const MIN_NOTE_SIZE = { width: 160, height: 96 };

export type NodeHandleType = "source" | "target";

interface HandleRef {
  nodeId: string;
  type: NodeHandleType;
  handleId?: string;
}

interface NodeGeometry {
  width: number;
  height: number;
  /** Handle centers relative to the node's top-left corner */
  handles: Record<string, NodePosition>;
}

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NodeTemplate<T = Record<string, unknown>> {
  type: string;
  label: string;
  description?: string;
  icon?: Component<{ class?: string }>;
  /** Initial data of the new node */
  data: T;
  /** Input handle used when a connection is dropped on the canvas. Set to false without inputs. */
  input?: string | false;
  /** Output handle used when a connection is dropped on the canvas. Set to false without outputs. */
  output?: string | false;
}

/** Clipboard format, so nodes can be pasted into another editor or tab. */
function serializeNodes(value: NodeGraphValue<any>): string {
  return JSON.stringify({ kind: "nikala-nodes", ...value });
}

function parseNodes(text: string): NodeGraphValue<any> | undefined {
  try {
    const value = JSON.parse(text);
    const isValid =
      value?.kind === "nikala-nodes" &&
      Array.isArray(value.edges) &&
      Array.isArray(value.nodes) &&
      value.nodes.every(
        (node: any) =>
          typeof node?.id === "string" &&
          Number.isFinite(node.position?.x) &&
          Number.isFinite(node.position?.y)
      );
    if (!isValid) return undefined;
    const groups = Array.isArray(value.groups)
      ? value.groups.filter((group: any) => typeof group?.id === "string")
      : [];
    return { nodes: value.nodes, edges: value.edges, groups };
  } catch {
    return undefined;
  }
}

interface PickerRequest {
  /** Handle the new node gets connected to */
  from?: HandleRef;
  /** Edge the new node gets inserted into */
  edgeId?: string;
  /** Canvas position of the pointer */
  point: NodePosition;
  /** Viewport position of the pointer */
  anchor: NodePosition;
}

interface MenuTarget {
  type: "canvas" | "node" | "edge" | "group";
  id?: string;
  /** Canvas position of the pointer */
  point: NodePosition;
}

interface NodeEditorContextValue {
  graph: CreateNodeGraphReturn<any>;
  templates: Accessor<NodeTemplate<any>[]>;
  /** Adds a node at a position, or in the center of the view, and selects it */
  addFromTemplate: (
    template: NodeTemplate<any>,
    position?: NodePosition,
    connection?: NewNodeConnection
  ) => string;
  isMenuOpen: Accessor<boolean>;
  panZoom: CreatePanZoomReturn;
  viewport: { width: Accessor<number>; height: Accessor<number> };
  geometry: Record<string, NodeGeometry | undefined>;
  registerNode: (id: string, element: HTMLElement) => void;
  measureNode: (id: string) => void;
  /** Positions of the selected nodes and of the nodes on top of selected notes */
  getMovingPositions: () => Record<string, NodePosition>;
  toCanvasPoint: (clientX: number, clientY: number) => NodePosition;
  nodeBounds: Accessor<Bounds | undefined>;
  fitView: () => void;
  /** Arranges connected nodes in columns and fits them into view */
  tidyUp: () => void;
  addNote: (point?: NodePosition) => void;
  copySelection: () => void;
  pasteAt: (point?: NodePosition) => Promise<void>;
  toggleSelectionDisabled: () => void;
  snapToGrid: Accessor<number | undefined>;
  /** Collapsed group that hides the node */
  getCollapsedGroup: (nodeId: string) => GraphGroup | undefined;
  getGroupBounds: (group: GraphGroup) => Bounds;
  isGroupSelected: (groupId: string) => boolean;
  groupSelection: () => void;
  ungroupSelection: () => void;
  toggleGroup: (groupId: string) => void;
  renamingGroupId: Accessor<string | undefined>;
  setRenamingGroupId: (groupId?: string) => void;
  /** Run status reported by the card of a node */
  nodeStatus: Record<string, NodeStatus | undefined>;
  setNodeStatus: (nodeId: string, status?: NodeStatus) => void;
  connectingFrom: Accessor<HandleRef | undefined>;
  connectionPoint: Accessor<NodePosition | undefined>;
  /** Pass an edge ID to pick up the loose end of an existing edge */
  startConnection: (from: HandleRef, point?: NodePosition, detachedEdgeId?: string) => void;
  detachedEdgeId: Accessor<string | undefined>;
  moveConnection: (point: NodePosition) => void;
  finishConnection: (to?: HandleRef) => void;
  canConnectTo: (to: HandleRef) => boolean;
  openPicker: (request: PickerRequest) => void;
  /** Inserts a node into an edge and makes room for it when needed */
  insertFromTemplate: (template: NodeTemplate<any>, edgeId: string, point: NodePosition) => void;
  /** Connects to the handle or node under the pointer, or offers new nodes on empty canvas */
  dropConnection: (clientX: number, clientY: number) => void;
  pickerRequest: Accessor<PickerRequest | undefined>;
}

const NodeEditorContext = createContext<NodeEditorContextValue>();
const NodeContext = createContext<{
  id: string;
  isSelected: Accessor<boolean>;
  isDisabled: Accessor<boolean>;
  size: Accessor<NodeSize | undefined>;
  template: Accessor<NodeTemplate<any> | undefined>;
}>();

/** Access the canvas state and actions of the surrounding NodeEditor. */
export function useNodeEditor(): NodeEditorContextValue {
  const context = useContext(NodeEditorContext);
  if (!context) throw new Error("NodeEditor parts must be rendered inside <NodeEditor>.");
  return context;
}

function useNode() {
  const context = useContext(NodeContext);
  if (!context) throw new Error("<NodeHandle> must be rendered inside a node.");
  return context;
}

const getHandleKey = (type: NodeHandleType, handleId?: string) => `${type}:${handleId ?? ""}`;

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

/** Templates that have the handles the new node needs for its connections. */
function getCompatibleTemplates<T>(templates: NodeTemplate<T>[], from?: HandleRef) {
  return templates.filter(
    (item) =>
      (from?.type === "target" || item.input !== false) &&
      (from?.type === "source" || item.output !== false)
  );
}

function getEdgePath(from: NodePosition, to: NodePosition): string {
  const distance = Math.abs(to.x - from.x);
  const curve = to.x >= from.x ? Math.max(distance / 2, 32) : Math.min(distance / 2 + 64, 240);
  return `M ${from.x} ${from.y} C ${from.x + curve} ${from.y}, ${to.x - curve} ${to.y}, ${to.x} ${to.y}`;
}

function isEditable(target: Element): boolean {
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

/* --- Editor --- */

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

    const handleElement = element.closest<HTMLElement>("[data-node-handle]");
    if (handleElement) return finishConnection(readHandle(handleElement));

    if (element.closest("[data-group-id][data-collapsed]")) return cancelConnection();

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

/* --- Context Menu --- */

const EditorMenuItems: Component<{ target?: MenuTarget }> = (props) => {
  const editor = useNodeEditor();
  const isSelectionDisabled = () =>
    editor.graph.selectedNodeIds().every((id) => editor.graph.getNode(id)?.disabled);
  const isGroup = () => props.target?.type === "group";
  const isCollapsed = () =>
    editor.graph.groups().find((group) => group.id === props.target?.id)?.collapsed;
  const isAnyGrouped = () =>
    editor.graph.selectedNodeIds().some((id) => editor.graph.getNode(id)?.groupId);

  /* A group keeps the connections between its own nodes. */
  const getConnections = () =>
    editor.graph.edges().filter(({ source, target }) => {
      const isSourceSelected = editor.graph.isNodeSelected(source);
      const isTargetSelected = editor.graph.isNodeSelected(target);
      return isGroup()
        ? isSourceSelected !== isTargetSelected
        : isSourceSelected || isTargetSelected;
    });

  return (
    <Switch
      fallback={
        <>
          <Show when={editor.templates().length > 0}>
            <ContextMenuSub>
              <ContextMenuSubTrigger class="gap-2">
                <Plus class="size-4" />
                Add node
              </ContextMenuSubTrigger>
              <ContextMenuSubContent class="w-52">
                <For each={editor.templates()}>
                  {(template) => (
                    <ContextMenuItem
                      class="gap-2"
                      onSelect={() => editor.addFromTemplate(template, props.target?.point)}
                    >
                      <Show when={template.icon}>
                        <Dynamic component={template.icon} class="size-4 text-primary" />
                      </Show>
                      {template.label}
                    </ContextMenuItem>
                  )}
                </For>
              </ContextMenuSubContent>
            </ContextMenuSub>
          </Show>
          <ContextMenuItem class="gap-2" onSelect={() => editor.addNote(props.target?.point)}>
            <StickyNote class="size-4" />
            Add note
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            class="gap-2"
            onSelect={() => void editor.pasteAt(props.target?.point)}
          >
            <ClipboardPaste class="size-4" />
            Paste
            <ContextMenuShortcut>Ctrl V</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem class="gap-2" onSelect={() => editor.graph.selectAll()}>
            <BoxSelect class="size-4" />
            Select all
            <ContextMenuShortcut>Ctrl A</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem class="gap-2" onSelect={() => editor.fitView()}>
            <Focus class="size-4" />
            Fit view
          </ContextMenuItem>
          <ContextMenuItem class="gap-2" onSelect={() => editor.tidyUp()}>
            <Network class="size-4" />
            Tidy up
          </ContextMenuItem>
        </>
      }
    >
      <Match when={props.target?.type === "node" || isGroup()}>
        <Show when={isGroup()}>
          <ContextMenuItem class="gap-2" onSelect={() => editor.toggleGroup(props.target!.id!)}>
            <Dynamic component={isCollapsed() ? Maximize2 : Minimize2} class="size-4" />
            {isCollapsed() ? "Open group" : "Collapse group"}
          </ContextMenuItem>
          <ContextMenuItem
            class="gap-2"
            onSelect={() => editor.setRenamingGroupId(props.target!.id)}
          >
            <Pencil class="size-4" />
            Rename
          </ContextMenuItem>
          <ContextMenuSeparator />
        </Show>
        <ContextMenuItem class="gap-2" onSelect={() => editor.copySelection()}>
          <ClipboardCopy class="size-4" />
          Copy
          <ContextMenuShortcut>Ctrl C</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem
          class="gap-2"
          onSelect={() => editor.graph.duplicateNodes(editor.graph.selectedNodeIds())}
        >
          <Copy class="size-4" />
          Duplicate
          <ContextMenuShortcut>Ctrl D</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem
          class="gap-2"
          disabled={getConnections().length === 0}
          onSelect={() => editor.graph.removeEdges(getConnections().map((edge) => edge.id))}
        >
          <Unlink class="size-4" />
          Disconnect
        </ContextMenuItem>
        <ContextMenuItem class="gap-2" onSelect={() => editor.toggleSelectionDisabled()}>
          <Power class="size-4" />
          {isSelectionDisabled() ? "Enable" : "Disable"}
          <ContextMenuShortcut>D</ContextMenuShortcut>
        </ContextMenuItem>
        <Show when={!isGroup() && editor.graph.selectedNodeIds().length > 1}>
          <ContextMenuItem class="gap-2" onSelect={() => editor.groupSelection()}>
            <Group class="size-4" />
            Group
            <ContextMenuShortcut>Ctrl G</ContextMenuShortcut>
          </ContextMenuItem>
        </Show>
        <Show when={isAnyGrouped()}>
          <ContextMenuItem class="gap-2" onSelect={() => editor.ungroupSelection()}>
            <Ungroup class="size-4" />
            {isGroup() ? "Ungroup" : "Remove from group"}
            <ContextMenuShortcut>Ctrl ⇧ G</ContextMenuShortcut>
          </ContextMenuItem>
        </Show>
        <ContextMenuSeparator />
        <ContextMenuItem
          class="gap-2 text-destructive focus:text-destructive"
          onSelect={() => editor.graph.removeSelected()}
        >
          <Trash2 class="size-4" />
          Delete
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      </Match>
      <Match when={props.target?.type === "edge"}>
        <ContextMenuItem
          class="gap-2 text-destructive focus:text-destructive"
          onSelect={() => editor.graph.removeSelected()}
        >
          <Trash2 class="size-4" />
          Remove connection
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      </Match>
    </Switch>
  );
};

/* --- Node Picker --- */

/** Searchable list of nodes to connect to a dropped line or to insert into an edge. */
const NodePicker: Component<{ onClose: () => void }> = (props) => {
  const editor = useNodeEditor();
  let inputRef: HTMLInputElement | undefined;

  const getMatches = (search: string) => {
    const request = editor.pickerRequest();
    if (!request) return [];
    const query = search.trim().toLowerCase();
    return getCompatibleTemplates(editor.templates(), request.from).filter((template) =>
      [template.label, template.description, template.type].some((text) =>
        text?.toLowerCase().includes(query)
      )
    );
  };

  const addNode = (template: NodeTemplate<any>) => {
    const request = editor.pickerRequest();
    if (!request) return;
    const { from, edgeId, point } = request;
    const y = point.y - DEFAULT_NODE_SIZE.height / 2;

    if (edgeId) {
      editor.insertFromTemplate(template, edgeId, point);
    } else if (from?.type === "source") {
      const connection = {
        source: from.nodeId,
        sourceHandle: from.handleId,
        targetHandle: template.input || undefined,
      };
      editor.addFromTemplate(template, { x: point.x, y }, connection);
    } else if (from) {
      const connection = {
        target: from.nodeId,
        targetHandle: from.handleId,
        sourceHandle: template.output || undefined,
      };
      editor.addFromTemplate(template, { x: point.x - DEFAULT_NODE_SIZE.width, y }, connection);
    }
    props.onClose();
  };

  return (
    <Popover
      modal
      open={Boolean(editor.pickerRequest())}
      onOpenChange={(isOpen) => {
        if (!isOpen) props.onClose();
      }}
      getAnchorRect={() => editor.pickerRequest()?.anchor}
      placement="right-start"
      gutter={8}
    >
      <PopoverContent
        aria-label="Add a connected node"
        class="p-0"
        onOpenAutoFocus={(event: Event) => {
          event.preventDefault();
          inputRef?.focus();
        }}
        onCloseAutoFocus={(event: Event) => event.preventDefault()}
      >
        <Command class="border-0 shadow-none">
          {(command) => (
            <>
              <CommandInput
                ref={(element: HTMLInputElement) => (inputRef = element)}
                placeholder="Search nodes..."
                aria-label="Search nodes"
              />
              <CommandList class="max-h-64">
                <For each={getMatches(command.search())}>
                  {(template, index) => (
                    <CommandItem
                      title={template.label}
                      description={template.description}
                      icon={template.icon}
                      shouldFilter={false}
                      aria-selected={index() === command.activeIndex() ? "true" : undefined}
                      onSelect={() => addNode(template)}
                    />
                  )}
                </For>
              </CommandList>
              <Show when={getMatches(command.search()).length === 0}>
                <CommandEmpty />
              </Show>
            </>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
};

/* --- Nodes --- */

/** Selects and drags a node, or all nodes of a group, together with the rest of the selection. */
function createItemDrag(getIds: () => string[]) {
  const editor = useNodeEditor();
  const isSelected = () => getIds().every((id) => editor.graph.isNodeSelected(id));

  let drag:
    | { pointerId: number; start: NodePosition; origins: Record<string, NodePosition>; moved: boolean }
    | undefined;

  const snap = (value: number) => {
    const grid = editor.snapToGrid();
    return grid ? Math.round(value / grid) * grid : value;
  };

  const toggleSelection = () => {
    const ids = getIds();
    const others = editor.graph.selectedNodeIds().filter((id) => !ids.includes(id));
    editor.graph.select({ nodes: isSelected() ? others : [...others, ...ids] });
  };

  const onPointerDown = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    const target = event.target as Element;
    if (event.button !== 0 || event.ctrlKey || editor.panZoom.isSpacePressed()) return;
    if (target.closest("[data-node-handle]")) return;

    if (event.shiftKey) toggleSelection();
    else if (!isSelected()) editor.graph.select({ nodes: getIds() });

    if (!isSelected() || target.closest("button, a, [data-no-drag]") || isEditable(target)) return;

    drag = {
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origins: editor.getMovingPositions(),
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (drag?.pointerId !== event.pointerId || editor.isMenuOpen()) return;
    const dx = event.clientX - drag.start.x;
    const dy = event.clientY - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) <= DRAG_THRESHOLD) return;
    drag.moved = true;

    const scale = editor.panZoom.scale();
    const positions: Record<string, NodePosition> = {};
    for (const [nodeId, origin] of Object.entries(drag.origins)) {
      positions[nodeId] = { x: snap(origin.x + dx / scale), y: snap(origin.y + dy / scale) };
    }
    editor.graph.moveNodes(positions, { transient: true });
  };

  const onPointerUp = (event: PointerEvent) => {
    if (drag?.pointerId !== event.pointerId) return;
    if (drag.moved) editor.graph.commit();
    else if (!event.shiftKey) editor.graph.select({ nodes: getIds() });
    drag = undefined;
  };

  const onPointerCancel = () => {
    if (drag?.moved) editor.graph.rollback();
    drag = undefined;
  };

  return { isSelected, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } };
}

interface NodeItemProps {
  node: GraphNode<any>;
  children: JSX.Element;
}

const NodeItem: Component<NodeItemProps> = (props) => {
  const editor = useNodeEditor();
  const id = props.node.id;
  const [element, setElement] = createSignal<HTMLDivElement>();
  const { isSelected, handlers } = createItemDrag(() => [id]);

  createResizeObserver(element, () => editor.measureNode(id));

  return (
    <NodeContext.Provider
      value={{
        id,
        isSelected,
        isDisabled: () => Boolean(props.node.disabled),
        size: () => props.node.size,
        template: () => editor.templates().find((item) => item.type === props.node.type),
      }}
    >
      <div
        ref={(node) => {
          setElement(node);
          editor.registerNode(id, node);
        }}
        data-node-id={id}
        data-selected={isSelected() ? "" : undefined}
        data-disabled={props.node.disabled ? "" : undefined}
        role="group"
        aria-label={`Node ${id}`}
        tabindex={0}
        {...handlers}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target === event.currentTarget) {
            editor.graph.select({ nodes: [id] });
          }
        }}
        class={cn(
          "pointer-events-auto absolute left-0 top-0 w-max cursor-grab touch-none rounded-lg active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring has-data-node-note:-z-10",
          isSelected() && "z-10",
          /* Hidden instead of removed, so its size stays known. */
          editor.getCollapsedGroup(id) && "invisible"
        )}
        style={{
          transform: `translate(${props.node.position.x}px, ${props.node.position.y}px)`,
        }}
      >
        {props.children}
      </div>
    </NodeContext.Provider>
  );
};

const GROUP_ICON_COUNT = 3;

const GroupItem: Component<{ group: GraphGroup }> = (props) => {
  const editor = useNodeEditor();
  const id = props.group.id;
  const nodes = () => editor.graph.getGroupNodes(id);
  const { isSelected, handlers } = createItemDrag(() => nodes().map((node) => node.id));
  const bounds = createMemo(() => editor.getGroupBounds(props.group));
  const count = () => `${nodes().length} ${nodes().length === 1 ? "node" : "nodes"}`;
  const isDisabled = () => nodes().every((node) => node.disabled);
  const isRenaming = () => editor.renamingGroupId() === id;

  const icons = createMemo(() => {
    const types = new Set(nodes().map((node) => node.type));
    return editor
      .templates()
      .filter((template) => template.icon && types.has(template.type))
      .slice(0, GROUP_ICON_COUNT);
  });

  /* A failure matters most, then work in progress. */
  const status = () => {
    const all = nodes().map((node) => editor.nodeStatus[node.id]);
    const current = (["error", "running", "success"] as const).find((item) => all.includes(item));
    return current && { name: current, ...NODE_STATUS[current] };
  };

  const hasCrossingEdge = (inside: "source" | "target", outside: "source" | "target") =>
    editor.graph.edges().some((edge) => {
      const isInside = (nodeId: string) => editor.graph.getNode(nodeId)?.groupId === id;
      return isInside(edge[inside]) && !isInside(edge[outside]);
    });

  const Label = () => (
    <Show
      when={isRenaming()}
      fallback={<span class="block truncate text-sm font-medium">{props.group.label}</span>}
    >
      <Input
        data-group-name=""
        aria-label="Group name"
        value={props.group.label}
        class="h-7 cursor-text px-2"
        onDblClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            event.currentTarget.value = props.group.label;
            event.currentTarget.blur();
          }
        }}
        onBlur={(event) => {
          const label = event.currentTarget.value.trim();
          editor.setRenamingGroupId(undefined);
          if (label) editor.graph.renameGroup(id, label);
        }}
      />
    </Show>
  );

  return (
    <div
      data-group-id={id}
      data-collapsed={props.group.collapsed ? "" : undefined}
      data-selected={isSelected() ? "" : undefined}
      role="group"
      aria-label={`Group ${props.group.label}, ${count()}`}
      tabindex={0}
      {...handlers}
      onDblClick={() => editor.toggleGroup(id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) editor.toggleGroup(id);
      }}
      class={cn(
        "pointer-events-auto absolute left-0 top-0 cursor-grab touch-none rounded-lg active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        props.group.collapsed ? isSelected() && "z-10" : "-z-20"
      )}
      style={{
        transform: `translate(${bounds().x}px, ${bounds().y}px)`,
        width: `${bounds().width}px`,
        height: `${bounds().height}px`,
      }}
    >
      <Show
        when={props.group.collapsed}
        fallback={
          <div
            class={cn(
              "size-full rounded-lg border border-dashed border-primary/50 bg-primary/5",
              isSelected() && "border-solid border-primary"
            )}
          >
            <div class="flex h-11 items-center gap-2 px-3">
              <Group aria-hidden="true" class="size-4 shrink-0 text-primary" />
              <div class="min-w-0">
                <Label />
              </div>
              <span class="shrink-0 text-xs text-muted-foreground">{count()}</span>
              <IconButton
                label="Collapse group"
                title="Collapse group"
                variant="ghost"
                class="ml-auto size-7"
                onClick={() => editor.toggleGroup(id)}
              >
                <Minimize2 class="size-3.5" />
              </IconButton>
            </div>
          </div>
        }
      >
        <div class="relative isolate size-full">
          {/* Edges of two more cards make the group look like a stack */}
          <div class="absolute inset-0 -z-20 translate-x-3 translate-y-3 rounded-lg border border-primary/30 bg-card" />
          <div class="absolute inset-0 -z-10 translate-x-1.5 translate-y-1.5 rounded-lg border border-primary/40 bg-card" />
          <div
            class={cn(
              "flex size-full items-center gap-3 rounded-lg border border-primary/60 bg-card p-3 text-card-foreground shadow-sm transition-[border-color,box-shadow]",
              status()?.border,
              isDisabled() && "border-dashed bg-muted text-muted-foreground",
              isSelected() && "border-primary ring-1 ring-primary"
            )}
          >
            <div
              aria-hidden="true"
              class="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"
            >
              <Group class="size-4.5" />
            </div>
            <div class="min-w-0 flex-1">
              <Label />
              <Show when={!isRenaming()}>
                <div class="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  {count()}
                  <For each={icons()}>
                    {(template) => (
                      <Dynamic component={template.icon} class="size-3.5 shrink-0" />
                    )}
                  </For>
                </div>
              </Show>
            </div>
            <Show when={status()}>
              {(current) => (
                <Status
                  variant={current().variant}
                  animation={current().name === "running" ? "ping" : "none"}
                  class="shrink-0"
                >
                  <span class="sr-only">{current().label}</span>
                </Status>
              )}
            </Show>
          </div>
          <Show when={hasCrossingEdge("target", "source")}>
            <span class="absolute -left-1.5 top-1/2 size-3 -translate-y-1/2 rounded-lg border-2 border-muted-foreground bg-background" />
          </Show>
          <Show when={hasCrossingEdge("source", "target")}>
            <span class="absolute -right-1.5 top-1/2 size-3 -translate-y-1/2 rounded-lg border-2 border-muted-foreground bg-background" />
          </Show>
        </div>
      </Show>
    </div>
  );
};

export type NodeStatus = "idle" | "running" | "success" | "error";

const NODE_STATUS: Record<
  Exclude<NodeStatus, "idle">,
  { label: string; variant: StatusProps["variant"]; border: string }
> = {
  running: { label: "Running", variant: "info", border: "border-blue-500/50" },
  success: { label: "Succeeded", variant: "success", border: "border-emerald-500/50" },
  error: { label: "Failed", variant: "error", border: "border-destructive/60" },
};

export interface NodeCardProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "title"> {
  title: JSX.Element;
  description?: JSX.Element;
  /** Defaults to the icon of the matching node template */
  icon?: JSX.Element;
  status?: NodeStatus;
  class?: string;
}

/** Default node appearance with an icon, title, description, and run status. */
export const NodeCard: Component<NodeCardProps> = (props) => {
  const [local, rest] = splitProps(props, [
    "title",
    "description",
    "icon",
    "status",
    "class",
    "children",
  ]);
  const editor = useNodeEditor();
  const node = useNode();
  const icon = children(() => {
    const custom = local.icon;
    if (custom !== undefined) return custom;
    const templateIcon = node.template()?.icon;
    return templateIcon && <Dynamic component={templateIcon} />;
  });
  const description = children(() => local.description);

  /* A collapsed group shows the status of the cards it hides. */
  createEffect(() => editor.setNodeStatus(node.id, local.status));
  onCleanup(() => editor.setNodeStatus(node.id, undefined));

  const status = () =>
    local.status && local.status !== "idle" ? NODE_STATUS[local.status] : undefined;

  return (
    <div
      class={cn(
        "relative flex min-h-16 w-52 items-center gap-3 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-sm transition-[border-color,box-shadow]",
        status()?.border,
        node.isDisabled() && "border-dashed bg-muted shadow-none",
        node.isSelected() && "border-primary ring-1 ring-primary",
        local.class
      )}
      {...rest}
    >
      <Show when={icon()}>
        <div
          aria-hidden="true"
          class={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary [&_svg]:size-4.5",
            node.isDisabled() && "opacity-50 grayscale"
          )}
        >
          {icon()}
        </div>
      </Show>
      <div class="min-w-0 flex-1">
        <div
          class={cn(
            "truncate text-sm font-medium",
            node.isDisabled() && "text-muted-foreground line-through"
          )}
        >
          {local.title}
        </div>
        <Show when={description()}>
          <div class="truncate text-xs text-muted-foreground">{description()}</div>
        </Show>
      </div>
      <Show when={node.isDisabled()}>
        <span class="sr-only">Disabled</span>
      </Show>
      <Show when={status()}>
        {(current) => (
          <Status
            variant={current().variant}
            animation={local.status === "running" ? "ping" : "none"}
            class="shrink-0"
          >
            <span class="sr-only">{current().label}</span>
          </Status>
        )}
      </Show>
      {local.children}
    </div>
  );
};

type NoteColor = "yellow" | "blue" | "green" | "neutral";

const NOTE_COLORS: Record<NoteColor, { note: string; swatch: string }> = {
  yellow: { note: "border-amber-500/40 bg-amber-500/15", swatch: "bg-amber-500" },
  blue: { note: "border-blue-500/40 bg-blue-500/15", swatch: "bg-blue-500" },
  green: { note: "border-emerald-500/40 bg-emerald-500/15", swatch: "bg-emerald-500" },
  neutral: { note: "border-border bg-muted", swatch: "bg-muted-foreground" },
};

/** Resizable note behind the nodes. Nodes placed on top of it move along when it is dragged. */
const NoteContent: Component<{ data: { label?: string; color?: string } }> = (props) => {
  const editor = useNodeEditor();
  const node = useNode();
  const color = () =>
    props.data.color && props.data.color in NOTE_COLORS ? (props.data.color as NoteColor) : "yellow";

  let resizeStart: { pointer: NodePosition; size: NodeSize } | undefined;
  const getSize = (): NodeSize => {
    /* Copied, because the stored size changes while the note is being resized. */
    const { width, height } = node.size() ?? editor.geometry[node.id] ?? DEFAULT_NOTE_SIZE;
    return { width, height };
  };
  const resizeTo = (width: number, height: number) =>
    editor.graph.resizeNode(
      node.id,
      {
        width: Math.round(Math.max(width, MIN_NOTE_SIZE.width)),
        height: Math.round(Math.max(height, MIN_NOTE_SIZE.height)),
      },
      { transient: true }
    );

  const handleResizeKeyDown = (event: KeyboardEvent) => {
    const step = {
      ArrowUp: [0, -KEYBOARD_STEP],
      ArrowDown: [0, KEYBOARD_STEP],
      ArrowLeft: [-KEYBOARD_STEP, 0],
      ArrowRight: [KEYBOARD_STEP, 0],
    }[event.key];
    if (!step) return;
    event.preventDefault();
    const size = getSize();
    resizeTo(size.width + step[0], size.height + step[1]);
  };

  return (
    <div
      data-node-note=""
      class={cn(
        "relative flex min-h-28 w-60 flex-col rounded-lg border p-2 text-foreground",
        NOTE_COLORS[color()].note,
        node.isSelected() && "ring-1 ring-primary"
      )}
      style={
        node.size() && { width: `${node.size()!.width}px`, height: `${node.size()!.height}px` }
      }
    >
      <div class="flex h-6 shrink-0 items-center justify-between px-1">
        <StickyNote aria-hidden="true" class="size-3.5 opacity-60" />
        <Show when={node.isSelected()}>
          <div role="group" aria-label="Note color" class="flex gap-1">
            <For each={Object.keys(NOTE_COLORS) as NoteColor[]}>
              {(option) => (
                <IconButton
                  label={`${option} note`}
                  variant="ghost"
                  class="size-5"
                  aria-pressed={color() === option}
                  onClick={() => editor.graph.updateNodeData(node.id, { color: option })}
                >
                  <span
                    class={cn(
                      "size-3 rounded-sm",
                      NOTE_COLORS[option].swatch,
                      color() === option && "ring-2 ring-foreground/60"
                    )}
                  />
                </IconButton>
              )}
            </For>
          </div>
        </Show>
      </div>
      <div class="min-h-0 flex-1 *:h-full">
        <Textarea
          aria-label="Note"
          value={props.data.label ?? ""}
          placeholder="Write a note..."
          onInput={(event) =>
            editor.graph.updateNodeData(
              node.id,
              { label: event.currentTarget.value },
              { transient: true }
            )
          }
          onChange={() => editor.graph.commit()}
          class={cn(
            "min-h-0 cursor-text resize-none border-0 bg-transparent px-1 py-1 shadow-none",
            node.size() ? "h-full" : "field-sizing-content min-h-16"
          )}
        />
      </div>
      <IconButton
        label="Resize note"
        variant="ghost"
        class="absolute bottom-0 right-0 size-5 cursor-nwse-resize touch-none text-muted-foreground"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          resizeStart = { pointer: editor.toCanvasPoint(event.clientX, event.clientY), size: getSize() };
        }}
        onPointerMove={(event) => {
          if (!resizeStart) return;
          const pointer = editor.toCanvasPoint(event.clientX, event.clientY);
          resizeTo(
            resizeStart.size.width + pointer.x - resizeStart.pointer.x,
            resizeStart.size.height + pointer.y - resizeStart.pointer.y
          );
        }}
        onPointerUp={() => {
          resizeStart = undefined;
          editor.graph.commit();
        }}
        onPointerCancel={() => {
          resizeStart = undefined;
          editor.graph.rollback();
        }}
        onKeyDown={handleResizeKeyDown}
      >
        <MoveDiagonal2 class="size-3" />
      </IconButton>
    </div>
  );
};

export interface NodeHandleProps extends Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "id"> {
  /** "target" receives connections on the left, "source" starts them on the right */
  type: NodeHandleType;
  /** Identifies the handle when a node has several of the same type */
  id?: string;
  /** Text shown next to the handle */
  label?: string;
  /** Vertical position in percent of the node height. Defaults to 50. */
  offset?: number;
  class?: string;
}

/** Connection point of a node. Drag it, or press Enter on two handles, to connect them. */
export const NodeHandle: Component<NodeHandleProps> = (props) => {
  const [local, rest] = splitProps(props, ["type", "id", "label", "offset", "class"]);
  const editor = useNodeEditor();
  const node = useNode();
  const ref = (): HandleRef => ({ nodeId: node.id, type: local.type, handleId: local.id });

  const isOrigin = () => {
    const from = editor.connectingFrom();
    return from?.nodeId === node.id && from.type === local.type && from.handleId === local.id;
  };
  const isAvailable = createMemo(() => Boolean(editor.connectingFrom()) && editor.canConnectTo(ref()));

  onMount(() => editor.measureNode(node.id));
  createEffect(on(() => local.offset, () => editor.measureNode(node.id), { defer: true }));

  let isDragging = false;

  const handlePointerDown = (event: PointerEvent & { currentTarget: HTMLButtonElement }) => {
    if (event.button !== 0 || event.ctrlKey || editor.panZoom.isSpacePressed()) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    isDragging = true;
    const point = editor.toCanvasPoint(event.clientX, event.clientY);

    /* Dragging a connected input picks up its latest edge instead of starting a new one. */
    const edge =
      local.type === "target"
        ? editor.graph
            .edges()
            .filter((item) => item.target === node.id && item.targetHandle === local.id)
            .at(-1)
        : undefined;
    if (edge) {
      const source: HandleRef = {
        nodeId: edge.source,
        type: "source",
        handleId: edge.sourceHandle,
      };
      editor.startConnection(source, point, edge.id);
    } else {
      editor.startConnection(ref(), point);
    }
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (!isDragging || !editor.connectingFrom()) return;
    editor.moveConnection(editor.toCanvasPoint(event.clientX, event.clientY));
  };

  /* Pointer clicks report a detail above zero, so only keyboard activation gets through. */
  const handleClick = (event: MouseEvent) => {
    if (event.detail !== 0) return;
    if (!editor.connectingFrom()) editor.startConnection(ref());
    else editor.finishConnection(isOrigin() ? undefined : ref());
  };

  return (
    <button
      type="button"
      aria-label={`${local.label ?? (local.type === "source" ? "Output" : "Input")} of node ${node.id}`}
      aria-pressed={isOrigin()}
      data-node-handle={getHandleKey(local.type, local.id)}
      data-handle-type={local.type}
      data-handle-id={local.id}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => {
        if (isDragging) editor.dropConnection(event.clientX, event.clientY);
        isDragging = false;
      }}
      onPointerCancel={() => {
        isDragging = false;
        editor.finishConnection();
      }}
      onClick={handleClick}
      class={cn(
        "absolute size-3 -translate-y-1/2 cursor-crosshair touch-none rounded-lg border-2 border-muted-foreground bg-background transition-colors after:absolute after:-inset-2.5 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        local.type === "target" ? "-left-1.5" : "-right-1.5",
        (isOrigin() || isAvailable()) && "border-primary bg-primary",
        editor.connectingFrom() && !isOrigin() && !isAvailable() && "opacity-40",
        local.class
      )}
      style={{ top: `${local.offset ?? 50}%` }}
      {...rest}
    >
      <Show when={local.label}>
        <span
          class={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-background px-1 text-[10px] font-medium text-muted-foreground",
            local.type === "target" ? "right-4" : "left-4"
          )}
        >
          {local.label}
        </span>
      </Show>
    </button>
  );
};

/* --- Edges --- */

const EdgeLayer: Component<{ isEdgeActive?: (edge: GraphEdge) => boolean }> = (props) => {
  const editor = useNodeEditor();

  const getHandlePoint = (handle: HandleRef): NodePosition | undefined => {
    const group = editor.getCollapsedGroup(handle.nodeId);
    if (group) {
      const box = editor.getGroupBounds(group);
      const x = handle.type === "source" ? box.x + box.width : box.x;
      return { x, y: box.y + box.height / 2 };
    }
    const node = editor.graph.getNode(handle.nodeId);
    const offset = editor.geometry[handle.nodeId]?.handles[getHandleKey(handle.type, handle.handleId)];
    return node && offset && { x: node.position.x + offset.x, y: node.position.y + offset.y };
  };

  const pendingPath = () => {
    const from = editor.connectingFrom();
    const point = editor.connectionPoint();
    const start = from && getHandlePoint(from);
    if (!from || !point || !start) return undefined;
    return from.type === "source" ? getEdgePath(start, point) : getEdgePath(point, start);
  };

  const Edge: Component<{ edge: GraphEdge }> = (edgeProps) => {
    const id = edgeProps.edge.id;
    const isSelected = () => editor.graph.isEdgeSelected(id);
    const points = createMemo(() => {
      const { source, sourceHandle, target, targetHandle } = edgeProps.edge;
      const group = editor.getCollapsedGroup(source);
      if (group && group.id === editor.getCollapsedGroup(target)?.id) return undefined;
      const from = getHandlePoint({ nodeId: source, type: "source", handleId: sourceHandle });
      const to = getHandlePoint({ nodeId: target, type: "target", handleId: targetHandle });
      return from && to ? { from, to } : undefined;
    });
    const select = () => editor.graph.select({ edges: [id] });
    const hover = createHover({ delayLeave: 200 });
    const canInsert = () => getCompatibleTemplates(editor.templates()).length > 0;
    const center = () => {
      const { from, to } = points()!;
      return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    };

    return (
      <Show when={editor.detachedEdgeId() !== id && points()}>
        {(current) => (
          <>
            <svg
              class="pointer-events-none absolute left-0 top-0 size-px overflow-visible"
              fill="none"
            >
              <g
                data-edge-id={id}
                role="button"
                tabindex={0}
                aria-label={`Connection from ${edgeProps.edge.source} to ${edgeProps.edge.target}`}
                aria-pressed={isSelected()}
                onClick={select}
                {...hover.props}
                onKeyDown={(event) => {
                  if (event.key === "Enter") select();
                }}
                class="group pointer-events-auto cursor-pointer outline-none"
              >
                <path
                  d={getEdgePath(current().from, current().to)}
                  stroke="transparent"
                  stroke-width="16"
                  pointer-events="stroke"
                />
                <path
                  d={getEdgePath(current().from, current().to)}
                  stroke-width="2"
                  stroke-dasharray={props.isEdgeActive?.(edgeProps.edge) ? "6 4" : undefined}
                  class={cn(
                    "pointer-events-none stroke-muted-foreground/50 transition-colors group-hover:stroke-primary group-focus-visible:stroke-primary",
                    (isSelected() || props.isEdgeActive?.(edgeProps.edge)) && "stroke-primary"
                  )}
                >
                  <Show when={props.isEdgeActive?.(edgeProps.edge)}>
                    <animate
                      attributeName="stroke-dashoffset"
                      from="10"
                      to="0"
                      dur="0.5s"
                      repeatCount="indefinite"
                    />
                  </Show>
                </path>
              </g>
            </svg>
            <Show when={isSelected() || hover.isHovered()}>
              <ButtonGroup
                aria-label="Connection actions"
                data-edge-actions={id}
                class="pointer-events-auto absolute z-20 -translate-x-1/2 -translate-y-1/2 [&_svg]:size-3"
                style={{ left: `${center().x}px`, top: `${center().y}px` }}
                {...hover.props}
              >
                <Show when={canInsert()}>
                  <IconButton
                    label="Insert node"
                    title="Insert node"
                    variant="outline"
                    class="size-6"
                    onClick={(event) =>
                      editor.openPicker({
                        edgeId: id,
                        point: center(),
                        anchor: { x: event.clientX, y: event.clientY },
                      })
                    }
                  >
                    <Plus />
                  </IconButton>
                </Show>
                <IconButton
                  label="Remove connection"
                  title="Remove connection"
                  variant="outline"
                  class="size-6"
                  onClick={() => editor.graph.removeEdges([id])}
                >
                  <X />
                </IconButton>
              </ButtonGroup>
            </Show>
          </>
        )}
      </Show>
    );
  };

  return (
    <>
      <For each={editor.graph.edges()}>{(edge) => <Edge edge={edge} />}</For>
      <Show when={pendingPath()}>
        {(path) => (
          <svg
            aria-hidden="true"
            class="pointer-events-none absolute left-0 top-0 z-20 size-px overflow-visible"
            fill="none"
          >
            <path d={path()} stroke-width="2" stroke-dasharray="6 4" class="stroke-primary" />
          </svg>
        )}
      </Show>
    </>
  );
};

/* --- Overlays --- */

interface ControlButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: JSX.Element;
}

const ControlButton: Component<ControlButtonProps> = (props) => (
  <Tooltip placement="top">
    <TooltipTrigger
      as={IconButton}
      label={props.label}
      variant="outline"
      size="sm"
      disabled={props.disabled}
      onClick={() => props.onClick()}
    >
      {props.children}
    </TooltipTrigger>
    <TooltipContent>{props.label}</TooltipContent>
  </Tooltip>
);

export interface NodeEditorControlsProps extends JSX.HTMLAttributes<HTMLDivElement> {
  class?: string;
}

/** Zoom, fit, tidy up, undo, and redo buttons. */
export const NodeEditorControls: Component<NodeEditorControlsProps> = (props) => {
  const [local, rest] = splitProps(props, ["class"]);
  const editor = useNodeEditor();

  return (
    <div class={cn("absolute bottom-3 left-3 z-20 flex flex-wrap gap-2", local.class)} {...rest}>
      <ButtonGroup aria-label="Zoom">
        <ControlButton label="Zoom out" onClick={() => editor.panZoom.zoomOut()}>
          <ZoomOut />
        </ControlButton>
        <ControlButton label="Zoom in" onClick={() => editor.panZoom.zoomIn()}>
          <ZoomIn />
        </ControlButton>
        <ControlButton label="Fit view" onClick={editor.fitView}>
          <Focus />
        </ControlButton>
        <ControlButton label="Tidy up" onClick={editor.tidyUp}>
          <Network />
        </ControlButton>
      </ButtonGroup>
      <ButtonGroup aria-label="History">
        <ControlButton label="Undo" onClick={editor.graph.undo} disabled={!editor.graph.canUndo()}>
          <Undo2 />
        </ControlButton>
        <ControlButton label="Redo" onClick={editor.graph.redo} disabled={!editor.graph.canRedo()}>
          <Redo2 />
        </ControlButton>
      </ButtonGroup>
    </div>
  );
};

export interface NodeEditorMinimapProps extends JSX.HTMLAttributes<HTMLDivElement> {
  class?: string;
}

/** Overview of the graph. Click or drag to move the view. */
export const NodeEditorMinimap: Component<NodeEditorMinimapProps> = (props) => {
  const [local, rest] = splitProps(props, ["class"]);
  const editor = useNodeEditor();
  let svgRef!: SVGSVGElement;

  const view = createMemo<Bounds>(() => {
    const scale = editor.panZoom.scale();
    return {
      x: -editor.panZoom.x() / scale,
      y: -editor.panZoom.y() / scale,
      width: editor.viewport.width() / scale,
      height: editor.viewport.height() / scale,
    };
  });

  const area = createMemo<Bounds>(() => {
    const current = view();
    const nodes = editor.nodeBounds() ?? current;
    const x = Math.min(current.x, nodes.x);
    const y = Math.min(current.y, nodes.y);
    return {
      x,
      y,
      width: Math.max(current.x + current.width, nodes.x + nodes.width) - x || 1,
      height: Math.max(current.y + current.height, nodes.y + nodes.height) - y || 1,
    };
  });

  const centerAt = (event: PointerEvent) => {
    const matrix = svgRef.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const scale = editor.panZoom.scale();
    editor.panZoom.panTo(
      editor.viewport.width() / 2 - point.x * scale,
      editor.viewport.height() / 2 - point.y * scale
    );
  };

  return (
    <div
      aria-hidden="true"
      data-node-minimap=""
      class={cn(
        "absolute bottom-3 right-3 z-20 hidden h-24 w-36 touch-none overflow-hidden rounded-md border border-border bg-card/90 p-1 shadow-sm sm:block",
        local.class
      )}
      {...rest}
    >
      <svg
        ref={svgRef}
        viewBox={`${area().x} ${area().y} ${area().width} ${area().height}`}
        class="size-full cursor-pointer"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          centerAt(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) centerAt(event);
        }}
      >
        <For each={editor.graph.groups().filter((group) => group.collapsed)}>
          {(group) => {
            const box = createMemo(() => editor.getGroupBounds(group));
            return (
              <rect
                x={box().x}
                y={box().y}
                width={box().width}
                height={box().height}
                rx="8"
                class={editor.isGroupSelected(group.id) ? "fill-primary" : "fill-primary/50"}
              />
            );
          }}
        </For>
        <For each={editor.graph.nodes().filter((node) => !editor.getCollapsedGroup(node.id))}>
          {(node) => (
            <rect
              x={node.position.x}
              y={node.position.y}
              width={(editor.geometry[node.id] ?? DEFAULT_NODE_SIZE).width}
              height={(editor.geometry[node.id] ?? DEFAULT_NODE_SIZE).height}
              rx="8"
              class={editor.graph.isNodeSelected(node.id) ? "fill-primary" : "fill-muted-foreground/40"}
            />
          )}
        </For>
        <rect
          x={view().x}
          y={view().y}
          width={view().width}
          height={view().height}
          vector-effect="non-scaling-stroke"
          stroke-width="1.5"
          class="fill-primary/5 stroke-primary"
        />
      </svg>
    </div>
  );
};

export interface NodeEditorAddMenuProps {
  /** Button text. Defaults to "Add node". */
  label?: string;
  /** Called with the ID of the new node */
  onAdd?: (id: string) => void;
  class?: string;
}

/** Menu that places one of the editor's node templates in the center of the view. */
export const NodeEditorAddMenu: Component<NodeEditorAddMenuProps> = (props) => {
  const editor = useNodeEditor();

  return (
    <DropdownMenu placement="bottom-start">
      <DropdownMenuTrigger
        as={Button}
        variant="outline"
        size="sm"
        class={cn("absolute left-3 top-3 z-20", props.class)}
      >
        <Plus />
        {props.label ?? "Add node"}
      </DropdownMenuTrigger>
      <DropdownMenuContent class="w-60">
        <For each={editor.templates()}>
          {(template) => (
            <DropdownMenuItem
              class="gap-3"
              onSelect={() => {
                const id = editor.addFromTemplate(template);
                props.onAdd?.(id);
              }}
            >
              <Show when={template.icon}>
                <Dynamic component={template.icon} class="size-4 shrink-0 text-primary" />
              </Show>
              <span class="min-w-0">
                <span class="block font-medium">{template.label}</span>
                <Show when={template.description}>
                  <span class="block truncate text-xs text-muted-foreground">
                    {template.description}
                  </span>
                </Show>
              </span>
            </DropdownMenuItem>
          )}
        </For>
        <DropdownMenuItem class="gap-3" onSelect={() => editor.addNote()}>
          <StickyNote class="size-4 shrink-0 text-primary" />
          <span class="min-w-0">
            <span class="block font-medium">Note</span>
            <span class="block truncate text-xs text-muted-foreground">
              Documents a part of the workflow
            </span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
