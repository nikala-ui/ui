import { For, Show, createMemo, type Component } from "solid-js";
import { Plus, X } from "lucide-solid";
import { ButtonGroup } from "@/components/ui/button-group";
import { IconButton } from "@/components/ui/icon-button";
import { createHover } from "@/hooks/create-hover";
import type { GraphEdge, NodePosition } from "@/hooks/create-node-graph";
import { cn } from "@/lib/cn";
import { getCompatibleTemplates, getHandleKey, useNodeEditor, type HandleRef } from "./context.js";

function getEdgePath(from: NodePosition, to: NodePosition): string {
  const distance = Math.abs(to.x - from.x);
  const curve = to.x >= from.x ? Math.max(distance / 2, 32) : Math.min(distance / 2 + 64, 240);
  return `M ${from.x} ${from.y} C ${from.x + curve} ${from.y}, ${to.x - curve} ${to.y}, ${to.x} ${to.y}`;
}

export const EdgeLayer: Component<{ isEdgeActive?: (edge: GraphEdge) => boolean }> = (props) => {
  const editor = useNodeEditor();

  const getHandlePoint = (handle: HandleRef): NodePosition | undefined => {
    const group = editor.getCollapsedGroup(handle.nodeId);
    if (group) {
      const box = editor.getGroupBounds(group);
      const x = handle.type === "source" ? box.x + box.width : box.x;
      return { x, y: box.y + box.height / 2 };
    }
    const node = editor.graph.getNode(handle.nodeId);
    const offset = editor.geometry[handle.nodeId]?.handles[getHandleKey(handle.type, handle.handleId)];
    return node && offset && { x: node.position.x + offset.x, y: node.position.y + offset.y };
  };

  const pendingPath = () => {
    const from = editor.connectingFrom();
    const point = editor.connectionPoint();
    const start = from && getHandlePoint(from);
    if (!from || !point || !start) return undefined;
    return from.type === "source" ? getEdgePath(start, point) : getEdgePath(point, start);
  };

  const Edge: Component<{ edge: GraphEdge }> = (edgeProps) => {
    const id = edgeProps.edge.id;
    const isSelected = () => editor.graph.isEdgeSelected(id);
    const points = createMemo(() => {
      const { source, sourceHandle, target, targetHandle } = edgeProps.edge;
      const group = editor.getCollapsedGroup(source);
      if (group && group.id === editor.getCollapsedGroup(target)?.id) return undefined;
      const from = getHandlePoint({ nodeId: source, type: "source", handleId: sourceHandle });
      const to = getHandlePoint({ nodeId: target, type: "target", handleId: targetHandle });
      return from && to ? { from, to } : undefined;
    });
    const select = () => editor.graph.select({ edges: [id] });
    const hover = createHover({ delayLeave: 200 });
    const canInsert = () => getCompatibleTemplates(editor.templates()).length > 0;
    const center = () => {
      const { from, to } = points()!;
      return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    };

    return (
      <Show when={editor.detachedEdgeId() !== id && points()}>
        {(current) => (
          <>
            <svg
              class="pointer-events-none absolute left-0 top-0 size-px overflow-visible"
              fill="none"
            >
              <g
                data-edge-id={id}
                role="button"
                tabindex={0}
                aria-label={`Connection from ${edgeProps.edge.source} to ${edgeProps.edge.target}`}
                aria-pressed={isSelected()}
                onClick={select}
                {...hover.props}
                onKeyDown={(event) => {
                  if (event.key === "Enter") select();
                }}
                class="group pointer-events-auto cursor-pointer outline-none"
              >
                <path
                  d={getEdgePath(current().from, current().to)}
                  stroke="transparent"
                  stroke-width="16"
                  pointer-events="stroke"
                />
                <path
                  d={getEdgePath(current().from, current().to)}
                  stroke-width="2"
                  stroke-dasharray={props.isEdgeActive?.(edgeProps.edge) ? "6 4" : undefined}
                  class={cn(
                    "pointer-events-none stroke-muted-foreground/50 transition-colors group-hover:stroke-primary group-focus-visible:stroke-primary",
                    (isSelected() || props.isEdgeActive?.(edgeProps.edge)) && "stroke-primary"
                  )}
                >
                  <Show when={props.isEdgeActive?.(edgeProps.edge)}>
                    <animate
                      attributeName="stroke-dashoffset"
                      from="10"
                      to="0"
                      dur="0.5s"
                      repeatCount="indefinite"
                    />
                  </Show>
                </path>
              </g>
            </svg>
            <Show when={isSelected() || hover.isHovered()}>
              <ButtonGroup
                aria-label="Connection actions"
                data-edge-actions={id}
                class="pointer-events-auto absolute z-20 -translate-x-1/2 -translate-y-1/2 [&_svg]:size-3"
                style={{ left: `${center().x}px`, top: `${center().y}px` }}
                {...hover.props}
              >
                <Show when={canInsert()}>
                  <IconButton
                    label="Insert node"
                    title="Insert node"
                    variant="outline"
                    class="size-6"
                    onClick={(event) =>
                      editor.openPicker({
                        edgeId: id,
                        point: center(),
                        anchor: { x: event.clientX, y: event.clientY },
                      })
                    }
                  >
                    <Plus />
                  </IconButton>
                </Show>
                <IconButton
                  label="Remove connection"
                  title="Remove connection"
                  variant="outline"
                  class="size-6"
                  onClick={() => editor.graph.removeEdges([id])}
                >
                  <X />
                </IconButton>
              </ButtonGroup>
            </Show>
          </>
        )}
      </Show>
    );
  };

  return (
    <>
      <For each={editor.graph.edges()}>{(edge) => <Edge edge={edge} />}</For>
      <Show when={pendingPath()}>
        {(path) => (
          <svg
            aria-hidden="true"
            class="pointer-events-none absolute left-0 top-0 z-20 size-px overflow-visible"
            fill="none"
          >
            <path d={path()} stroke-width="2" stroke-dasharray="6 4" class="stroke-primary" />
          </svg>
        )}
      </Show>
    </>
  );
};
