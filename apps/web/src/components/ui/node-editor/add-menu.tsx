import { For, Show, type Component } from "solid-js";
import { Dynamic } from "solid-js/web";
import { Plus, StickyNote } from "lucide-solid";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";
import { useNodeEditor } from "./context.js";

export interface NodeEditorAddMenuProps {
  /** Button text. Defaults to "Add node". */
  label?: string;
  /** Called with the ID of the new node */
  onAdd?: (id: string) => void;
  class?: string;
}

/** Menu that places one of the editor's node templates in the center of the view. */
export const NodeEditorAddMenu: Component<NodeEditorAddMenuProps> = (props) => {
  const editor = useNodeEditor();

  return (
    <DropdownMenu placement="bottom-start">
      <DropdownMenuTrigger
        as={Button}
        variant="outline"
        size="sm"
        class={cn("absolute left-3 top-3 z-20", props.class)}
      >
        <Plus />
        {props.label ?? "Add node"}
      </DropdownMenuTrigger>
      <DropdownMenuContent class="w-60">
        <For each={editor.templates()}>
          {(template) => (
            <DropdownMenuItem
              class="gap-3"
              onSelect={() => {
                const id = editor.addFromTemplate(template);
                props.onAdd?.(id);
              }}
            >
              <Show when={template.icon}>
                <Dynamic component={template.icon} class="size-4 shrink-0 text-primary" />
              </Show>
              <span class="min-w-0">
                <span class="block font-medium">{template.label}</span>
                <Show when={template.description}>
                  <span class="block truncate text-xs text-muted-foreground">
                    {template.description}
                  </span>
                </Show>
              </span>
            </DropdownMenuItem>
          )}
        </For>
        <DropdownMenuItem class="gap-3" onSelect={() => editor.addNote()}>
          <StickyNote class="size-4 shrink-0 text-primary" />
          <span class="min-w-0">
            <span class="block font-medium">Note</span>
            <span class="block truncate text-xs text-muted-foreground">
              Documents a part of the workflow
            </span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
