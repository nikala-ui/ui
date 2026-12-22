import { describe, expect, it, vi } from "vitest";
import { createNodeGraph, type CreateNodeGraphOptions } from "../../../../packages/hooks/src/create-node-graph";

interface Data {
  label: string;
  tags?: string[];
}

const setup = (options: CreateNodeGraphOptions<Data> = {}) =>
  createNodeGraph<Data>({
    nodes: [
      { id: "a", position: { x: 0, y: 0 }, data: { label: "A", tags: ["one"] } },
      { id: "b", position: { x: 200, y: 0 }, data: { label: "B" } },
      { id: "c", position: { x: 400, y: 0 }, data: { label: "C" } },
    ],
    edges: [{ id: "a-b", source: "a", target: "b" }],
    ...options,
  });

describe("createNodeGraph", () => {
  it("adds nodes with unique IDs and rejects duplicates", () => {
    const graph = setup();
    const first = graph.addNode({ position: { x: 1, y: 2 }, data: { label: "D" } });
    const second = graph.addNode({ position: { x: 1, y: 2 }, data: { label: "E" } });
    expect(first).not.toBe(second);
    expect(graph.getNode(first)?.data.label).toBe("D");
    expect(() => graph.addNode({ id: "a", position: { x: 0, y: 0 }, data: { label: "" } })).toThrow();
  });

  it("validates connections", () => {
    const graph = setup({ isValidConnection: ({ target }) => target !== "a" });
    expect(graph.connect({ source: "a", target: "a" })).toBeNull();
    expect(graph.connect({ source: "a", target: "b" })).toBeNull();
    expect(graph.connect({ source: "a", target: "missing" })).toBeNull();
    expect(graph.connect({ source: "c", target: "a" })).toBeNull();
    expect(graph.connect({ source: "a", sourceHandle: "true", target: "b" })).not.toBeNull();
    expect(graph.edges()).toHaveLength(2);
  });

  it("adds a connected node as one undo step and skips invalid connections", () => {
    const graph = setup({ isValidConnection: ({ source }) => source !== "b" });
    const node = { position: { x: 0, y: 0 }, data: { label: "New" } };

    const id = graph.addNode(node, { source: "a", sourceHandle: "true" });
    expect(graph.edges().at(-1)).toMatchObject({ source: "a", sourceHandle: "true", target: id });
    graph.undo();
    expect(graph.nodes()).toHaveLength(3);
    expect(graph.edges()).toHaveLength(1);

    graph.addNode(node, { source: "b" });
    expect(graph.nodes()).toHaveLength(4);
    expect(graph.edges()).toHaveLength(1);
  });

  it("inserts a node into an edge as one undo step", () => {
    const graph = setup();
    const node = { position: { x: 100, y: 0 }, data: { label: "Middle" } };
    const id = graph.insertNode("a-b", node, { output: "true" });
    expect(graph.edges()).toHaveLength(2);
    expect(graph.edges()).toContainEqual({ id: "a-b", source: "a", target: id });
    expect(graph.edges().at(-1)).toMatchObject({ source: id, sourceHandle: "true", target: "b" });

    graph.undo();
    expect(graph.toJSON()).toEqual(setup().toJSON());
    expect(graph.insertNode("missing", node)).toBeNull();
  });

  it("moves an edge to another node", () => {
    const graph = setup();
    expect(graph.canConnect({ source: "a", target: "b" })).toBe(false);
    expect(graph.canConnect({ source: "a", target: "b" }, "a-b")).toBe(true);

    expect(graph.reconnect("a-b", { source: "a", target: "b" })).toBe(true);
    expect(graph.canUndo()).toBe(false);
    expect(graph.reconnect("a-b", { source: "a", target: "a" })).toBe(false);
    expect(graph.reconnect("a-b", { source: "a", target: "c" })).toBe(true);
    expect(graph.edges()).toEqual([{ id: "a-b", source: "a", target: "c" }]);
  });

  it("disconnects nodes without removing them", () => {
    const graph = setup();
    graph.disconnectNodes(["b"]);
    expect(graph.edges()).toEqual([]);
    expect(graph.nodes()).toHaveLength(3);
  });

  it("copies and pastes nodes between graphs", () => {
    const copied = JSON.parse(JSON.stringify(setup().copyNodes(["a", "b"])));
    const graph = setup();
    const ids = graph.pasteNodes(copied, { x: 1000, y: 500 });
    expect(graph.getNode(ids[0])?.position).toEqual({ x: 1000, y: 500 });
    expect(graph.getNode(ids[1])?.position).toEqual({ x: 1200, y: 500 });
    expect(graph.edges().at(-1)).toMatchObject({ source: ids[0], target: ids[1] });
    expect(new Set(graph.nodes().map((node) => node.id)).size).toBe(5);
  });

  it("stores the size of a resized node", () => {
    const graph = setup();
    graph.resizeNode("a", { width: 300, height: 200 }, { transient: true });
    graph.resizeNode("a", { width: 400, height: 250 }, { transient: true });
    graph.commit();
    expect(graph.toJSON().nodes[0].size).toEqual({ width: 400, height: 250 });
    graph.undo();
    expect(graph.toJSON()).toEqual(setup().toJSON());
  });

  it("turns nodes off and on", () => {
    const graph = setup();
    graph.setNodesDisabled(["a", "b"], true);
    expect(graph.getNode("a")?.disabled).toBe(true);
    graph.undo();
    expect(graph.getNode("a")?.disabled).toBeFalsy();
    graph.redo();
    graph.setNodesDisabled(["a", "b"], false);
    expect(graph.toJSON()).toEqual(setup().toJSON());
  });

  it("arranges nodes in columns without overlaps, even with loops", () => {
    const at = { x: 0, y: 0 };
    const ids = ["end", "no", "yes", "check", "start", "alone"];
    const graph = createNodeGraph({
      nodes: ids.map((id) => ({ id, position: at, data: {} })),
      edges: [
        { id: "1", source: "start", target: "check" },
        { id: "2", source: "check", sourceHandle: "true", target: "yes" },
        { id: "3", source: "check", sourceHandle: "false", target: "no" },
        { id: "4", source: "yes", target: "end" },
        { id: "5", source: "no", target: "end" },
        { id: "6", source: "end", target: "check" },
      ],
    });
    graph.layout();
    const { x, y } = {
      x: (id: string) => graph.getNode(id)!.position.x,
      y: (id: string) => graph.getNode(id)!.position.y,
    };
    expect(x("start")).toBeLessThan(x("check"));
    expect(x("check")).toBeLessThan(x("yes"));
    expect(x("yes")).toBe(x("no"));
    expect(y("yes")).toBeLessThan(y("no"));
    expect(x("no")).toBeLessThan(x("end"));

    const places = ids.map((id) => `${x(id)},${y(id)}`);
    expect(new Set(places).size).toBe(ids.length);
    graph.undo();
    expect(x("end")).toBe(0);
  });

  it("removes attached edges with a node and restores both on undo", () => {
    const graph = setup();
    graph.select({ nodes: ["a"] });
    graph.removeSelected();
    expect(graph.nodes().map((node) => node.id)).toEqual(["b", "c"]);
    expect(graph.edges()).toEqual([]);
    expect(graph.selectedNodeIds()).toEqual([]);

    graph.undo();
    expect(graph.nodes().map((node) => node.id)).toEqual(["a", "b", "c"]);
    expect(graph.edges()).toHaveLength(1);
  });

  it("duplicates nodes with the edges between them as one undo step", () => {
    const graph = setup();
    const copies = graph.duplicateNodes(["a", "b"]);
    expect(copies).toHaveLength(2);
    expect(graph.selectedNodeIds()).toEqual(copies);
    expect(graph.getNode(copies[0])?.data).toEqual(graph.getNode("a")?.data);
    expect(graph.edges().at(-1)).toMatchObject({ source: copies[0], target: copies[1] });

    graph.undo();
    expect(graph.nodes()).toHaveLength(3);
    expect(graph.edges()).toHaveLength(1);
    expect(graph.selectedNodeIds()).toEqual([]);
  });

  it("records a whole drag as one undo step", () => {
    const onChange = vi.fn();
    const graph = setup({ onChange });
    for (const x of [10, 20, 30]) graph.moveNodes({ a: { x, y: 5 } }, { transient: true });
    expect(onChange).not.toHaveBeenCalled();
    graph.commit();
    expect(onChange).toHaveBeenCalledTimes(1);

    graph.undo();
    expect(graph.getNode("a")?.position).toEqual({ x: 0, y: 0 });
    expect(graph.canUndo()).toBe(false);
    graph.redo();
    expect(graph.getNode("a")?.position).toEqual({ x: 30, y: 5 });
  });

  it("rolls back uncommitted changes", () => {
    const graph = setup();
    graph.moveNodes({ a: { x: 99, y: 99 } }, { transient: true });
    graph.rollback();
    expect(graph.getNode("a")?.position).toEqual({ x: 0, y: 0 });
    expect(graph.canUndo()).toBe(false);
  });

  it("keeps history isolated from nested data updates", () => {
    const graph = setup();
    graph.updateNodeData("a", { tags: ["two", "three"] });
    graph.updateNodeData("a", { label: "Renamed" });
    graph.undo();
    expect(graph.getNode("a")?.data).toEqual({ label: "A", tags: ["two", "three"] });
    graph.undo();
    expect(graph.getNode("a")?.data).toEqual({ label: "A", tags: ["one"] });
  });

  it("drops the redo stack after a new change", () => {
    const graph = setup();
    graph.removeNodes(["c"]);
    graph.undo();
    graph.connect({ source: "b", target: "c" });
    expect(graph.canRedo()).toBe(false);
  });

  it("round-trips through JSON and resets history on load", () => {
    const graph = setup();
    graph.connect({ source: "b", target: "c" });
    const saved = JSON.parse(JSON.stringify(graph.toJSON()));

    const restored = createNodeGraph<Data>();
    restored.load(saved);
    expect(restored.toJSON()).toEqual(graph.toJSON());
    expect(restored.canUndo()).toBe(false);
  });
});
