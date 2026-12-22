import { For } from "solid-js";
import { createNodeGraph } from "@nikala-ui/hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Seo } from "@/components/seo";
import { DocPageHeader } from "@/components/docs/doc-page-header";
import { DocSectionHeader } from "@/components/docs/doc-section-header";
import { DocNextSteps } from "@/components/docs/doc-next-steps";
import { DocApiTable } from "@/components/docs/doc-api-table";
import { ComponentPreview } from "@/components/component-preview";
import { CodeBlock } from "@/components/code-block";

const importCode = `import { createNodeGraph } from "@/hooks/create-node-graph";`;

const basicUsageCode = `const graph = createNodeGraph({
  nodes: [{ id: "start", position: { x: 0, y: 0 }, data: { label: "Start" } }],
  onChange: (value) => localStorage.setItem("workflow", JSON.stringify(value)),
});

const addStep = () => {
  const last = graph.nodes().at(-1);
  const id = graph.addNode({ position: { x: 0, y: 0 }, data: { label: "Step" } });
  if (last) graph.connect({ source: last.id, target: id });
};

<button onClick={addStep}>Add step</button>
<button onClick={graph.undo} disabled={!graph.canUndo()}>Undo</button>
<pre>{JSON.stringify(graph.toJSON(), null, 2)}</pre>`;

const dragCode = `// While dragging: update the position without filling up the history
graph.moveNodes({ start: { x: 120, y: 40 } }, { transient: true });

// On pointer up: the whole drag becomes one undo step
graph.commit();

// Or cancel it
graph.rollback();`;

const validationCode = `const graph = createNodeGraph({
  isValidConnection: ({ target }, { edges }) =>
    // Allow a single incoming connection per node
    !edges.some((edge) => edge.target === target),
});`;

function NodeGraphDemo() {
  const graph = createNodeGraph({
    nodes: [{ id: "start", position: { x: 0, y: 0 }, data: { label: "Start" } }],
  });

  const addStep = () => {
    const last = graph.nodes().at(-1);
    const id = graph.addNode({ position: { x: 0, y: 0 }, data: { label: "Step" } });
    if (last) graph.connect({ source: last.id, target: id });
  };

  return (
    <div class="w-full max-w-md space-y-4 rounded-lg border border-border bg-card p-5">
      <div class="flex min-h-6 flex-wrap items-center gap-2">
        <For each={graph.nodes()}>{(node) => <Badge variant="secondary">{node.id}</Badge>}</For>
      </div>
      <p class="text-xs text-muted-foreground">
        Nodes: {graph.nodes().length}, connections: {graph.edges().length}
      </p>
      <div class="flex gap-2">
        <Button size="sm" onClick={addStep}>
          Add step
        </Button>
        <Button size="sm" variant="outline" onClick={graph.undo} disabled={!graph.canUndo()}>
          Undo
        </Button>
        <Button size="sm" variant="outline" onClick={graph.redo} disabled={!graph.canRedo()}>
          Redo
        </Button>
      </div>
    </div>
  );
}

export default function CreateNodeGraphDocPage() {
  return (
    <>
      <Seo
        title="createNodeGraph Primitive"
        description="Reactive primitive for node editor state: nodes, edges, selection, connection rules, undo/redo, and JSON serialization."
        path="/docs/hooks/create-node-graph"
      />

      <div class="space-y-10 pb-16">
        <DocPageHeader
          title="createNodeGraph"
          badge="primitive"
          description="Reactive primitive for node editor state: nodes, edges, selection, connection rules, undo/redo, and JSON serialization."
        />

        <ComponentPreview isHook name="create-node-graph" code={basicUsageCode}>
          <NodeGraphDemo />
        </ComponentPreview>

        <div class="space-y-4">
          <DocSectionHeader title="Import" />
          <CodeBlock code={importCode} lang="tsx" />
        </div>

        <div class="space-y-8 pt-4">
          <DocSectionHeader title="Examples" />

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Group changes into one undo step</h3>
            <CodeBlock code={dragCode} lang="ts" />
          </div>

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Restrict connections</h3>
            <CodeBlock code={validationCode} lang="ts" />
          </div>
        </div>

        <div class="space-y-6 pt-6">
          <DocSectionHeader title="API Reference" />

          <DocApiTable
            title="CreateNodeGraphOptions"
            items={[
              {
                prop: "nodes",
                type: "GraphNode<T>[]",
                default: "[]",
                description: "Initial nodes with an id, position, optional type, and data.",
              },
              {
                prop: "edges",
                type: "GraphEdge[]",
                default: "[]",
                description: "Initial connections.",
              },
              {
                prop: "maxHistory",
                type: "number",
                default: "50",
                description: "Maximum number of undo steps.",
              },
              {
                prop: "isValidConnection",
                type: "(connection, graph) => boolean",
                default: "-",
                description: "Extra rule for new connections. Self-connections and duplicates are always rejected.",
              },
              {
                prop: "onChange",
                type: "(graph: NodeGraphValue<T>) => void",
                default: "-",
                description: "Called with a plain copy after each committed change, undo, and redo.",
              },
            ]}
          />

          <DocApiTable
            title="CreateNodeGraphReturn"
            items={[
              {
                prop: "nodes / edges",
                type: "Accessor<GraphNode<T>[]> / Accessor<GraphEdge[]>",
                default: "-",
                description: "Current graph.",
              },
              {
                prop: "getNode",
                type: "(id: string) => GraphNode<T> | undefined",
                default: "-",
                description: "Find a node.",
              },
              {
                prop: "addNode",
                type: "(node, connection?) => string",
                default: "-",
                description: "Add a node and return its ID. Pass a connection to link it in the same undo step.",
              },
              {
                prop: "updateNodeData",
                type: "(id, patch, options?) => void",
                default: "-",
                description: "Merge changes into the data of a node.",
              },
              {
                prop: "moveNodes",
                type: "(positions, options?) => void",
                default: "-",
                description: "Set positions keyed by node ID.",
              },
              {
                prop: "duplicateNodes",
                type: "(ids: string[]) => string[]",
                default: "-",
                description: "Copy nodes and the connections between them, then select the copies.",
              },
              {
                prop: "copyNodes / pasteNodes",
                type: "(ids) => NodeGraphValue<T> / (value, position?) => string[]",
                default: "-",
                description: "Copy nodes with the connections between them and add them with new IDs.",
              },
              {
                prop: "insertNode",
                type: "(edgeId, node, handles?) => string | null",
                default: "-",
                description: "Place a new node on an existing connection.",
              },
              {
                prop: "resizeNode",
                type: "(id, size, options?) => void",
                default: "-",
                description: "Set the size of a resizable node such as a note.",
              },
              {
                prop: "groups / getGroupNodes",
                type: "Accessor<GraphGroup[]> / (groupId) => GraphNode<T>[]",
                default: "-",
                description: "Current groups and their nodes.",
              },
              {
                prop: "groupNodes / ungroupNodes",
                type: "(ids, options?) => string | null / (ids, options?) => void",
                default: "-",
                description: "Put nodes into a new collapsed group, or take them out of their groups.",
              },
              {
                prop: "setGroupCollapsed / renameGroup",
                type: "(groupId, collapsed, options?) => void / (groupId, label) => void",
                default: "-",
                description: "Open, collapse, or rename a group.",
              },
              {
                prop: "setNodesDisabled",
                type: "(ids: string[], disabled: boolean) => void",
                default: "-",
                description: "Turn nodes on or off without removing them.",
              },
              {
                prop: "layout",
                type: "(options?: NodeGraphLayoutOptions) => void",
                default: "-",
                description: "Arrange nodes in columns that follow their connections.",
              },
              {
                prop: "disconnectNodes",
                type: "(ids: string[]) => void",
                default: "-",
                description: "Remove all connections of the given nodes.",
              },
              {
                prop: "reconnect",
                type: "(edgeId, connection) => boolean",
                default: "-",
                description: "Move an existing connection to other nodes or handles.",
              },
              {
                prop: "removeNodes / removeEdges",
                type: "(ids: string[]) => void",
                default: "-",
                description: "Remove items. Removing a node also removes its connections.",
              },
              {
                prop: "connect",
                type: "(connection) => string | null",
                default: "-",
                description: "Add a connection, or return null when it is not valid.",
              },
              {
                prop: "canConnect",
                type: "(connection) => boolean",
                default: "-",
                description: "Check a connection without adding it.",
              },
              {
                prop: "commit / rollback",
                type: "() => void",
                default: "-",
                description: "Save or discard transient changes.",
              },
              {
                prop: "undo / redo",
                type: "() => void",
                default: "-",
                description: "Move through the history.",
              },
              {
                prop: "canUndo / canRedo",
                type: "Accessor<boolean>",
                default: "-",
                description: "Whether a step is available.",
              },
              {
                prop: "select / clearSelection / selectAll",
                type: "(selection?) => void",
                default: "-",
                description: "Change the selection.",
              },
              {
                prop: "selectedNodeIds / selectedEdgeIds",
                type: "Accessor<string[]>",
                default: "-",
                description: "Current selection.",
              },
              {
                prop: "removeSelected",
                type: "() => void",
                default: "-",
                description: "Remove the selection as one undo step.",
              },
              {
                prop: "toJSON / load",
                type: "() => NodeGraphValue<T> / (graph) => void",
                default: "-",
                description: "Save and restore the graph. Loading clears the history.",
              },
            ]}
          />
        </div>

        <DocNextSteps
          prev={{ title: "createForm", href: "/docs/hooks/create-form" }}
          next={{ title: "createPagination", href: "/docs/hooks/create-pagination" }}
        />
      </div>
    </>
  );
}
