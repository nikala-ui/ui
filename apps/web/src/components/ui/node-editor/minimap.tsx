import { For, createMemo, splitProps, type Component, type JSX } from "solid-js";
import { cn } from "@/lib/cn";
import { DEFAULT_NODE_SIZE, useNodeEditor, type Bounds } from "./context.js";

export interface NodeEditorMinimapProps extends JSX.HTMLAttributes<HTMLDivElement> {
  class?: string;
}

/** Overview of the graph. Click or drag to move the view. */
export const NodeEditorMinimap: Component<NodeEditorMinimapProps> = (props) => {
  const [local, rest] = splitProps(props, ["class"]);
  const editor = useNodeEditor();
  let svgRef!: SVGSVGElement;

  const view = createMemo<Bounds>(() => {
    const scale = editor.panZoom.scale();
    return {
      x: -editor.panZoom.x() / scale,
      y: -editor.panZoom.y() / scale,
      width: editor.viewport.width() / scale,
      height: editor.viewport.height() / scale,
    };
  });

  const area = createMemo<Bounds>(() => {
    const current = view();
    const nodes = editor.nodeBounds() ?? current;
    const x = Math.min(current.x, nodes.x);
    const y = Math.min(current.y, nodes.y);
    return {
      x,
      y,
      width: Math.max(current.x + current.width, nodes.x + nodes.width) - x || 1,
      height: Math.max(current.y + current.height, nodes.y + nodes.height) - y || 1,
    };
  });

  const centerAt = (event: PointerEvent) => {
    const matrix = svgRef.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const scale = editor.panZoom.scale();
    editor.panZoom.panTo(
      editor.viewport.width() / 2 - point.x * scale,
      editor.viewport.height() / 2 - point.y * scale
    );
  };

  return (
    <div
      aria-hidden="true"
      data-node-minimap=""
      class={cn(
        "absolute bottom-3 right-3 z-20 hidden h-24 w-36 touch-none overflow-hidden rounded-md border border-border bg-card/90 p-1 shadow-sm sm:block",
        local.class
      )}
      {...rest}
    >
      <svg
        ref={svgRef}
        viewBox={`${area().x} ${area().y} ${area().width} ${area().height}`}
        class="size-full cursor-pointer"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          centerAt(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) centerAt(event);
        }}
      >
        <For each={editor.graph.groups().filter((group) => group.collapsed)}>
          {(group) => {
            const box = createMemo(() => editor.getGroupBounds(group));
            return (
              <rect
                x={box().x}
                y={box().y}
                width={box().width}
                height={box().height}
                rx="8"
                class={editor.isGroupSelected(group.id) ? "fill-primary" : "fill-primary/50"}
              />
            );
          }}
        </For>
        <For each={editor.graph.nodes().filter((node) => !editor.getCollapsedGroup(node.id))}>
          {(node) => (
            <rect
              x={node.position.x}
              y={node.position.y}
              width={(editor.geometry[node.id] ?? DEFAULT_NODE_SIZE).width}
              height={(editor.geometry[node.id] ?? DEFAULT_NODE_SIZE).height}
              rx="8"
              class={editor.graph.isNodeSelected(node.id) ? "fill-primary" : "fill-muted-foreground/40"}
            />
          )}
        </For>
        <rect
          x={view().x}
          y={view().y}
          width={view().width}
          height={view().height}
          vector-effect="non-scaling-stroke"
          stroke-width="1.5"
          class="fill-primary/5 stroke-primary"
        />
      </svg>
    </div>
  );
};
