import { batch, createSignal, untrack, type Accessor } from "solid-js";
import { createStore, reconcile, unwrap } from "solid-js/store";
import { createUndoRedo } from "./create-undo-redo";

export interface NodePosition {
  x: number;
  y: number;
}

export interface NodeSize {
  width: number;
  height: number;
}

export interface GraphNode<T = Record<string, unknown>> {
  id: string;
  /** Free-form node kind, e.g. "trigger" or "http" */
  type?: string;
  /** Top-left corner in canvas coordinates */
  position: NodePosition;
  data: T;
  /** Size of a resizable node such as a note. Other nodes take the size of their content. */
  size?: NodeSize;
  /** Marks a node that should be skipped when the graph runs */
  disabled?: boolean;
  /** ID of the group the node belongs to */
  groupId?: string;
}

export interface GraphGroup {
  id: string;
  label: string;
  /** Shows the group as a single card */
  collapsed?: boolean;
  /** Nodes that moved closer when the group collapsed and move back when it opens */
  pulledIn?: string[];
}

export interface GraphConnection {
  source: string;
  /** Output handle ID, for nodes with more than one output */
  sourceHandle?: string;
  target: string;
  /** Input handle ID, for nodes with more than one input */
  targetHandle?: string;
}

export interface GraphEdge extends GraphConnection {
  id: string;
}

/** Connection to a node that is being added. The missing end is the new node. */
export type NewNodeConnection = Omit<GraphConnection, "target"> | Omit<GraphConnection, "source">;

export interface NodeGraphValue<T = Record<string, unknown>> {
  nodes: GraphNode<T>[];
  edges: GraphEdge[];
  /** Only affects how the graph is displayed */
  groups?: GraphGroup[];
}

export interface NodeGraphChangeOptions {
  /** Apply the change without a history entry. Call `commit()` once the interaction ends. */
  transient?: boolean;
}

export type GetNodeSize = (id: string) => NodeSize | undefined;

export interface NodeGraphLayoutOptions {
  /** Nodes to arrange. Defaults to all nodes. */
  ids?: string[];
  /** Size of a node. Defaults to 208 by 64 pixels. */
  getSize?: GetNodeSize;
  /** Horizontal space between columns. Defaults to 80. */
  columnGap?: number;
  /** Vertical space between nodes. Defaults to 40. */
  rowGap?: number;
}

export interface CreateNodeGraphOptions<T> {
  /** Initial nodes */
  nodes?: GraphNode<T>[];
  /** Initial edges */
  edges?: GraphEdge[];
  /** Initial groups. Nodes refer to them with groupId. */
  groups?: GraphGroup[];
  /** Maximum number of undo steps. Defaults to 50. */
  maxHistory?: number;
  /** Extra connection rule. Self-connections and duplicates are always rejected. */
  isValidConnection?: (connection: GraphConnection, graph: NodeGraphValue<T>) => boolean;
  /** Called with a plain copy of the graph after every committed change, undo, and redo */
  onChange?: (graph: NodeGraphValue<T>) => void;
}

export interface CreateNodeGraphReturn<T> {
  nodes: Accessor<GraphNode<T>[]>;
  edges: Accessor<GraphEdge[]>;
  /** Find a node by ID */
  getNode: (id: string) => GraphNode<T> | undefined;
  /**
   * Add a node and return its ID. An ID is generated when omitted. Pass a connection to
   * link the new node in the same undo step; an invalid connection is skipped.
   */
  addNode: (
    node: Omit<GraphNode<T>, "id"> & { id?: string },
    connection?: NewNodeConnection
  ) => string;
  /** Merge a partial update into a node's data */
  updateNodeData: (id: string, patch: Partial<T>, options?: NodeGraphChangeOptions) => void;
  /** Set node positions, keyed by node ID */
  moveNodes: (positions: Record<string, NodePosition>, options?: NodeGraphChangeOptions) => void;
  /** Set the size of a resizable node */
  resizeNode: (id: string, size: NodeSize, options?: NodeGraphChangeOptions) => void;
  /** Copy nodes and the edges between them, select the copies, and return their IDs */
  duplicateNodes: (ids: string[]) => string[];
  /** Plain copy of nodes and the edges between them */
  copyNodes: (ids: string[]) => NodeGraphValue<T>;
  /**
   * Add copied nodes with new IDs, select them, and return their IDs. The position sets their
   * top-left corner; without it they are placed next to the originals.
   */
  pasteNodes: (value: NodeGraphValue<T>, position?: NodePosition) => string[];
  groups: Accessor<GraphGroup[]>;
  getGroupNodes: (groupId: string) => GraphNode<T>[];
  /**
   * Put at least two nodes into a new collapsed group and return its ID. Nodes leave their
   * previous group. Pass getSize to close the gap next to the collapsed group precisely.
   */
  groupNodes: (ids: string[], options?: { label?: string; getSize?: GetNodeSize }) => string | null;
  /** Take nodes out of their groups. Groups without nodes are removed. */
  ungroupNodes: (ids: string[], options?: { getSize?: GetNodeSize }) => void;
  renameGroup: (groupId: string, label: string) => void;
  /** Open or collapse a group and move the nodes to its right to fit */
  setGroupCollapsed: (
    groupId: string,
    collapsed: boolean,
    options?: { getSize?: GetNodeSize }
  ) => void;
  /** Turn nodes on or off without removing them */
  setNodesDisabled: (ids: string[], disabled: boolean) => void;
  /** Arrange nodes in columns that follow the direction of their edges */
  layout: (options?: NodeGraphLayoutOptions) => void;
  /** Remove nodes together with their edges */
  removeNodes: (ids: string[]) => void;
  /**
   * Place a new node on an edge. The edge then ends at the new node, and a second edge leads
   * on to the previous target. Returns the node ID, or null when the edge does not exist or
   * one of the connections is not valid.
   */
  insertNode: (
    edgeId: string,
    node: Omit<GraphNode<T>, "id"> & { id?: string },
    handles?: { input?: string; output?: string }
  ) => string | null;
  /** Remove all edges of the given nodes */
  disconnectNodes: (ids: string[]) => void;
  /**
   * Whether a connection would be accepted by `connect`, or by `reconnect` when the ID of the
   * edge being replaced is given
   */
  canConnect: (connection: GraphConnection, replacedEdgeId?: string) => boolean;
  /** Move an existing edge to other nodes or handles. Returns false when it is not valid. */
  reconnect: (edgeId: string, connection: GraphConnection) => boolean;
  /** Add an edge. Returns its ID, or null when the connection is not valid. */
  connect: (connection: GraphConnection) => string | null;
  removeEdges: (ids: string[]) => void;
  /** Save pending transient changes as one undo step */
  commit: () => void;
  /** Discard pending transient changes */
  rollback: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: Accessor<boolean>;
  canRedo: Accessor<boolean>;
  selectedNodeIds: Accessor<string[]>;
  selectedEdgeIds: Accessor<string[]>;
  isNodeSelected: (id: string) => boolean;
  isEdgeSelected: (id: string) => boolean;
  /** Replace the selection */
  select: (selection: { nodes?: string[]; edges?: string[] }) => void;
  /** Add a node to the selection, or remove it when already selected */
  toggleNodeSelection: (id: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  /** Remove all selected nodes and edges as one undo step */
  removeSelected: () => void;
  /** Plain copy of the graph, ready for JSON.stringify */
  toJSON: () => NodeGraphValue<T>;
  /** Replace the graph and clear history and selection */
  load: (graph: NodeGraphValue<T>) => void;
}

const PASTE_OFFSET = 32;
const DEFAULT_NODE_SIZE: NodeSize = { width: 208, height: 64 };
const GROUP_PADDING = { side: 24, top: 56, bottom: 24 };
const COLLAPSED_GROUP_SIZE: NodeSize = { width: 208, height: 72 };

/** Frame around the nodes of an open group, or the card of a collapsed one. */
export function getGroupBox(
  nodes: Pick<GraphNode<unknown>, "id" | "position">[],
  collapsed: boolean,
  getSize?: GetNodeSize
): NodePosition & NodeSize {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { id, position } of nodes) {
    const size = getSize?.(id) ?? DEFAULT_NODE_SIZE;
    left = Math.min(left, position.x);
    top = Math.min(top, position.y);
    right = Math.max(right, position.x + size.width);
    bottom = Math.max(bottom, position.y + size.height);
  }
  const frame = {
    x: left - GROUP_PADDING.side,
    y: top - GROUP_PADDING.top,
    width: right - left + GROUP_PADDING.side * 2,
    height: bottom - top + GROUP_PADDING.top + GROUP_PADDING.bottom,
  };
  if (!collapsed) return frame;
  return {
    x: frame.x,
    y: Math.round((top + bottom - COLLAPSED_GROUP_SIZE.height) / 2),
    ...COLLAPSED_GROUP_SIZE,
  };
}

/** Copies plain objects and arrays, so store updates never leak into history snapshots. */
function clonePlain<V>(value: V): V {
  if (Array.isArray(value)) return value.map(clonePlain) as V;
  if (value !== null && typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype === Object.prototype || prototype === null) {
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, clonePlain(entry)])
      ) as V;
    }
  }
  return value;
}

function withoutGroup<T>(node: GraphNode<T>): GraphNode<T> {
  const { groupId: _, ...rest } = node;
  return rest;
}

function createUniqueId(prefix: string, items: { id: string }[]): string {
  const used = new Set(items.map((item) => item.id));
  let index = items.length + 1;
  while (used.has(`${prefix}-${index}`)) index++;
  return `${prefix}-${index}`;
}

/** Places every node one column after its furthest predecessor, one connected group at a time. */
function getLayeredPositions<T>(
  nodes: GraphNode<T>[],
  allEdges: GraphEdge[],
  options: NodeGraphLayoutOptions
): Record<string, NodePosition> {
  const { columnGap = 80, rowGap = 40 } = options;
  const getSize = (id: string) => options.getSize?.(id) ?? DEFAULT_NODE_SIZE;
  const positions: Record<string, NodePosition> = {};
  if (nodes.length === 0) return positions;

  const ids = new Set(nodes.map((node) => node.id));
  const edges = allEdges.filter((edge) => ids.has(edge.source) && ids.has(edge.target));
  const outgoing = (id: string) => edges.filter((edge) => edge.source === id);

  /* Edges that close a loop are ignored, otherwise the columns would never settle. */
  const loops = new Set<GraphEdge>();
  const state = new Map<string, "open" | "done">();
  const order: string[] = [];
  const visit = (id: string) => {
    state.set(id, "open");
    for (const edge of outgoing(id)) {
      if (state.get(edge.target) === "open") loops.add(edge);
      else if (!state.has(edge.target)) visit(edge.target);
    }
    state.set(id, "done");
    order.unshift(id);
  };
  const hasIncoming = new Set(edges.map((edge) => edge.target));
  const byStart = [...nodes].sort(
    (a, b) => Number(hasIncoming.has(a.id)) - Number(hasIncoming.has(b.id))
  );
  for (const node of byStart) if (!state.has(node.id)) visit(node.id);

  const columnOf = new Map(order.map((id) => [id, 0]));
  for (const id of order) {
    for (const edge of outgoing(id)) {
      if (loops.has(edge)) continue;
      columnOf.set(edge.target, Math.max(columnOf.get(edge.target)!, columnOf.get(id)! + 1));
    }
  }

  const left = Math.min(...nodes.map((node) => node.position.x));
  let top = Math.min(...nodes.map((node) => node.position.y));
  const placed = new Set<string>();

  for (const node of nodes) {
    if (placed.has(node.id)) continue;
    const group = new Set([node.id]);
    for (const id of group) {
      for (const edge of edges) {
        if (edge.source === id) group.add(edge.target);
        if (edge.target === id) group.add(edge.source);
      }
    }

    const columns: string[][] = [];
    for (const { id } of nodes) {
      if (group.has(id)) (columns[columnOf.get(id)!] ??= []).push(id);
    }
    const filled = columns.filter(Boolean);

    /* Sorting by the position of the predecessors keeps edges from crossing. */
    const rank = new Map<string, number>();
    for (const column of filled) {
      const weight = new Map(
        column.map((id, index) => {
          const ranks = edges.flatMap((edge, edgeIndex) =>
            edge.target === id && rank.has(edge.source)
              ? [rank.get(edge.source)! + edgeIndex / (edges.length + 1)]
              : []
          );
          const sum = ranks.reduce((total, value) => total + value, 0);
          return [id, ranks.length > 0 ? sum / ranks.length : index];
        })
      );
      column.sort((a, b) => weight.get(a)! - weight.get(b)!);
      column.forEach((id, index) => rank.set(id, index));
    }

    const getHeight = (column: string[]) =>
      column.reduce((total, id) => total + getSize(id).height + rowGap, -rowGap);
    const groupHeight = Math.max(...filled.map(getHeight));
    let x = left;
    for (const column of filled) {
      let y = top + (groupHeight - getHeight(column)) / 2;
      for (const id of column) {
        positions[id] = { x: Math.round(x), y: Math.round(y) };
        placed.add(id);
        y += getSize(id).height + rowGap;
      }
      x += Math.max(...column.map((id) => getSize(id).width)) + columnGap;
    }
    top += groupHeight + rowGap * 2;
  }
  return positions;
}

/**
 * SolidJS reactive primitive for the state of a node-based editor: nodes, edges,
 * selection, connection rules, undo/redo, and JSON serialization.
 */
export function createNodeGraph<T = Record<string, unknown>>(
  options: CreateNodeGraphOptions<T> = {}
): CreateNodeGraphReturn<T> {
  type Graph = NodeGraphValue<T> & { groups: GraphGroup[] };

  /** Removes empty groups and references to missing ones. */
  const normalize = (graph: NodeGraphValue<T>): Graph => {
    const used = new Set(graph.nodes.map((node) => node.groupId));
    const groups = (graph.groups ?? []).filter((group) => used.has(group.id));
    const known = new Set(groups.map((group) => group.id));
    const nodes = graph.nodes.map((node) =>
      node.groupId === undefined || known.has(node.groupId) ? node : withoutGroup(node)
    );
    return { nodes, edges: graph.edges, groups };
  };

  const initial = normalize(
    clonePlain({
      nodes: options.nodes ?? [],
      edges: options.edges ?? [],
      groups: options.groups ?? [],
    })
  );

  const history = createUndoRedo<Graph>(initial, {
    maxHistory: options.maxHistory,
  });
  const [store, setStore] = createStore<Graph>(clonePlain(initial));
  const [selectedNodeIds, setSelectedNodeIds] = createSignal<string[]>([]);
  const [selectedEdgeIds, setSelectedEdgeIds] = createSignal<string[]>([]);
  const [isDirty, setIsDirty] = createSignal(false);

  const snapshot = (): Graph => clonePlain(unwrap(store));

  /** Graph for saving, without the groups key when there are none. */
  const toJSON = (): NodeGraphValue<T> => {
    const { groups, ...graph } = snapshot();
    return groups.length > 0 ? { ...graph, groups } : graph;
  };

  const transact = <R>(fn: () => R): R => untrack(() => batch(fn));

  /** Reconciles by ID, so unchanged nodes keep their identity and DOM. */
  const render = (graph: Graph) => {
    const next = clonePlain(graph);
    setStore("nodes", reconcile(next.nodes, { key: "id" }));
    setStore("edges", reconcile(next.edges, { key: "id" }));
    setStore("groups", reconcile(next.groups, { key: "id" }));
    setIsDirty(false);

    const nodeIds = new Set(next.nodes.map((node) => node.id));
    const edgeIds = new Set(next.edges.map((edge) => edge.id));
    if (selectedNodeIds().some((id) => !nodeIds.has(id))) {
      setSelectedNodeIds((ids) => ids.filter((id) => nodeIds.has(id)));
    }
    if (selectedEdgeIds().some((id) => !edgeIds.has(id))) {
      setSelectedEdgeIds((ids) => ids.filter((id) => edgeIds.has(id)));
    }
  };

  const notify = () => options.onChange?.(toJSON());

  /** Saves a new state. Groups are kept unless the change includes them. */
  const apply = (change: NodeGraphValue<T>) => {
    const graph = normalize({ groups: snapshot().groups, ...change });
    transact(() => {
      history.set(graph);
      render(graph);
    });
    notify();
  };

  const commit = () => {
    if (untrack(isDirty)) apply(snapshot());
  };

  const rollback = () => {
    if (untrack(isDirty)) transact(() => render(history.state()));
  };

  const finishChange = (changeOptions?: NodeGraphChangeOptions) => {
    setIsDirty(true);
    if (!changeOptions?.transient) commit();
  };

  const createEdge = (connection: GraphConnection, edges: GraphEdge[]): GraphEdge => {
    const { source, sourceHandle, target, targetHandle } = connection;
    const edge: GraphEdge = { id: createUniqueId("edge", edges), source, target };
    if (sourceHandle !== undefined) edge.sourceHandle = sourceHandle;
    if (targetHandle !== undefined) edge.targetHandle = targetHandle;
    return edge;
  };

  const isConnectionAllowed = (
    connection: GraphConnection,
    graph: NodeGraphValue<T>
  ): boolean => {
    const { source, target, sourceHandle, targetHandle } = connection;
    if (source === target) return false;
    if (!graph.nodes.some((node) => node.id === source)) return false;
    if (!graph.nodes.some((node) => node.id === target)) return false;

    const isDuplicate = graph.edges.some(
      (edge) =>
        edge.source === source &&
        edge.target === target &&
        edge.sourceHandle === sourceHandle &&
        edge.targetHandle === targetHandle
    );
    if (isDuplicate) return false;
    return options.isValidConnection?.({ source, sourceHandle, target, targetHandle }, clonePlain(graph)) ?? true;
  };

  const addNode: CreateNodeGraphReturn<T>["addNode"] = (node, connection) => {
    const graph = snapshot();
    const id = node.id ?? createUniqueId("node", graph.nodes);
    if (graph.nodes.some((existing) => existing.id === id)) {
      throw new Error(`A node with the ID "${id}" already exists.`);
    }
    const next = {
      nodes: [...graph.nodes, clonePlain({ ...node, id }) as GraphNode<T>],
      edges: graph.edges,
    };
    if (connection) {
      const edge = createEdge({ source: id, target: id, ...connection }, graph.edges);
      if (isConnectionAllowed(edge, next)) next.edges = [...graph.edges, edge];
    }
    apply(next);
    return id;
  };

  const copyNodes = (ids: string[]): NodeGraphValue<T> => {
    const graph = snapshot();
    /* A group is only copied as a whole. Single nodes are copied without it. */
    const groups = graph.groups.filter((group) =>
      graph.nodes.every((node) => node.groupId !== group.id || ids.includes(node.id))
    );
    const copy = normalize({
      nodes: graph.nodes.filter((node) => ids.includes(node.id)),
      edges: graph.edges.filter((edge) => ids.includes(edge.source) && ids.includes(edge.target)),
      groups: groups.map(({ pulledIn: _, ...group }) => group),
    });
    return copy.groups.length > 0 ? copy : { nodes: copy.nodes, edges: copy.edges };
  };

  const pasteNodes = (value: NodeGraphValue<T>, position?: NodePosition): string[] => {
    if (value.nodes.length === 0) return [];
    const graph = snapshot();
    const nodes = [...graph.nodes];
    const edges = [...graph.edges];
    const groups = [...graph.groups];
    const newIds = new Map<string, string>();
    const newGroupIds = new Map<string, string>();
    for (const group of value.groups ?? []) {
      const id = createUniqueId("group", groups);
      newGroupIds.set(group.id, id);
      groups.push({ ...clonePlain(group), id });
    }
    const left = Math.min(...value.nodes.map((node) => node.position.x));
    const top = Math.min(...value.nodes.map((node) => node.position.y));
    const dx = position ? position.x - left : PASTE_OFFSET;
    const dy = position ? position.y - top : PASTE_OFFSET;

    for (const node of value.nodes) {
      const id = createUniqueId("node", nodes);
      newIds.set(node.id, id);
      const groupId = node.groupId && newGroupIds.get(node.groupId);
      nodes.push({
        ...withoutGroup(clonePlain(node)),
        id,
        position: { x: node.position.x + dx, y: node.position.y + dy },
        ...(groupId ? { groupId } : {}),
      });
    }
    for (const edge of value.edges) {
      const source = newIds.get(edge.source);
      const target = newIds.get(edge.target);
      if (source && target) edges.push(createEdge({ ...edge, source, target }, edges));
    }

    const pastedIds = [...newIds.values()];
    batch(() => {
      apply({ nodes, edges, groups });
      select({ nodes: pastedIds });
    });
    return pastedIds;
  };

  const setNodesDisabled = (ids: string[], disabled: boolean) => {
    const graph = snapshot();
    const isChanged = (node: GraphNode<T>) =>
      ids.includes(node.id) && Boolean(node.disabled) !== disabled;
    if (!graph.nodes.some(isChanged)) return;

    const nodes = graph.nodes.map((node) => {
      if (!isChanged(node)) return node;
      const { disabled: _, ...rest } = node;
      return disabled ? { ...rest, disabled } : rest;
    });
    apply({ ...graph, nodes });
  };

  const layout = (layoutOptions: NodeGraphLayoutOptions = {}) => {
    const graph = snapshot();
    const { ids, getSize } = layoutOptions;
    const isIncluded = (node: GraphNode<T>) => ids?.includes(node.id) ?? true;
    const positions: Record<string, NodePosition> = {};

    /* Groups are arranged inside first and then take part as a single block. */
    const blocks = graph.nodes.filter((node) => node.groupId === undefined && isIncluded(node));
    const sizes = new Map<string, NodeSize>();
    const boxes = new Map<string, NodePosition>();
    for (const group of graph.groups) {
      const members = graph.nodes.filter((node) => node.groupId === group.id);
      const inner = getLayeredPositions(members.filter(isIncluded), graph.edges, layoutOptions);
      for (const node of members) node.position = inner[node.id] ?? node.position;
      const box = getGroupBox(members, Boolean(group.collapsed), getSize);
      boxes.set(group.id, box);
      sizes.set(group.id, box);
      blocks.push({ id: group.id, position: { x: box.x, y: box.y }, data: {} as T });
    }

    const blockOf = new Map(graph.nodes.map((node) => [node.id, node.groupId ?? node.id]));
    const edges = graph.edges
      .map((edge) => ({
        ...edge,
        source: blockOf.get(edge.source)!,
        target: blockOf.get(edge.target)!,
      }))
      .filter((edge) => edge.source !== edge.target);
    const arranged = getLayeredPositions(blocks, edges, {
      ...layoutOptions,
      getSize: (id) => sizes.get(id) ?? getSize?.(id),
    });

    for (const node of graph.nodes) {
      const box = node.groupId === undefined ? undefined : boxes.get(node.groupId);
      if (box) {
        const target = arranged[node.groupId!];
        positions[node.id] = {
          x: node.position.x + target.x - box.x,
          y: node.position.y + target.y - box.y,
        };
      } else if (arranged[node.id]) {
        positions[node.id] = arranged[node.id];
      }
    }
    moveNodes(positions);
  };

  /** Changes the state of a group and moves the blocks to its right by the change in width. */
  const withGroupCollapsed = (
    graph: Graph,
    groupId: string,
    collapsed: boolean,
    getSize?: GetNodeSize
  ): Graph => {
    const group = graph.groups.find((item) => item.id === groupId);
    if (!group || Boolean(group.collapsed) === collapsed) return graph;

    const membersOf = (id: string) => graph.nodes.filter((node) => node.groupId === id);
    const frame = getGroupBox(membersOf(groupId), false, getSize);
    const card = getGroupBox(membersOf(groupId), true, getSize);
    const difference = frame.width - card.width;

    const blocks = [
      ...graph.nodes
        .filter((node) => node.groupId === undefined)
        .map((node) => ({
          ids: [node.id],
          box: { ...node.position, ...(getSize?.(node.id) ?? DEFAULT_NODE_SIZE) },
        })),
      ...graph.groups
        .filter((item) => item.id !== groupId)
        .map((item) => ({
          ids: membersOf(item.id).map((node) => node.id),
          box: getGroupBox(membersOf(item.id), Boolean(item.collapsed), getSize),
        })),
    ];

    const moved = new Set<string>();
    for (const { ids, box } of blocks) {
      const isMoved = collapsed
        ? box.x >= frame.x + frame.width
        : box.x >= card.x + card.width &&
          (ids.some((id) => group.pulledIn?.includes(id)) ||
            (box.x < frame.x + frame.width &&
              box.y < frame.y + frame.height &&
              box.y + box.height > frame.y));
      if (isMoved) ids.forEach((id) => moved.add(id));
    }

    const { collapsed: _, pulledIn: __, ...open } = group;
    const next = collapsed ? { ...open, collapsed, pulledIn: [...moved] } : open;
    return {
      ...graph,
      nodes: graph.nodes.map((node) => {
        if (!moved.has(node.id)) return node;
        const x = node.position.x + (collapsed ? -difference : difference);
        return { ...node, position: { x, y: node.position.y } };
      }),
      groups: graph.groups.map((item) => (item.id === groupId ? next : item)),
    };
  };

  const setGroupCollapsed: CreateNodeGraphReturn<T>["setGroupCollapsed"] = (
    groupId,
    collapsed,
    groupOptions
  ) => {
    const graph = snapshot();
    const next = withGroupCollapsed(graph, groupId, collapsed, groupOptions?.getSize);
    if (next !== graph) apply(next);
  };

  /** Takes nodes out of their groups. Collapsed groups are opened first to make room. */
  const withoutGroups = (graph: Graph, ids: string[], getSize?: GetNodeSize): Graph => {
    const groupIds = new Set(
      graph.nodes.flatMap((node) => (ids.includes(node.id) && node.groupId ? [node.groupId] : []))
    );
    let next = graph;
    for (const groupId of groupIds) next = withGroupCollapsed(next, groupId, false, getSize);
    return normalize({
      ...next,
      nodes: next.nodes.map((node) => (ids.includes(node.id) ? withoutGroup(node) : node)),
    });
  };

  const groupNodes: CreateNodeGraphReturn<T>["groupNodes"] = (ids, groupOptions = {}) => {
    const { label, getSize } = groupOptions;
    const graph = withoutGroups(snapshot(), ids, getSize);
    if (graph.nodes.filter((node) => ids.includes(node.id)).length < 2) return null;

    const id = createUniqueId("group", graph.groups);
    const next = {
      ...graph,
      nodes: graph.nodes.map((node) => (ids.includes(node.id) ? { ...node, groupId: id } : node)),
      groups: [...graph.groups, { id, label: label ?? `Group ${graph.groups.length + 1}` }],
    };
    apply(withGroupCollapsed(next, id, true, getSize));
    return id;
  };

  const ungroupNodes: CreateNodeGraphReturn<T>["ungroupNodes"] = (ids, groupOptions) => {
    const graph = snapshot();
    if (!graph.nodes.some((node) => node.groupId !== undefined && ids.includes(node.id))) return;
    apply(withoutGroups(graph, ids, groupOptions?.getSize));
  };

  const renameGroup = (groupId: string, label: string) => {
    const graph = snapshot();
    if (!graph.groups.some((group) => group.id === groupId && group.label !== label)) return;
    apply({
      ...graph,
      groups: graph.groups.map((group) => (group.id === groupId ? { ...group, label } : group)),
    });
  };

  const updateNodeData: CreateNodeGraphReturn<T>["updateNodeData"] = (id, patch, changeOptions) => {
    const index = unwrap(store).nodes.findIndex((node) => node.id === id);
    if (index === -1) return;
    const data = clonePlain({ ...unwrap(store).nodes[index].data, ...patch }) as T;
    setStore("nodes", index, "data" as never, reconcile(data) as never);
    finishChange(changeOptions);
  };

  const moveNodes: CreateNodeGraphReturn<T>["moveNodes"] = (positions, changeOptions) => {
    let moved = false;
    batch(() => {
      unwrap(store).nodes.forEach((node, index) => {
        const next = positions[node.id];
        if (!next || (next.x === node.position.x && next.y === node.position.y)) return;
        moved = true;
        setStore("nodes", index, "position", { x: next.x, y: next.y });
      });
    });
    if (moved) finishChange(changeOptions);
  };

  const resizeNode: CreateNodeGraphReturn<T>["resizeNode"] = (id, size, changeOptions) => {
    const index = unwrap(store).nodes.findIndex((node) => node.id === id);
    if (index === -1) return;
    const current = unwrap(store).nodes[index].size;
    if (current?.width === size.width && current.height === size.height) return;
    setStore("nodes", index, "size", { width: size.width, height: size.height });
    finishChange(changeOptions);
  };

  const remove = (nodeIds: string[], edgeIds: string[]) => {
    const removedNodes = new Set(nodeIds);
    const removedEdges = new Set(edgeIds);
    const graph = snapshot();
    const nodes = graph.nodes.filter((node) => !removedNodes.has(node.id));
    const edges = graph.edges.filter(
      (edge) =>
        !removedEdges.has(edge.id) &&
        !removedNodes.has(edge.source) &&
        !removedNodes.has(edge.target)
    );
    if (nodes.length === graph.nodes.length && edges.length === graph.edges.length) return;
    apply({ nodes, edges });
  };

  const canConnect = (connection: GraphConnection, replacedEdgeId?: string) =>
    isConnectionAllowed(connection, {
      nodes: store.nodes,
      edges: store.edges.filter((edge) => edge.id !== replacedEdgeId),
    });

  const reconnect = (edgeId: string, connection: GraphConnection): boolean => {
    const graph = snapshot();
    const index = graph.edges.findIndex((edge) => edge.id === edgeId);
    if (index === -1 || !untrack(() => canConnect(connection, edgeId))) return false;

    const next = { ...createEdge(connection, graph.edges), id: edgeId };
    const { source, sourceHandle, target, targetHandle } = graph.edges[index];
    const isUnchanged =
      next.source === source &&
      next.sourceHandle === sourceHandle &&
      next.target === target &&
      next.targetHandle === targetHandle;
    if (isUnchanged) return true;

    apply({ ...graph, edges: graph.edges.map((edge) => (edge.id === edgeId ? next : edge)) });
    return true;
  };

  const insertNode: CreateNodeGraphReturn<T>["insertNode"] = (edgeId, node, handles) => {
    const graph = snapshot();
    const edge = graph.edges.find((item) => item.id === edgeId);
    if (!edge) return null;

    const id = node.id ?? createUniqueId("node", graph.nodes);
    if (graph.nodes.some((existing) => existing.id === id)) return null;
    const groupOf = (nodeId: string) =>
      graph.nodes.find((item) => item.id === nodeId)?.groupId;
    const groupId = groupOf(edge.source) === groupOf(edge.target) ? groupOf(edge.source) : undefined;
    const added = clonePlain({ ...node, id }) as GraphNode<T>;
    const nodes = [...graph.nodes, groupId ? { ...added, groupId } : added];
    const others = graph.edges.filter((item) => item.id !== edgeId);
    const { source, sourceHandle, target, targetHandle } = edge;

    const incoming = {
      ...createEdge({ source, sourceHandle, target: id, targetHandle: handles?.input }, others),
      id: edgeId,
    };
    if (!isConnectionAllowed(incoming, { nodes, edges: others })) return null;
    const edges = [...others, incoming];
    const outgoing = createEdge(
      { source: id, sourceHandle: handles?.output, target, targetHandle },
      edges
    );
    if (!isConnectionAllowed(outgoing, { nodes, edges })) return null;

    apply({ nodes, edges: [...edges, outgoing] });
    return id;
  };

  const connect = (connection: GraphConnection): string | null => {
    if (!untrack(() => canConnect(connection))) return null;
    const graph = snapshot();
    const edge = createEdge(connection, graph.edges);
    apply({ ...graph, edges: [...graph.edges, edge] });
    return edge.id;
  };

  const travel = (step: () => void, isAvailable: Accessor<boolean>) => {
    commit();
    if (!untrack(isAvailable)) return;
    transact(() => {
      step();
      render(history.state());
    });
    notify();
  };

  const select: CreateNodeGraphReturn<T>["select"] = (selection) => {
    batch(() => {
      setSelectedNodeIds(selection.nodes ?? []);
      setSelectedEdgeIds(selection.edges ?? []);
    });
  };

  return {
    nodes: () => store.nodes,
    edges: () => store.edges,
    groups: () => store.groups,
    getGroupNodes: (groupId) => store.nodes.filter((node) => node.groupId === groupId),
    groupNodes,
    ungroupNodes,
    renameGroup,
    setGroupCollapsed,
    getNode: (id) => store.nodes.find((node) => node.id === id),
    addNode,
    updateNodeData,
    moveNodes,
    resizeNode,
    duplicateNodes: (ids) => pasteNodes(copyNodes(ids)),
    copyNodes,
    pasteNodes,
    setNodesDisabled,
    layout,
    insertNode,
    disconnectNodes: (ids) =>
      remove(
        [],
        unwrap(store)
          .edges.filter((edge) => ids.includes(edge.source) || ids.includes(edge.target))
          .map((edge) => edge.id)
      ),
    removeNodes: (ids) => remove(ids, []),
    canConnect,
    reconnect,
    connect,
    removeEdges: (ids) => remove([], ids),
    commit,
    rollback,
    undo: () => travel(history.undo, history.canUndo),
    redo: () => travel(history.redo, history.canRedo),
    canUndo: () => isDirty() || history.canUndo(),
    canRedo: () => !isDirty() && history.canRedo(),
    selectedNodeIds,
    selectedEdgeIds,
    isNodeSelected: (id) => selectedNodeIds().includes(id),
    isEdgeSelected: (id) => selectedEdgeIds().includes(id),
    select,
    toggleNodeSelection: (id) =>
      setSelectedNodeIds((ids) =>
        ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]
      ),
    selectAll: () => select({ nodes: unwrap(store).nodes.map((node) => node.id) }),
    clearSelection: () => select({}),
    removeSelected: () => remove(untrack(selectedNodeIds), untrack(selectedEdgeIds)),
    toJSON,
    load: (graph) => {
      const next = normalize(clonePlain(graph));
      transact(() => {
        history.reset(next);
        render(next);
        select({});
      });
      notify();
    },
  };
}
