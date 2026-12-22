import { Show } from "solid-js";
import {
  NodeCard,
  NodeEditor,
  NodeEditorControls,
  NodeEditorMinimap,
  NodeHandle,
  type NodeStatus,
} from "@/components/ui/node-editor";
import { createNodeGraph } from "@/hooks/create-node-graph";
import type { ComponentSpec, StageProps } from "@/types";

export const config: ComponentSpec = {
  id: "node-editor",
  name: "Node Editor",
  props: [
    {
      name: "status",
      label: "Node Status",
      type: "select",
      options: ["idle", "running", "success", "error"],
      default: "idle",
    },
    { name: "snapToGrid", label: "Snap to Grid", type: "boolean", default: false },
    { name: "controls", label: "Controls", type: "boolean", default: true },
    { name: "minimap", label: "Minimap", type: "boolean", default: true },
  ],
  generateCode: (v) => {
    const snap = v.snapToGrid ? "\n  snapToGrid={20}" : "";
    const status = v.status && v.status !== "idle" ? ` status="${v.status}"` : "";
    const overlays = [
      v.controls !== false && "  <NodeEditorControls />",
      v.minimap !== false && "  <NodeEditorMinimap />",
    ].filter(Boolean);

    return `const graph = createNodeGraph({
  nodes: [
    { id: "a", position: { x: 0, y: 0 }, data: { label: "Webhook" } },
    { id: "b", position: { x: 300, y: 60 }, data: { label: "Send email" } },
  ],
  edges: [{ id: "a-b", source: "a", target: "b" }],
});

<NodeEditor
  graph={graph}${snap}
  renderNode={(node) => (
    <NodeCard title={node.data.label}${status}>
      {/* The first node starts the flow, so it has no input */}
      <Show when={node.id !== "a"}>
        <NodeHandle type="target" />
      </Show>
      <NodeHandle type="source" />
    </NodeCard>
  )}
>
${overlays.join("\n")}
</NodeEditor>`;
  },
};

export default function NodeEditorStage(props: StageProps) {
  const graph = createNodeGraph({
    nodes: [
      { id: "a", position: { x: 0, y: 0 }, data: { label: "Webhook" } },
      { id: "b", position: { x: 300, y: 60 }, data: { label: "Send email" } },
    ],
    edges: [{ id: "a-b", source: "a", target: "b" }],
  });

  return (
    <div class="w-full p-6">
      <NodeEditor
        graph={graph}
        snapToGrid={props.values.snapToGrid ? 20 : undefined}
        renderNode={(node) => (
          <NodeCard title={node.data.label} status={props.values.status as NodeStatus}>
            <Show when={node.id !== "a"}>
              <NodeHandle type="target" />
            </Show>
            <NodeHandle type="source" />
          </NodeCard>
        )}
      >
        <Show when={props.values.controls !== false}>
          <NodeEditorControls />
        </Show>
        <Show when={props.values.minimap !== false}>
          <NodeEditorMinimap />
        </Show>
      </NodeEditor>
    </div>
  );
}
