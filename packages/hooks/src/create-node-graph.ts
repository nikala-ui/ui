import { batch, createSignal, untrack, type Accessor } from "solid-js";
import { createStore, reconcile, unwrap } from "solid-js/store";
import { createUndoRedo } from "./create-undo-redo";

export interface NodePosition {
  x: number;
  y: number;
}

export interface GraphNode<T = Record<string, unknown>> {
  id: string;
  /** Free-form node kind, e.g. "trigger" or "http" */
  type?: string;
  /** Top-left corner in canvas coordinates */
  position: NodePosition;
  data: T;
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
}

export interface NodeGraphChangeOptions {
  /** Apply the change without a history entry. Call `commit()` once the interaction ends. */
  transient?: boolean;
}

export interface CreateNodeGraphOptions<T> {
  /** Initial nodes */
  nodes?: GraphNode<T>[];
  /** Initial edges */
  edges?: GraphEdge[];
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
  /** Copy nodes and the edges between them, select the copies, and return their IDs */
  duplicateNodes: (ids: string[]) => string[];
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

const DUPLICATE_OFFSET = 32;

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

function createUniqueId(prefix: string, items: { id: string }[]): string {
  const used = new Set(items.map((item) => item.id));
  let index = items.length + 1;
  while (used.has(`${prefix}-${index}`)) index++;
  return `${prefix}-${index}`;
}

/**
 * SolidJS reactive primitive for the state of a node-based editor: nodes, edges,
 * selection, connection rules, undo/redo, and JSON serialization.
 */
export function createNodeGraph<T = Record<string, unknown>>(
  options: CreateNodeGraphOptions<T> = {}
): CreateNodeGraphReturn<T> {
  const initial: NodeGraphValue<T> = clonePlain({
    nodes: options.nodes ?? [],
    edges: options.edges ?? [],
  });

  const history = createUndoRedo<NodeGraphValue<T>>(initial, {
    maxHistory: options.maxHistory,
  });
  const [store, setStore] = createStore<NodeGraphValue<T>>(clonePlain(initial));
  const [selectedNodeIds, setSelectedNodeIds] = createSignal<string[]>([]);
  const [selectedEdgeIds, setSelectedEdgeIds] = createSignal<string[]>([]);
  const [isDirty, setIsDirty] = createSignal(false);

  const snapshot = (): NodeGraphValue<T> => clonePlain(unwrap(store));
  const transact = <R>(fn: () => R): R => untrack(() => batch(fn));

  /** Reconciles by ID, so unchanged nodes keep their identity and DOM. */
  const render = (graph: NodeGraphValue<T>) => {
    const next = clonePlain(graph);
    setStore("nodes", reconcile(next.nodes, { key: "id" }));
    setStore("edges", reconcile(next.edges, { key: "id" }));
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

  const notify = () => options.onChange?.(snapshot());

  const apply = (graph: NodeGraphValue<T>) => {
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

  const duplicateNodes = (ids: string[]): string[] => {
    const graph = snapshot();
    const nodes = [...graph.nodes];
    const edges = [...graph.edges];
    const copies = new Map<string, string>();

    for (const node of graph.nodes) {
      if (!ids.includes(node.id)) continue;
      const id = createUniqueId("node", nodes);
      const position = {
        x: node.position.x + DUPLICATE_OFFSET,
        y: node.position.y + DUPLICATE_OFFSET,
      };
      copies.set(node.id, id);
      nodes.push({ ...node, id, position });
    }
    if (copies.size === 0) return [];

    for (const edge of graph.edges) {
      const source = copies.get(edge.source);
      const target = copies.get(edge.target);
      if (source && target) edges.push({ ...edge, id: createUniqueId("edge", edges), source, target });
    }

    const newIds = [...copies.values()];
    batch(() => {
      apply({ nodes, edges });
      select({ nodes: newIds });
    });
    return newIds;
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
    const nodes = [...graph.nodes, clonePlain({ ...node, id }) as GraphNode<T>];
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
    getNode: (id) => store.nodes.find((node) => node.id === id),
    addNode,
    updateNodeData,
    moveNodes,
    duplicateNodes,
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
    toJSON: snapshot,
    load: (graph) => {
      const next = clonePlain({ nodes: graph.nodes, edges: graph.edges });
      transact(() => {
        history.reset(next);
        render(next);
        select({});
      });
      notify();
    },
  };
}
