import { createContext, useContext, type Accessor, type Component } from "solid-js";
import type {
  CreateNodeGraphReturn,
  GraphGroup,
  NewNodeConnection,
  NodePosition,
  NodeSize,
} from "@/hooks/create-node-graph";
import type { CreatePanZoomReturn } from "@/hooks/create-pan-zoom";

export const DRAG_THRESHOLD = 3;
export const KEYBOARD_STEP = 10;
export const DEFAULT_NODE_SIZE = { width: 208, height: 64 };

export type NodeHandleType = "source" | "target";

export type NodeStatus = "idle" | "running" | "success" | "error";

export interface HandleRef {
  nodeId: string;
  type: NodeHandleType;
  handleId?: string;
}

export interface NodeGeometry {
  width: number;
  height: number;
  /** Handle centers relative to the node's top-left corner */
  handles: Record<string, NodePosition>;
}

export interface Bounds {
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

export interface PickerRequest {
  /** Handle the new node gets connected to */
  from?: HandleRef;
  /** Edge the new node gets inserted into */
  edgeId?: string;
  /** Canvas position of the pointer */
  point: NodePosition;
  /** Viewport position of the pointer */
  anchor: NodePosition;
}

export interface MenuTarget {
  type: "canvas" | "node" | "edge" | "group";
  id?: string;
  /** Canvas position of the pointer */
  point: NodePosition;
}

export interface NodeEditorContextValue {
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
  /** Handles of the nodes in a group, best match for a connection from outside first */
  getGroupHandles: (groupId: string, type: NodeHandleType) => HandleRef[];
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

export const NodeEditorContext = createContext<NodeEditorContextValue>();

export const NodeContext = createContext<{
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

export function useNode() {
  const context = useContext(NodeContext);
  if (!context) throw new Error("<NodeHandle> must be rendered inside a node.");
  return context;
}

export const getHandleKey = (type: NodeHandleType, handleId?: string) => `${type}:${handleId ?? ""}`;

/** Templates that have the handles the new node needs for its connections. */
export function getCompatibleTemplates<T>(templates: NodeTemplate<T>[], from?: HandleRef) {
  return templates.filter(
    (item) =>
      (from?.type === "target" || item.input !== false) &&
      (from?.type === "source" || item.output !== false)
  );
}

export function isEditable(target: Element): boolean {
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}
