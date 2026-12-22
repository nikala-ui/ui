import { For, Show, type Component } from "solid-js";
import { MoveDiagonal2, StickyNote } from "lucide-solid";
import { IconButton } from "@/components/ui/icon-button";
import { Textarea } from "@/components/ui/textarea";
import type { NodePosition, NodeSize } from "@/hooks/create-node-graph";
import { cn } from "@/lib/cn";
import { KEYBOARD_STEP, useNode, useNodeEditor } from "./context.js";

const DEFAULT_NOTE_SIZE = { width: 240, height: 120 };
const MIN_NOTE_SIZE = { width: 160, height: 96 };

type NoteColor = "yellow" | "blue" | "green" | "neutral";

const NOTE_COLORS: Record<NoteColor, { note: string; swatch: string }> = {
  yellow: { note: "border-amber-500/40 bg-amber-500/15", swatch: "bg-amber-500" },
  blue: { note: "border-blue-500/40 bg-blue-500/15", swatch: "bg-blue-500" },
  green: { note: "border-emerald-500/40 bg-emerald-500/15", swatch: "bg-emerald-500" },
  neutral: { note: "border-border bg-muted", swatch: "bg-muted-foreground" },
};

/** Resizable note behind the nodes. Nodes placed on top of it move along when it is dragged. */
export const NoteContent: Component<{ data: { label?: string; color?: string } }> = (props) => {
  const editor = useNodeEditor();
  const node = useNode();
  const color = () =>
    props.data.color && props.data.color in NOTE_COLORS ? (props.data.color as NoteColor) : "yellow";

  let resizeStart: { pointer: NodePosition; size: NodeSize } | undefined;
  const getSize = (): NodeSize => {
    /* Copied, because the stored size changes while the note is being resized. */
    const { width, height } = node.size() ?? editor.geometry[node.id] ?? DEFAULT_NOTE_SIZE;
    return { width, height };
  };
  const resizeTo = (width: number, height: number) =>
    editor.graph.resizeNode(
      node.id,
      {
        width: Math.round(Math.max(width, MIN_NOTE_SIZE.width)),
        height: Math.round(Math.max(height, MIN_NOTE_SIZE.height)),
      },
      { transient: true }
    );

  const handleResizeKeyDown = (event: KeyboardEvent) => {
    const step = {
      ArrowUp: [0, -KEYBOARD_STEP],
      ArrowDown: [0, KEYBOARD_STEP],
      ArrowLeft: [-KEYBOARD_STEP, 0],
      ArrowRight: [KEYBOARD_STEP, 0],
    }[event.key];
    if (!step) return;
    event.preventDefault();
    const size = getSize();
    resizeTo(size.width + step[0], size.height + step[1]);
  };

  return (
    <div
      data-node-note=""
      class={cn(
        "relative flex min-h-28 w-60 flex-col rounded-lg border p-2 text-foreground",
        NOTE_COLORS[color()].note,
        node.isSelected() && "ring-1 ring-primary"
      )}
      style={
        node.size() && { width: `${node.size()!.width}px`, height: `${node.size()!.height}px` }
      }
    >
      <div class="flex h-6 shrink-0 items-center justify-between px-1">
        <StickyNote aria-hidden="true" class="size-3.5 opacity-60" />
        <Show when={node.isSelected()}>
          <div role="group" aria-label="Note color" class="flex gap-1">
            <For each={Object.keys(NOTE_COLORS) as NoteColor[]}>
              {(option) => (
                <IconButton
                  label={`${option} note`}
                  variant="ghost"
                  class="size-5"
                  aria-pressed={color() === option}
                  onClick={() => editor.graph.updateNodeData(node.id, { color: option })}
                >
                  <span
                    class={cn(
                      "size-3 rounded-sm",
                      NOTE_COLORS[option].swatch,
                      color() === option && "ring-2 ring-foreground/60"
                    )}
                  />
                </IconButton>
              )}
            </For>
          </div>
        </Show>
      </div>
      <div class="min-h-0 flex-1 *:h-full">
        <Textarea
          aria-label="Note"
          value={props.data.label ?? ""}
          placeholder="Write a note..."
          onInput={(event) =>
            editor.graph.updateNodeData(
              node.id,
              { label: event.currentTarget.value },
              { transient: true }
            )
          }
          onChange={() => editor.graph.commit()}
          class={cn(
            "min-h-0 cursor-text resize-none border-0 bg-transparent px-1 py-1 shadow-none",
            node.size() ? "h-full" : "field-sizing-content min-h-16"
          )}
        />
      </div>
      <IconButton
        label="Resize note"
        variant="ghost"
        class="absolute bottom-0 right-0 size-5 cursor-nwse-resize touch-none text-muted-foreground"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          resizeStart = { pointer: editor.toCanvasPoint(event.clientX, event.clientY), size: getSize() };
        }}
        onPointerMove={(event) => {
          if (!resizeStart) return;
          const pointer = editor.toCanvasPoint(event.clientX, event.clientY);
          resizeTo(
            resizeStart.size.width + pointer.x - resizeStart.pointer.x,
            resizeStart.size.height + pointer.y - resizeStart.pointer.y
          );
        }}
        onPointerUp={() => {
          resizeStart = undefined;
          editor.graph.commit();
        }}
        onPointerCancel={() => {
          resizeStart = undefined;
          editor.graph.rollback();
        }}
        onKeyDown={handleResizeKeyDown}
      >
        <MoveDiagonal2 class="size-3" />
      </IconButton>
    </div>
  );
};
