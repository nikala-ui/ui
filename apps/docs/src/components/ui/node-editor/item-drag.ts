import type { NodePosition } from "@/hooks/create-node-graph";
import { DRAG_THRESHOLD, isEditable, useNodeEditor } from "./context.js";

/** Selects and drags a node, or all nodes of a group, together with the rest of the selection. */
export function createItemDrag(getIds: () => string[]) {
  const editor = useNodeEditor();
  const isSelected = () => getIds().every((id) => editor.graph.isNodeSelected(id));

  let drag:
    | { pointerId: number; start: NodePosition; origins: Record<string, NodePosition>; moved: boolean }
    | undefined;

  const snap = (value: number) => {
    const grid = editor.snapToGrid();
    return grid ? Math.round(value / grid) * grid : value;
  };

  const toggleSelection = () => {
    const ids = getIds();
    const others = editor.graph.selectedNodeIds().filter((id) => !ids.includes(id));
    editor.graph.select({ nodes: isSelected() ? others : [...others, ...ids] });
  };

  const onPointerDown = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    const target = event.target as Element;
    if (event.button !== 0 || event.ctrlKey || editor.panZoom.isSpacePressed()) return;
    if (target.closest("[data-node-handle]")) return;

    if (event.shiftKey) toggleSelection();
    else if (!isSelected()) editor.graph.select({ nodes: getIds() });

    if (!isSelected() || target.closest("button, a, [data-no-drag]") || isEditable(target)) return;

    drag = {
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origins: editor.getMovingPositions(),
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (drag?.pointerId !== event.pointerId || editor.isMenuOpen()) return;
    const dx = event.clientX - drag.start.x;
    const dy = event.clientY - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) <= DRAG_THRESHOLD) return;
    drag.moved = true;

    const scale = editor.panZoom.scale();
    const positions: Record<string, NodePosition> = {};
    for (const [nodeId, origin] of Object.entries(drag.origins)) {
      positions[nodeId] = { x: snap(origin.x + dx / scale), y: snap(origin.y + dy / scale) };
    }
    editor.graph.moveNodes(positions, { transient: true });
  };

  const onPointerUp = (event: PointerEvent) => {
    if (drag?.pointerId !== event.pointerId) return;
    if (drag.moved) editor.graph.commit();
    else if (!event.shiftKey) editor.graph.select({ nodes: getIds() });
    drag = undefined;
  };

  const onPointerCancel = () => {
    if (drag?.moved) editor.graph.rollback();
    drag = undefined;
  };

  return { isSelected, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } };
}
