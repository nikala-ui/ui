import { For, Show, createMemo, type Component } from "solid-js";
import { Dynamic } from "solid-js/web";
import { Group, Minimize2 } from "lucide-solid";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Status } from "@/components/ui/status";
import type { GraphGroup } from "@/hooks/create-node-graph";
import { cn } from "@/lib/cn";
import { NodeContext, useNodeEditor, type NodeHandleType } from "./context.js";
import { createItemDrag } from "./item-drag.js";
import { NODE_STATUS, NodeHandle } from "./node.js";

const GROUP_ICON_COUNT = 3;

export const GroupItem: Component<{ group: GraphGroup }> = (props) => {
  const editor = useNodeEditor();
  const id = props.group.id;
  const nodes = () => editor.graph.getGroupNodes(id);
  const { isSelected, handlers } = createItemDrag(() => nodes().map((node) => node.id));
  const bounds = createMemo(() => editor.getGroupBounds(props.group));
  const count = () => `${nodes().length} ${nodes().length === 1 ? "node" : "nodes"}`;
  const isDisabled = () => nodes().every((node) => node.disabled);
  const isRenaming = () => editor.renamingGroupId() === id;

  const icons = createMemo(() => {
    const types = new Set(nodes().map((node) => node.type));
    return editor
      .templates()
      .filter((template) => template.icon && types.has(template.type))
      .slice(0, GROUP_ICON_COUNT);
  });

  /* A failure matters most, then work in progress. */
  const status = () => {
    const all = nodes().map((node) => editor.nodeStatus[node.id]);
    const current = (["error", "running", "success"] as const).find((item) => all.includes(item));
    return current && { name: current, ...NODE_STATUS[current] };
  };

  /** Handle on the card that stands for the first input or last output inside the group */
  const CardHandle = (handleProps: { type: NodeHandleType }) => {
    const handle = createMemo(() => editor.getGroupHandles(id, handleProps.type)[0], undefined, {
      equals: (a, b) => a?.nodeId === b?.nodeId && a?.handleId === b?.handleId,
    });

    return (
      <Show when={handle()} keyed>
        {(current) => (
          <NodeContext.Provider
            value={{
              id: current.nodeId,
              isSelected,
              isDisabled,
              size: () => undefined,
              template: () => undefined,
            }}
          >
            <NodeHandle type={current.type} id={current.handleId} />
          </NodeContext.Provider>
        )}
      </Show>
    );
  };

  const Label = () => (
    <Show
      when={isRenaming()}
      fallback={<span class="block truncate text-sm font-medium">{props.group.label}</span>}
    >
      <Input
        data-group-name=""
        aria-label="Group name"
        value={props.group.label}
        class="h-7 cursor-text px-2"
        onDblClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            event.currentTarget.value = props.group.label;
            event.currentTarget.blur();
          }
        }}
        onBlur={(event) => {
          const label = event.currentTarget.value.trim();
          editor.setRenamingGroupId(undefined);
          if (label) editor.graph.renameGroup(id, label);
        }}
      />
    </Show>
  );

  return (
    <div
      data-group-id={id}
      data-collapsed={props.group.collapsed ? "" : undefined}
      data-selected={isSelected() ? "" : undefined}
      role="group"
      aria-label={`Group ${props.group.label}, ${count()}`}
      tabindex={0}
      {...handlers}
      onDblClick={() => editor.toggleGroup(id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) editor.toggleGroup(id);
      }}
      class={cn(
        "pointer-events-auto absolute left-0 top-0 cursor-grab touch-none rounded-lg active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        props.group.collapsed ? isSelected() && "z-10" : "-z-20"
      )}
      style={{
        transform: `translate(${bounds().x}px, ${bounds().y}px)`,
        width: `${bounds().width}px`,
        height: `${bounds().height}px`,
      }}
    >
      <Show
        when={props.group.collapsed}
        fallback={
          <div
            class={cn(
              "size-full rounded-lg border border-dashed border-primary/50 bg-primary/5",
              isSelected() && "border-solid border-primary"
            )}
          >
            <div class="flex h-11 items-center gap-2 px-3">
              <Group aria-hidden="true" class="size-4 shrink-0 text-primary" />
              <div class="min-w-0">
                <Label />
              </div>
              <span class="shrink-0 text-xs text-muted-foreground">{count()}</span>
              <IconButton
                label="Collapse group"
                title="Collapse group"
                variant="ghost"
                class="ml-auto size-7"
                onClick={() => editor.toggleGroup(id)}
              >
                <Minimize2 class="size-3.5" />
              </IconButton>
            </div>
          </div>
        }
      >
        <div class="relative isolate size-full">
          {/* Edges of two more cards make the group look like a stack */}
          <div class="absolute inset-0 -z-20 translate-x-3 translate-y-3 rounded-lg border border-primary/30 bg-card" />
          <div class="absolute inset-0 -z-10 translate-x-1.5 translate-y-1.5 rounded-lg border border-primary/40 bg-card" />
          <div
            class={cn(
              "flex size-full items-center gap-3 rounded-lg border border-primary/60 bg-card p-3 text-card-foreground shadow-sm transition-[border-color,box-shadow]",
              status()?.border,
              isDisabled() && "border-dashed bg-muted text-muted-foreground",
              isSelected() && "border-primary ring-1 ring-primary"
            )}
          >
            <div
              aria-hidden="true"
              class="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"
            >
              <Group class="size-4.5" />
            </div>
            <div class="min-w-0 flex-1">
              <Label />
              <Show when={!isRenaming()}>
                <div class="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  {count()}
                  <For each={icons()}>
                    {(template) => (
                      <Dynamic component={template.icon} class="size-3.5 shrink-0" />
                    )}
                  </For>
                </div>
              </Show>
            </div>
            <Show when={status()}>
              {(current) => (
                <Status
                  variant={current().variant}
                  animation={current().name === "running" ? "ping" : "none"}
                  class="shrink-0"
                >
                  <span class="sr-only">{current().label}</span>
                </Status>
              )}
            </Show>
          </div>
          <CardHandle type="target" />
          <CardHandle type="source" />
        </div>
      </Show>
    </div>
  );
};
