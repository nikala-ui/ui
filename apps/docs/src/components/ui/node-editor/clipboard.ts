import type { NodeGraphValue } from "@/hooks/create-node-graph";

/** Clipboard format, so nodes can be pasted into another editor or tab. */
export function serializeNodes(value: NodeGraphValue<any>): string {
  return JSON.stringify({ kind: "nikala-nodes", ...value });
}

export function parseNodes(text: string): NodeGraphValue<any> | undefined {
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
