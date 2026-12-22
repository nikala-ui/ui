import { For, Show, createSignal, onCleanup, type Component } from "solid-js";
import { Clock, Globe, GitBranch, Mail, MousePointerClick, Play, StickyNote, Trash2, Webhook } from "lucide-solid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyIcon, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import {
  NodeCard,
  NodeEditor,
  NodeEditorAddMenu,
  NodeEditorControls,
  NodeEditorMinimap,
  NodeHandle,
  NodeNote,
  type NodeNoteColor,
  type NodeStatus,
  type NodeTemplate,
} from "@/components/ui/node-editor";
import { createClipboard } from "@/hooks/create-clipboard";
import { createNodeGraph, type GraphNode } from "@/hooks/create-node-graph";

interface WorkflowData {
  label: string;
  /** Settings shown in the side panel, keyed by field name */
  params: Record<string, string>;
  color?: NodeNoteColor;
}

const NODE_TEMPLATES: NodeTemplate<WorkflowData>[] = [
  {
    type: "webhook",
    label: "Webhook",
    description: "Starts on an incoming request",
    icon: Webhook,
    data: { label: "Webhook", params: { Path: "/orders" } },
    input: false,
  },
  {
    type: "schedule",
    label: "Schedule",
    description: "Starts at a fixed interval",
    icon: Clock,
    data: { label: "Schedule", params: { Every: "15 minutes" } },
    input: false,
  },
  {
    type: "http",
    label: "HTTP Request",
    description: "Calls an external API",
    icon: Globe,
    data: { label: "HTTP Request", params: { Method: "GET", URL: "https://api.example.com" } },
  },
  {
    type: "condition",
    label: "Condition",
    description: "Splits the flow in two",
    icon: GitBranch,
    data: { label: "Condition", params: { Expression: "total > 100" } },
    output: "true",
  },
  {
    type: "email",
    label: "Send Email",
    description: "Sends a message",
    icon: Mail,
    data: { label: "Send Email", params: { To: "team@example.com", Subject: "New order" } },
  },
  {
    type: "note",
    label: "Note",
    description: "Documents a part of the workflow",
    icon: StickyNote,
    data: { label: "", params: {} },
    input: false,
    output: false,
  },
];

const TRIGGER_TYPES = ["webhook", "schedule"];
const STEP_DURATION = 900;

const getTemplate = (type?: string) => NODE_TEMPLATES.find((item) => item.type === type);

export const Workflow01: Component = () => {
  const graph = createNodeGraph<WorkflowData>({
    nodes: [
      {
        id: "webhook",
        type: "webhook",
        position: { x: 0, y: 100 },
        data: { label: "Order received", params: { Path: "/orders" } },
      },
      {
        id: "customer",
        type: "http",
        position: { x: 280, y: 100 },
        data: {
          label: "Get customer",
          params: { Method: "GET", URL: "https://api.example.com/customers" },
        },
      },
      {
        id: "check",
        type: "condition",
        position: { x: 560, y: 100 },
        data: { label: "Large order?", params: { Expression: "total > 100" } },
      },
      {
        id: "notify",
        type: "email",
        position: { x: 860, y: 20 },
        data: { label: "Notify sales", params: { To: "sales@example.com", Subject: "Large order" } },
      },
      {
        id: "confirm",
        type: "email",
        position: { x: 860, y: 180 },
        data: { label: "Send receipt", params: { To: "customer", Subject: "Your receipt" } },
      },
      {
        id: "note",
        type: "note",
        position: { x: 0, y: -60 },
        data: { label: "Large orders also go to the sales team.", params: {} },
      },
    ],
    edges: [
      { id: "webhook-customer", source: "webhook", target: "customer" },
      { id: "customer-check", source: "customer", target: "check" },
      { id: "check-notify", source: "check", sourceHandle: "true", target: "notify" },
      { id: "check-confirm", source: "check", sourceHandle: "false", target: "confirm" },
    ],
  });

  const { copied, copy } = createClipboard();
  const [statuses, setStatuses] = createSignal<Record<string, NodeStatus>>({});
  const [isRunning, setIsRunning] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  /* Demo run that only walks the graph. Replace it with a call to your own backend. */
  const run = () => {
    const visited = new Set<string>();
    let step = graph
      .nodes()
      .filter((node) => TRIGGER_TYPES.includes(node.type ?? ""))
      .map((node) => node.id);
    setStatuses({});
    setIsRunning(step.length > 0);

    const runStep = () => {
      const current = step.filter((id) => !visited.has(id) && graph.getNode(id));
      if (current.length === 0) return setIsRunning(false);
      /* Disabled nodes pass the flow on without running. */
      const active = current.filter((id) => !graph.getNode(id)?.disabled);
      const mark = (status: NodeStatus) =>
        setStatuses((all) => ({ ...all, ...Object.fromEntries(active.map((id) => [id, status])) }));

      current.forEach((id) => visited.add(id));
      mark("running");
      timer = setTimeout(() => {
        mark("success");
        step = graph
          .edges()
          .filter((edge) => current.includes(edge.source) && edge.sourceHandle !== "false")
          .map((edge) => edge.target);
        runStep();
      }, active.length > 0 ? STEP_DURATION : 0);
    };
    runStep();
  };

  const selectedNode = () => {
    const ids = graph.selectedNodeIds();
    const node = ids.length === 1 ? graph.getNode(ids[0]) : undefined;
    return node?.type === "note" ? undefined : node;
  };

  const renderNode = (node: GraphNode<WorkflowData>) => {
    const template = getTemplate(node.type);
    const Icon = template?.icon;

    if (node.type === "note") {
      return (
        <NodeNote
          value={node.data.label}
          color={node.data.color}
          onInput={(label) => graph.updateNodeData(node.id, { label }, { transient: true })}
          onCommit={() => graph.commit()}
          onColorChange={(color) => graph.updateNodeData(node.id, { color })}
        />
      );
    }

    return (
      <NodeCard
        title={node.data.label}
        description={template?.label}
        icon={Icon && <Icon />}
        status={statuses()[node.id]}
      >
        <Show when={!TRIGGER_TYPES.includes(node.type ?? "")}>
          <NodeHandle type="target" />
        </Show>
        <Show when={node.type === "condition"} fallback={<NodeHandle type="source" />}>
          <NodeHandle type="source" id="true" label="Yes" offset={28} />
          <NodeHandle type="source" id="false" label="No" offset={72} />
        </Show>
      </NodeCard>
    );
  };

  return (
    <section class="@container w-full overflow-hidden rounded-lg border border-border bg-card text-card-foreground">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div class="flex items-center gap-2">
          <h2 class="text-sm font-semibold">Order processing</h2>
          <Badge variant="secondary">{graph.nodes().filter((node) => node.type !== "note").length} nodes</Badge>
        </div>
        <div class="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => copy(JSON.stringify(graph.toJSON(), null, 2))}
          >
            {copied() ? "Copied" : "Copy JSON"}
          </Button>
          <Button size="sm" loading={isRunning()} onClick={run}>
            <Show when={!isRunning()}>
              <Play />
            </Show>
            Run workflow
          </Button>
        </div>
      </header>

      <div class="grid @3xl:grid-cols-[1fr_18rem]">
        <NodeEditor
          graph={graph}
          renderNode={renderNode}
          nodeTemplates={NODE_TEMPLATES}
          isEdgeActive={(edge) =>
            statuses()[edge.source] === "success" && statuses()[edge.target] === "running"
          }
          aria-label="Workflow canvas"
          class="h-128 rounded-none border-0"
        >
          <NodeEditorAddMenu />
          <NodeEditorControls />
          <NodeEditorMinimap />
        </NodeEditor>

        <aside
          aria-label="Node settings"
          class="border-t border-border p-4 @3xl:border-l @3xl:border-t-0"
        >
          <Show
            when={selectedNode()?.id}
            keyed
            fallback={
              <Empty class="min-h-48 @3xl:h-full">
                <EmptyIcon>
                  <MousePointerClick />
                </EmptyIcon>
                <EmptyTitle class="text-sm">No node selected</EmptyTitle>
                <EmptyDescription class="text-xs">
                  Select a node to edit its settings, or drag between handles to connect nodes.
                </EmptyDescription>
              </Empty>
            }
          >
            {(id) => {
              const node = () => graph.getNode(id);
              const setParam = (name: string, value: string) =>
                graph.updateNodeData(
                  id,
                  { params: { ...node()?.data.params, [name]: value } },
                  { transient: true }
                );

              return (
                <div class="space-y-4">
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="text-sm font-semibold">{getTemplate(node()?.type)?.label}</h3>
                    <IconButton
                      label="Delete node"
                      variant="ghost"
                      size="sm"
                      onClick={() => graph.removeNodes([id])}
                    >
                      <Trash2 />
                    </IconButton>
                  </div>
                  <Field>
                    <FieldLabel for={`${id}-name`}>Name</FieldLabel>
                    <Input
                      id={`${id}-name`}
                      value={node()?.data.label ?? ""}
                      onInput={(event) =>
                        graph.updateNodeData(id, { label: event.currentTarget.value }, { transient: true })
                      }
                      onChange={() => graph.commit()}
                    />
                  </Field>
                  <For each={Object.keys(node()?.data.params ?? {})}>
                    {(name) => (
                      <Field>
                        <FieldLabel for={`${id}-${name}`}>{name}</FieldLabel>
                        <Input
                          id={`${id}-${name}`}
                          value={node()?.data.params[name] ?? ""}
                          onInput={(event) => setParam(name, event.currentTarget.value)}
                          onChange={() => graph.commit()}
                        />
                      </Field>
                    )}
                  </For>
                </div>
              );
            }}
          </Show>
        </aside>
      </div>
    </section>
  );
};

export default Workflow01;
