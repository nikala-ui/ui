import { For, Show, type Component } from "solid-js";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent } from "@/components/ui/popover";
import {
  DEFAULT_NODE_SIZE,
  getCompatibleTemplates,
  useNodeEditor,
  type NodeTemplate,
} from "./context.js";

/** Searchable list of nodes to connect to a dropped line or to insert into an edge. */
export const NodePicker: Component<{ onClose: () => void }> = (props) => {
  const editor = useNodeEditor();
  let inputRef: HTMLInputElement | undefined;

  const getMatches = (search: string) => {
    const request = editor.pickerRequest();
    if (!request) return [];
    const query = search.trim().toLowerCase();
    return getCompatibleTemplates(editor.templates(), request.from).filter((template) =>
      [template.label, template.description, template.type].some((text) =>
        text?.toLowerCase().includes(query)
      )
    );
  };

  const addNode = (template: NodeTemplate<any>) => {
    const request = editor.pickerRequest();
    if (!request) return;
    const { from, edgeId, point } = request;
    const y = point.y - DEFAULT_NODE_SIZE.height / 2;

    if (edgeId) {
      editor.insertFromTemplate(template, edgeId, point);
    } else if (from?.type === "source") {
      const connection = {
        source: from.nodeId,
        sourceHandle: from.handleId,
        targetHandle: template.input || undefined,
      };
      editor.addFromTemplate(template, { x: point.x, y }, connection);
    } else if (from) {
      const connection = {
        target: from.nodeId,
        targetHandle: from.handleId,
        sourceHandle: template.output || undefined,
      };
      editor.addFromTemplate(template, { x: point.x - DEFAULT_NODE_SIZE.width, y }, connection);
    }
    props.onClose();
  };

  return (
    <Popover
      modal
      open={Boolean(editor.pickerRequest())}
      onOpenChange={(isOpen) => {
        if (!isOpen) props.onClose();
      }}
      getAnchorRect={() => editor.pickerRequest()?.anchor}
      placement="right-start"
      gutter={8}
    >
      <PopoverContent
        aria-label="Add a connected node"
        class="p-0"
        onOpenAutoFocus={(event: Event) => {
          event.preventDefault();
          /* The popover is not positioned yet, so scrolling to the input would move the page. */
          inputRef?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event: Event) => event.preventDefault()}
      >
        <Command class="border-0 shadow-none">
          {(command) => (
            <>
              <CommandInput
                ref={(element: HTMLInputElement) => (inputRef = element)}
                placeholder="Search nodes..."
                aria-label="Search nodes"
              />
              <CommandList class="max-h-64">
                <For each={getMatches(command.search())}>
                  {(template, index) => (
                    <CommandItem
                      title={template.label}
                      description={template.description}
                      icon={template.icon}
                      shouldFilter={false}
                      aria-selected={index() === command.activeIndex() ? "true" : undefined}
                      onSelect={() => addNode(template)}
                    />
                  )}
                </For>
              </CommandList>
              <Show when={getMatches(command.search()).length === 0}>
                <CommandEmpty />
              </Show>
            </>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
};
