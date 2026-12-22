import { GitBranch, Mail, Webhook } from "lucide-solid";
import {
  NodeCard,
  NodeEditor,
  NodeEditorAddMenu,
  NodeEditorControls,
  NodeEditorMinimap,
  NodeHandle,
  NodeNote,
  type NodeNoteColor,
} from "@/components/ui/node-editor";
import { Kbd } from "@/components/ui/kbd";
import { List, ListItem } from "@/components/ui/list";
import { createNodeGraph } from "@/hooks/create-node-graph";
import { Seo } from "@/components/seo";
import { DocPageHeader } from "@/components/docs/doc-page-header";
import { DocSectionHeader } from "@/components/docs/doc-section-header";
import { DocNextSteps } from "@/components/docs/doc-next-steps";
import { DocApiTable } from "@/components/docs/doc-api-table";
import { ComponentPreview } from "@/components/component-preview";
import { CodeBlock } from "@/components/code-block";

const importCode = `import {
  NodeCard,
  NodeEditor,
  NodeEditorAddMenu,
  NodeEditorControls,
  NodeEditorMinimap,
  NodeHandle,
} from "@/components/ui/node-editor";
import { createNodeGraph } from "@/hooks/create-node-graph";`;

const basicUsageCode = `const graph = createNodeGraph({
  nodes: [
    { id: "webhook", position: { x: 0, y: 0 }, data: { label: "Webhook" } },
    { id: "email", position: { x: 300, y: 80 }, data: { label: "Send email" } },
  ],
  edges: [{ id: "webhook-email", source: "webhook", target: "email" }],
});

<NodeEditor
  graph={graph}
  nodeTemplates={[{ type: "email", label: "Send email", data: { label: "Send email" } }]}
  renderNode={(node) => (
    <NodeCard title={node.data.label}>
      <NodeHandle type="target" />
      <NodeHandle type="source" />
    </NodeCard>
  )}
>
  <NodeEditorAddMenu />
  <NodeEditorControls />
  <NodeEditorMinimap />
</NodeEditor>`;

const outputsCode = `<NodeCard title="Condition" icon={<GitBranch />} status="success">
  <NodeHandle type="target" />
  <NodeHandle type="source" id="true" label="Yes" offset={28} />
  <NodeHandle type="source" id="false" label="No" offset={72} />
</NodeCard>`;

const notesCode = `renderNode={(node) =>
  node.type === "note" ? (
    <NodeNote
      value={node.data.label}
      color={node.data.color}
      onInput={(label) => graph.updateNodeData(node.id, { label }, { transient: true })}
      onCommit={() => graph.commit()}
      onColorChange={(color) => graph.updateNodeData(node.id, { color })}
    />
  ) : (
    <NodeCard title={node.data.label}>
      <NodeHandle type="target" />
      <NodeHandle type="source" />
    </NodeCard>
  )
}`;

const saveCode = `// Save
await fetch("/api/workflows/1", {
  method: "PUT",
  body: JSON.stringify(graph.toJSON()),
});

// Restore
graph.load(await (await fetch("/api/workflows/1")).json());`;

const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ["Shift", "Drag"], action: "Select nodes with a box on the empty canvas" },
  { keys: ["Shift", "Click"], action: "Add a node to the selection" },
  { keys: ["Arrows"], action: "Move the selected nodes" },
  { keys: ["Drag"], action: "Drop a connection on the empty canvas to search for a new node" },
  { keys: ["Drag"], action: "Pull a line out of an input to move it or remove it" },
  { keys: ["Right click"], action: "Open the menu of the canvas, a node, or a connection" },
  { keys: ["Ctrl", "C"], action: "Copy the selected nodes, also to another editor" },
  { keys: ["Ctrl", "X"], action: "Cut the selected nodes" },
  { keys: ["Ctrl", "V"], action: "Paste nodes at the pointer" },
  { keys: ["D"], action: "Disable or enable the selected nodes" },
  { keys: ["Ctrl", "D"], action: "Duplicate the selected nodes" },
  { keys: ["Delete"], action: "Remove the selection" },
  { keys: ["Ctrl", "Z"], action: "Undo" },
  { keys: ["Ctrl", "Shift", "Z"], action: "Redo" },
  { keys: ["Ctrl", "A"], action: "Select all nodes" },
  { keys: ["Enter"], action: "Select a focused node, or connect two focused handles" },
  { keys: ["Escape"], action: "Cancel a connection or clear the selection" },
];

function NodeEditorDemo() {
  const graph = createNodeGraph({
    nodes: [
      { id: "webhook", type: "webhook", position: { x: 0, y: 0 }, data: { label: "Webhook" } },
      { id: "email", type: "email", position: { x: 300, y: 80 }, data: { label: "Send email" } },
    ],
    edges: [{ id: "webhook-email", source: "webhook", target: "email" }],
  });

  return (
    <NodeEditor
      graph={graph}
      nodeTemplates={[
        { type: "webhook", label: "Webhook", icon: Webhook, data: { label: "Webhook" } },
        { type: "email", label: "Send email", icon: Mail, data: { label: "Send email" } },
      ]}
      renderNode={(node) => (
        <NodeCard
          title={node.data.label}
          icon={node.type === "webhook" ? <Webhook /> : <Mail />}
        >
          <NodeHandle type="target" />
          <NodeHandle type="source" />
        </NodeCard>
      )}
    >
      <NodeEditorAddMenu />
      <NodeEditorControls />
      <NodeEditorMinimap />
    </NodeEditor>
  );
}

function NotesDemo() {
  const graph = createNodeGraph<{ label: string; color?: NodeNoteColor }>({
    nodes: [
      { id: "note", type: "note", position: { x: 0, y: 0 }, data: { label: "Runs every morning.", color: "blue" } },
      { id: "report", position: { x: 300, y: 0 }, data: { label: "Send report" } },
      { id: "archive", position: { x: 300, y: 100 }, disabled: true, data: { label: "Archive" } },
    ],
  });

  return (
    <NodeEditor
      graph={graph}
      class="h-72"
      renderNode={(node) =>
        node.type === "note" ? (
          <NodeNote
            value={node.data.label}
            color={node.data.color}
            onInput={(label) => graph.updateNodeData(node.id, { label }, { transient: true })}
            onCommit={() => graph.commit()}
            onColorChange={(color) => graph.updateNodeData(node.id, { color })}
          />
        ) : (
          <NodeCard title={node.data.label} icon={<Mail />}>
            <NodeHandle type="target" />
            <NodeHandle type="source" />
          </NodeCard>
        )
      }
    />
  );
}

function OutputsDemo() {
  const graph = createNodeGraph({
    nodes: [
      { id: "condition", type: "condition", position: { x: 0, y: 60 }, data: { label: "Condition" } },
      { id: "yes", position: { x: 320, y: 0 }, data: { label: "Notify sales" } },
      { id: "no", position: { x: 320, y: 120 }, data: { label: "Send receipt" } },
    ],
    edges: [
      { id: "condition-yes", source: "condition", sourceHandle: "true", target: "yes" },
      { id: "condition-no", source: "condition", sourceHandle: "false", target: "no" },
    ],
  });

  return (
    <NodeEditor
      graph={graph}
      class="h-72"
      renderNode={(node) =>
        node.type === "condition" ? (
          <NodeCard title={node.data.label} icon={<GitBranch />} status="success">
            <NodeHandle type="target" />
            <NodeHandle type="source" id="true" label="Yes" offset={28} />
            <NodeHandle type="source" id="false" label="No" offset={72} />
          </NodeCard>
        ) : (
          <NodeCard title={node.data.label} icon={<Mail />}>
            <NodeHandle type="target" />
          </NodeCard>
        )
      }
    />
  );
}

export default function NodeEditorDocsPage() {
  return (
    <>
      <Seo
        title="Node Editor Component"
        description="A pan and zoom canvas for building workflows with draggable nodes, connections, a minimap, and undo/redo."
        path="/docs/components/node-editor"
      />

      <div class="space-y-10 pb-16">
        <DocPageHeader
          title="Node Editor"
          badge="Component"
          description="A pan and zoom canvas for building workflows with draggable nodes, connections, a minimap, and undo/redo."
        />

        <ComponentPreview name="node-editor" code={basicUsageCode}>
          <NodeEditorDemo />
        </ComponentPreview>

        <div class="space-y-4">
          <DocSectionHeader title="Import" />
          <CodeBlock code={importCode} lang="tsx" />
        </div>

        <div class="space-y-8 pt-4">
          <DocSectionHeader title="Examples" />

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Multiple outputs and status</h3>
            <p class="text-sm text-muted-foreground">
              Give each handle an <code class="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">id</code> when a node has more than one output.
            </p>
            <ComponentPreview name="node-editor" code={outputsCode}>
              <OutputsDemo />
            </ComponentPreview>
          </div>

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Notes and disabled nodes</h3>
            <p class="text-sm text-muted-foreground">
              Notes document a workflow. A disabled node stays in the graph with <code class="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">disabled: true</code>, so your backend can skip it.
            </p>
            <ComponentPreview name="node-editor" code={notesCode}>
              <NotesDemo />
            </ComponentPreview>
          </div>

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Save and restore</h3>
            <p class="text-sm text-muted-foreground">
              The editor does not run workflows. Send the graph to your backend as JSON.
            </p>
            <CodeBlock code={saveCode} lang="ts" />
          </div>

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Shortcuts</h3>
            <List>
              {SHORTCUTS.map((shortcut) => (
                <ListItem>
                  <span class="flex flex-wrap items-center gap-2 text-sm">
                    <span class="flex gap-1">
                      {shortcut.keys.map((key) => (
                        <Kbd>{key}</Kbd>
                      ))}
                    </span>
                    {shortcut.action}
                  </span>
                </ListItem>
              ))}
            </List>
          </div>
        </div>

        <div class="space-y-6 pt-6">
          <DocSectionHeader title="API Reference" />

          <DocApiTable
            title="NodeEditor"
            items={[
              {
                prop: "graph",
                type: "CreateNodeGraphReturn<T>",
                default: "-",
                description: "State returned by createNodeGraph.",
              },
              {
                prop: "renderNode",
                type: "(node: GraphNode<T>) => JSX.Element",
                default: "-",
                description: "Renders the content of each node.",
              },
              {
                prop: "nodeTemplates",
                type: "NodeTemplate<T>[]",
                default: "[]",
                description: "Node types offered by the add menu, the context menu, and the search shown after dropping a connection. Set input or output to false for nodes without that handle, or to a handle ID.",
              },
              {
                prop: "isEdgeActive",
                type: "(edge: GraphEdge) => boolean",
                default: "-",
                description: "Animates matching connections.",
              },
              {
                prop: "snapToGrid",
                type: "number",
                default: "-",
                description: "Grid size in pixels for moving nodes.",
              },
              {
                prop: "fitOnMount",
                type: "boolean",
                default: "true",
                description: "Fits all nodes into view on first render.",
              },
              {
                prop: "minZoom / maxZoom",
                type: "number",
                default: "0.2 / 2",
                description: "Zoom limits.",
              },
            ]}
          />

          <DocApiTable
            title="NodeCard"
            items={[
              {
                prop: "title",
                type: "JSX.Element",
                default: "-",
                description: "Node name.",
              },
              {
                prop: "description",
                type: "JSX.Element",
                default: "-",
                description: "Secondary text.",
              },
              {
                prop: "icon",
                type: "JSX.Element",
                default: "-",
                description: "Icon shown before the title.",
              },
              {
                prop: "status",
                type: "'idle' | 'running' | 'success' | 'error'",
                default: "'idle'",
                description: "Run status of the node.",
              },
            ]}
          />

          <DocApiTable
            title="NodeHandle"
            items={[
              {
                prop: "type",
                type: "'source' | 'target'",
                default: "-",
                description: "Output on the right or input on the left.",
              },
              {
                prop: "id",
                type: "string",
                default: "-",
                description: "Required when a node has several handles of the same type.",
              },
              {
                prop: "label",
                type: "string",
                default: "-",
                description: "Text next to the handle.",
              },
              {
                prop: "offset",
                type: "number",
                default: "50",
                description: "Vertical position in percent.",
              },
            ]}
          />

          <DocApiTable
            title="NodeNote"
            items={[
              {
                prop: "value",
                type: "string",
                default: "-",
                description: "Text of the note.",
              },
              {
                prop: "onInput",
                type: "(value: string) => void",
                default: "-",
                description: "Called on every keystroke.",
              },
              {
                prop: "onCommit",
                type: "() => void",
                default: "-",
                description: "Called when editing ends.",
              },
              {
                prop: "color",
                type: "'yellow' | 'blue' | 'green' | 'neutral'",
                default: "'yellow'",
                description: "Background color.",
              },
              {
                prop: "onColorChange",
                type: "(color: NodeNoteColor) => void",
                default: "-",
                description: "Shows color buttons while the note is selected.",
              },
              {
                prop: "placeholder",
                type: "string",
                default: "'Write a note...'",
                description: "Text shown in an empty note.",
              },
            ]}
          />

          <DocApiTable
            title="NodeEditorAddMenu"
            items={[
              {
                prop: "label",
                type: "string",
                default: "'Add node'",
                description: "Button text.",
              },
              {
                prop: "onAdd",
                type: "(id: string) => void",
                default: "-",
                description: "Called with the ID of the new node.",
              },
            ]}
          />
        </div>

        <DocNextSteps
          prev={{ title: "Message", href: "/docs/components/message" }}
          next={{ title: "Progress", href: "/docs/components/progress" }}
        />
      </div>
    </>
  );
}
