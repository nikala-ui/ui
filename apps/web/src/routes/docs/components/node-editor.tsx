import { Show } from "solid-js";
import { Archive, Clock, Database, GitBranch, Mail, Webhook } from "lucide-solid";
import {
  NodeCard,
  NodeEditor,
  NodeEditorAddMenu,
  NodeEditorControls,
  NodeEditorMinimap,
  NodeHandle,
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

const basicUsageCode = `const NODE_TYPES = [
  { type: "webhook", label: "Webhook", icon: Webhook, data: { label: "Webhook" }, input: false },
  { type: "email", label: "Send email", icon: Mail, data: { label: "Send email" } },
];

const graph = createNodeGraph({
  nodes: [
    { id: "webhook", type: "webhook", position: { x: 0, y: 0 }, data: { label: "Webhook" } },
    { id: "email", type: "email", position: { x: 300, y: 80 }, data: { label: "Send email" } },
  ],
  edges: [{ id: "webhook-email", source: "webhook", target: "email" }],
});

<NodeEditor
  graph={graph}
  nodeTemplates={NODE_TYPES}
  renderNode={(node) => (
    <NodeCard title={node.data.label}>
      <Show when={node.type !== "webhook"}>
        <NodeHandle type="target" />
      </Show>
      <NodeHandle type="source" />
    </NodeCard>
  )}
>
  <NodeEditorAddMenu />
  <NodeEditorControls />
  <NodeEditorMinimap />
</NodeEditor>`;

const iconsCode = `// One icon per node type: any lucide icon or your own SVG component
const SlackIcon = (props: { class?: string }) => (
  <svg viewBox="0 0 24 24" class={props.class}>...</svg>
);

const NODE_TYPES = [
  { type: "webhook", label: "Webhook", icon: Webhook, data: { label: "Webhook" } },
  { type: "slack", label: "Slack", icon: SlackIcon, data: { label: "Slack" } },
];

// NodeCard picks the icon by node.type. Override it for a single node:
<NodeCard title={node.data.label} icon={<img src={node.data.logo} alt="" class="size-5" />} />`;

const outputsCode = `<NodeCard title="Condition" icon={<GitBranch />} status="success">
  <NodeHandle type="target" />
  <NodeHandle type="source" id="true" label="Yes" offset={28} />
  <NodeHandle type="source" id="false" label="No" offset={72} />
</NodeCard>`;

const notesCode = `const graph = createNodeGraph({
  nodes: [
    // The editor renders notes itself, renderNode is not called for them
    {
      id: "note",
      type: "note",
      position: { x: 0, y: 0 },
      size: { width: 536, height: 160 },
      data: { label: "Runs every morning.", color: "blue" },
    },
    { id: "archive", position: { x: 600, y: 76 }, disabled: true, data: { label: "Archive" } },
  ],
});`;

const groupsCode = `const graph = createNodeGraph({
  nodes: [
    { id: "schedule", type: "schedule", position: { x: 0, y: 0 }, data: { label: "Schedule" } },
    { id: "load", type: "database", position: { x: 312, y: 0 }, groupId: "report", data: { label: "Load sales" } },
    { id: "send", type: "email", position: { x: 600, y: 0 }, groupId: "report", data: { label: "Send report" } },
    { id: "archive", type: "archive", position: { x: 580, y: 0 }, data: { label: "Archive" } },
  ],
  edges: [
    { id: "1", source: "schedule", target: "load" },
    { id: "2", source: "load", target: "send" },
    { id: "3", source: "send", target: "archive" },
  ],
  groups: [{ id: "report", label: "Daily report", collapsed: true, pulledIn: ["archive"] }],
});

// The same with actions
const id = graph.groupNodes(["load", "send"], { label: "Daily report" });
graph.setGroupCollapsed(id, false);`;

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
  { keys: ["Ctrl", "G"], action: "Group the selected nodes" },
  { keys: ["Ctrl", "Shift", "G"], action: "Dissolve the group, or take the selected node out of it" },
  { keys: ["Double click"], action: "Open or collapse a group" },
  { keys: ["Ctrl", "D"], action: "Duplicate the selected nodes" },
  { keys: ["Delete"], action: "Remove the selection" },
  { keys: ["Ctrl", "Z"], action: "Undo" },
  { keys: ["Ctrl", "Shift", "Z"], action: "Redo" },
  { keys: ["Ctrl", "A"], action: "Select all nodes" },
  { keys: ["Enter"], action: "Select a focused node, or connect two focused handles" },
  { keys: ["Escape"], action: "Cancel a connection or clear the selection" },
];

const NODE_TYPES = [
  { type: "webhook", label: "Webhook", icon: Webhook, data: { label: "Webhook" }, input: false as const },
  { type: "email", label: "Send email", icon: Mail, data: { label: "Send email" } },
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
      nodeTemplates={NODE_TYPES}
      renderNode={(node) => (
        <NodeCard title={node.data.label}>
          <Show when={node.type !== "webhook"}>
            <NodeHandle type="target" />
          </Show>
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
  const graph = createNodeGraph<{ label: string; color?: string }>({
    nodes: [
      {
        id: "note",
        type: "note",
        position: { x: 0, y: 0 },
        size: { width: 536, height: 160 },
        data: { label: "Runs every morning.", color: "blue" },
      },
      { id: "schedule", type: "schedule", position: { x: 20, y: 76 }, data: { label: "Schedule" } },
      { id: "report", type: "email", position: { x: 308, y: 76 }, data: { label: "Send report" } },
      {
        id: "archive",
        type: "archive",
        position: { x: 600, y: 76 },
        disabled: true,
        data: { label: "Archive" },
      },
    ],
    edges: [
      { id: "schedule-report", source: "schedule", target: "report" },
      { id: "report-archive", source: "report", target: "archive" },
    ],
  });

  return (
    <NodeEditor
      graph={graph}
      class="h-72"
      nodeTemplates={[
        { type: "schedule", label: "Schedule", icon: Clock, data: { label: "Schedule" }, input: false },
        { type: "email", label: "Send email", icon: Mail, data: { label: "Send email" } },
        { type: "archive", label: "Archive", icon: Archive, data: { label: "Archive" }, output: false },
      ]}
      renderNode={(node) => (
        <NodeCard title={node.data.label}>
          <Show when={node.type !== "schedule"}>
            <NodeHandle type="target" />
          </Show>
          <Show when={node.type !== "archive"}>
            <NodeHandle type="source" />
          </Show>
        </NodeCard>
      )}
    />
  );
}

function GroupsDemo() {
  const graph = createNodeGraph({
    nodes: [
      { id: "schedule", type: "schedule", position: { x: 0, y: 0 }, data: { label: "Schedule" } },
      { id: "load", type: "database", position: { x: 312, y: 0 }, groupId: "report", data: { label: "Load sales" } },
      { id: "send", type: "email", position: { x: 600, y: 0 }, groupId: "report", data: { label: "Send report" } },
      { id: "archive", type: "archive", position: { x: 580, y: 0 }, data: { label: "Archive" } },
    ],
    edges: [
      { id: "1", source: "schedule", target: "load" },
      { id: "2", source: "load", target: "send" },
      { id: "3", source: "send", target: "archive" },
    ],
    groups: [{ id: "report", label: "Daily report", collapsed: true, pulledIn: ["archive"] }],
  });

  return (
    <NodeEditor
      graph={graph}
      class="h-72"
      nodeTemplates={[
        { type: "schedule", label: "Schedule", icon: Clock, data: { label: "Schedule" }, input: false },
        { type: "database", label: "Database", icon: Database, data: { label: "Load data" } },
        { type: "email", label: "Send email", icon: Mail, data: { label: "Send email" } },
        { type: "archive", label: "Archive", icon: Archive, data: { label: "Archive" }, output: false },
      ]}
      renderNode={(node) => (
        <NodeCard title={node.data.label}>
          <Show when={node.type !== "schedule"}>
            <NodeHandle type="target" />
          </Show>
          <Show when={node.type !== "archive"}>
            <NodeHandle type="source" />
          </Show>
        </NodeCard>
      )}
    >
      <NodeEditorControls />
    </NodeEditor>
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
            <h3 class="text-lg font-semibold tracking-tight">Icons</h3>
            <p class="text-sm text-muted-foreground">
              Set an icon once per node type in <code class="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">nodeTemplates</code>. The cards, menus, and search all use it.
            </p>
            <CodeBlock code={iconsCode} lang="tsx" />
          </div>

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Notes and disabled nodes</h3>
            <p class="text-sm text-muted-foreground">
              Every editor supports notes: add one from the menu or give a node the type <code class="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">note</code>. Its color can be yellow, blue, green, or neutral. Notes sit behind the nodes and can be resized from the corner. Nodes on top of a note move with it. A disabled node stays in the graph with <code class="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">disabled: true</code>, so your backend can skip it.
            </p>
            <ComponentPreview name="node-editor" code={notesCode}>
              <NotesDemo />
            </ComponentPreview>
          </div>

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Groups</h3>
            <p class="text-sm text-muted-foreground">
              Select nodes and press Ctrl+G to collapse them into one card. Double-click the card to open it in place. Lines dropped on the card connect to the first node inside that accepts them. Nodes and connections stay unchanged in the saved graph, so your backend can ignore groups.
            </p>
            <ComponentPreview name="node-editor" code={groupsCode}>
              <GroupsDemo />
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
                description: "Renders the content of each node except notes.",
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
                description: "Icon shown before the title. Defaults to the icon of the matching node template.",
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
