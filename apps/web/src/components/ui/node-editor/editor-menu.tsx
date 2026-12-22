import { For, Match, Show, Switch, type Component } from "solid-js";
import { Dynamic } from "solid-js/web";
import {
  BoxSelect,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Focus,
  Group,
  Maximize2,
  Minimize2,
  Network,
  Pencil,
  Plus,
  Power,
  StickyNote,
  Trash2,
  Ungroup,
  Unlink,
} from "lucide-solid";
import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import { useNodeEditor, type MenuTarget } from "./context.js";

export const EditorMenuItems: Component<{ target?: MenuTarget }> = (props) => {
  const editor = useNodeEditor();
  const isSelectionDisabled = () =>
    editor.graph.selectedNodeIds().every((id) => editor.graph.getNode(id)?.disabled);
  const isGroup = () => props.target?.type === "group";
  const isCollapsed = () =>
    editor.graph.groups().find((group) => group.id === props.target?.id)?.collapsed;
  const isAnyGrouped = () =>
    editor.graph.selectedNodeIds().some((id) => editor.graph.getNode(id)?.groupId);

  /* A group keeps the connections between its own nodes. */
  const getConnections = () =>
    editor.graph.edges().filter(({ source, target }) => {
      const isSourceSelected = editor.graph.isNodeSelected(source);
      const isTargetSelected = editor.graph.isNodeSelected(target);
      return isGroup()
        ? isSourceSelected !== isTargetSelected
        : isSourceSelected || isTargetSelected;
    });

  return (
    <Switch
      fallback={
        <>
          <Show when={editor.templates().length > 0}>
            <ContextMenuSub>
              <ContextMenuSubTrigger class="gap-2">
                <Plus class="size-4" />
                Add node
              </ContextMenuSubTrigger>
              <ContextMenuSubContent class="w-52">
                <For each={editor.templates()}>
                  {(template) => (
                    <ContextMenuItem
                      class="gap-2"
                      onSelect={() => editor.addFromTemplate(template, props.target?.point)}
                    >
                      <Show when={template.icon}>
                        <Dynamic component={template.icon} class="size-4 text-primary" />
                      </Show>
                      {template.label}
                    </ContextMenuItem>
                  )}
                </For>
              </ContextMenuSubContent>
            </ContextMenuSub>
          </Show>
          <ContextMenuItem class="gap-2" onSelect={() => editor.addNote(props.target?.point)}>
            <StickyNote class="size-4" />
            Add note
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            class="gap-2"
            onSelect={() => void editor.pasteAt(props.target?.point)}
          >
            <ClipboardPaste class="size-4" />
            Paste
            <ContextMenuShortcut>Ctrl V</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem class="gap-2" onSelect={() => editor.graph.selectAll()}>
            <BoxSelect class="size-4" />
            Select all
            <ContextMenuShortcut>Ctrl A</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem class="gap-2" onSelect={() => editor.fitView()}>
            <Focus class="size-4" />
            Fit view
          </ContextMenuItem>
          <ContextMenuItem class="gap-2" onSelect={() => editor.tidyUp()}>
            <Network class="size-4" />
            Tidy up
          </ContextMenuItem>
        </>
      }
    >
      <Match when={props.target?.type === "node" || isGroup()}>
        <Show when={isGroup()}>
          <ContextMenuItem class="gap-2" onSelect={() => editor.toggleGroup(props.target!.id!)}>
            <Dynamic component={isCollapsed() ? Maximize2 : Minimize2} class="size-4" />
            {isCollapsed() ? "Open group" : "Collapse group"}
          </ContextMenuItem>
          <ContextMenuItem
            class="gap-2"
            onSelect={() => editor.setRenamingGroupId(props.target!.id)}
          >
            <Pencil class="size-4" />
            Rename
          </ContextMenuItem>
          <ContextMenuSeparator />
        </Show>
        <ContextMenuItem class="gap-2" onSelect={() => editor.copySelection()}>
          <ClipboardCopy class="size-4" />
          Copy
          <ContextMenuShortcut>Ctrl C</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem
          class="gap-2"
          onSelect={() => editor.graph.duplicateNodes(editor.graph.selectedNodeIds())}
        >
          <Copy class="size-4" />
          Duplicate
          <ContextMenuShortcut>Ctrl D</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem
          class="gap-2"
          disabled={getConnections().length === 0}
          onSelect={() => editor.graph.removeEdges(getConnections().map((edge) => edge.id))}
        >
          <Unlink class="size-4" />
          Disconnect
        </ContextMenuItem>
        <ContextMenuItem class="gap-2" onSelect={() => editor.toggleSelectionDisabled()}>
          <Power class="size-4" />
          {isSelectionDisabled() ? "Enable" : "Disable"}
          <ContextMenuShortcut>D</ContextMenuShortcut>
        </ContextMenuItem>
        <Show when={!isGroup() && editor.graph.selectedNodeIds().length > 1}>
          <ContextMenuItem class="gap-2" onSelect={() => editor.groupSelection()}>
            <Group class="size-4" />
            Group
            <ContextMenuShortcut>Ctrl G</ContextMenuShortcut>
          </ContextMenuItem>
        </Show>
        <Show when={isAnyGrouped()}>
          <ContextMenuItem class="gap-2" onSelect={() => editor.ungroupSelection()}>
            <Ungroup class="size-4" />
            {isGroup() ? "Ungroup" : "Remove from group"}
            <ContextMenuShortcut>Ctrl ⇧ G</ContextMenuShortcut>
          </ContextMenuItem>
        </Show>
        <ContextMenuSeparator />
        <ContextMenuItem
          class="gap-2 text-destructive focus:text-destructive"
          onSelect={() => editor.graph.removeSelected()}
        >
          <Trash2 class="size-4" />
          Delete
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      </Match>
      <Match when={props.target?.type === "edge"}>
        <ContextMenuItem
          class="gap-2 text-destructive focus:text-destructive"
          onSelect={() => editor.graph.removeSelected()}
        >
          <Trash2 class="size-4" />
          Remove connection
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      </Match>
    </Switch>
  );
};
