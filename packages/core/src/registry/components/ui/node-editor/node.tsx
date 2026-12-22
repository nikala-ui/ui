import {
  Show,
  children,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  splitProps,
  type Component,
  type JSX,
} from "solid-js";
import { Dynamic } from "solid-js/web";
import { Status, type StatusProps } from "@/components/ui/status";
import type { GraphNode } from "@/hooks/create-node-graph";
import { createResizeObserver } from "@/hooks/create-resize-observer";
import { cn } from "@/lib/cn";
import {
  NodeContext,
  getHandleKey,
  useNode,
  useNodeEditor,
  type HandleRef,
  type NodeHandleType,
  type NodeStatus,
} from "./context.js";
import { createItemDrag } from "./item-drag.js";

interface NodeItemProps {
  node: GraphNode<any>;
  children: JSX.Element;
}

export const NodeItem: Component<NodeItemProps> = (props) => {
  const editor = useNodeEditor();
  const id = props.node.id;
  const [element, setElement] = createSignal<HTMLDivElement>();
  const { isSelected, handlers } = createItemDrag(() => [id]);

  createResizeObserver(element, () => editor.measureNode(id));

  return (
    <NodeContext.Provider
      value={{
        id,
        isSelected,
        isDisabled: () => Boolean(props.node.disabled),
        size: () => props.node.size,
        template: () => editor.templates().find((item) => item.type === props.node.type),
      }}
    >
      <div
        ref={(node) => {
          setElement(node);
          editor.registerNode(id, node);
        }}
        data-node-id={id}
        data-selected={isSelected() ? "" : undefined}
        data-disabled={props.node.disabled ? "" : undefined}
        role="group"
        aria-label={`Node ${id}`}
        tabindex={0}
        {...handlers}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target === event.currentTarget) {
            editor.graph.select({ nodes: [id] });
          }
        }}
        class={cn(
          "pointer-events-auto absolute left-0 top-0 w-max cursor-grab touch-none rounded-lg active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring has-data-node-note:-z-10",
          isSelected() && "z-10",
          /* Hidden instead of removed, so its size stays known. */
          editor.getCollapsedGroup(id) && "invisible"
        )}
        style={{
          transform: `translate(${props.node.position.x}px, ${props.node.position.y}px)`,
        }}
      >
        {props.children}
      </div>
    </NodeContext.Provider>
  );
};

export const NODE_STATUS: Record<
  Exclude<NodeStatus, "idle">,
  { label: string; variant: StatusProps["variant"]; border: string }
> = {
  running: { label: "Running", variant: "info", border: "border-blue-500/50" },
  success: { label: "Succeeded", variant: "success", border: "border-emerald-500/50" },
  error: { label: "Failed", variant: "error", border: "border-destructive/60" },
};

export interface NodeCardProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "title"> {
  title: JSX.Element;
  description?: JSX.Element;
  /** Defaults to the icon of the matching node template */
  icon?: JSX.Element;
  status?: NodeStatus;
  class?: string;
}

/** Default node appearance with an icon, title, description, and run status. */
export const NodeCard: Component<NodeCardProps> = (props) => {
  const [local, rest] = splitProps(props, [
    "title",
    "description",
    "icon",
    "status",
    "class",
    "children",
  ]);
  const editor = useNodeEditor();
  const node = useNode();
  const icon = children(() => {
    const custom = local.icon;
    if (custom !== undefined) return custom;
    const templateIcon = node.template()?.icon;
    return templateIcon && <Dynamic component={templateIcon} />;
  });
  const description = children(() => local.description);

  /* A collapsed group shows the status of the cards it hides. */
  createEffect(() => editor.setNodeStatus(node.id, local.status));
  onCleanup(() => editor.setNodeStatus(node.id, undefined));

  const status = () =>
    local.status && local.status !== "idle" ? NODE_STATUS[local.status] : undefined;

  return (
    <div
      class={cn(
        "relative flex min-h-16 w-52 items-center gap-3 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-sm transition-[border-color,box-shadow]",
        status()?.border,
        node.isDisabled() && "border-dashed bg-muted shadow-none",
        node.isSelected() && "border-primary ring-1 ring-primary",
        local.class
      )}
      {...rest}
    >
      <Show when={icon()}>
        <div
          aria-hidden="true"
          class={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary [&_svg]:size-4.5",
            node.isDisabled() && "opacity-50 grayscale"
          )}
        >
          {icon()}
        </div>
      </Show>
      <div class="min-w-0 flex-1">
        <div
          class={cn(
            "truncate text-sm font-medium",
            node.isDisabled() && "text-muted-foreground line-through"
          )}
        >
          {local.title}
        </div>
        <Show when={description()}>
          <div class="truncate text-xs text-muted-foreground">{description()}</div>
        </Show>
      </div>
      <Show when={node.isDisabled()}>
        <span class="sr-only">Disabled</span>
      </Show>
      <Show when={status()}>
        {(current) => (
          <Status
            variant={current().variant}
            animation={local.status === "running" ? "ping" : "none"}
            class="shrink-0"
          >
            <span class="sr-only">{current().label}</span>
          </Status>
        )}
      </Show>
      {local.children}
    </div>
  );
};

export interface NodeHandleProps extends Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "id"> {
  /** "target" receives connections on the left, "source" starts them on the right */
  type: NodeHandleType;
  /** Identifies the handle when a node has several of the same type */
  id?: string;
  /** Text shown next to the handle */
  label?: string;
  /** Vertical position in percent of the node height. Defaults to 50. */
  offset?: number;
  class?: string;
}

/** Connection point of a node. Drag it, or press Enter on two handles, to connect them. */
export const NodeHandle: Component<NodeHandleProps> = (props) => {
  const [local, rest] = splitProps(props, ["type", "id", "label", "offset", "class"]);
  const editor = useNodeEditor();
  const node = useNode();
  const ref = (): HandleRef => ({ nodeId: node.id, type: local.type, handleId: local.id });

  const isOrigin = () => {
    const from = editor.connectingFrom();
    return from?.nodeId === node.id && from.type === local.type && from.handleId === local.id;
  };
  const isAvailable = createMemo(() => Boolean(editor.connectingFrom()) && editor.canConnectTo(ref()));

  onMount(() => editor.measureNode(node.id));
  createEffect(on(() => local.offset, () => editor.measureNode(node.id), { defer: true }));

  let isDragging = false;

  const handlePointerDown = (event: PointerEvent & { currentTarget: HTMLButtonElement }) => {
    if (event.button !== 0 || event.ctrlKey || editor.panZoom.isSpacePressed()) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    isDragging = true;
    const point = editor.toCanvasPoint(event.clientX, event.clientY);

    /* Dragging a connected input picks up its latest edge instead of starting a new one. */
    const edge =
      local.type === "target"
        ? editor.graph
            .edges()
            .filter((item) => item.target === node.id && item.targetHandle === local.id)
            .at(-1)
        : undefined;
    if (edge) {
      const source: HandleRef = {
        nodeId: edge.source,
        type: "source",
        handleId: edge.sourceHandle,
      };
      editor.startConnection(source, point, edge.id);
    } else {
      editor.startConnection(ref(), point);
    }
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (!isDragging || !editor.connectingFrom()) return;
    editor.moveConnection(editor.toCanvasPoint(event.clientX, event.clientY));
  };

  /* Pointer clicks report a detail above zero, so only keyboard activation gets through. */
  const handleClick = (event: MouseEvent) => {
    if (event.detail !== 0) return;
    if (!editor.connectingFrom()) editor.startConnection(ref());
    else editor.finishConnection(isOrigin() ? undefined : ref());
  };

  return (
    <button
      type="button"
      aria-label={`${local.label ?? (local.type === "source" ? "Output" : "Input")} of node ${node.id}`}
      aria-pressed={isOrigin()}
      data-node-handle={getHandleKey(local.type, local.id)}
      data-handle-type={local.type}
      data-handle-id={local.id}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => {
        if (isDragging) editor.dropConnection(event.clientX, event.clientY);
        isDragging = false;
      }}
      onPointerCancel={() => {
        isDragging = false;
        editor.finishConnection();
      }}
      onClick={handleClick}
      class={cn(
        "absolute size-3 -translate-y-1/2 cursor-crosshair touch-none rounded-lg border-2 border-muted-foreground bg-background transition-colors after:absolute after:-inset-2.5 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        local.type === "target" ? "-left-1.5" : "-right-1.5",
        (isOrigin() || isAvailable()) && "border-primary bg-primary",
        editor.connectingFrom() && !isOrigin() && !isAvailable() && "opacity-40",
        local.class
      )}
      style={{ top: `${local.offset ?? 50}%` }}
      {...rest}
    >
      <Show when={local.label}>
        <span
          class={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-background px-1 text-[10px] font-medium text-muted-foreground",
            local.type === "target" ? "right-4" : "left-4"
          )}
        >
          {local.label}
        </span>
      </Show>
    </button>
  );
};
