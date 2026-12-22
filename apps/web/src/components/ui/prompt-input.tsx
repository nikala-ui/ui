import {
  For,
  Show,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  on,
  onCleanup,
  splitProps,
  useContext,
  type Accessor,
  type Component,
  type JSX,
} from "solid-js";
import { ArrowUp, Check, ChevronDown, FileText, Paperclip, Square, X } from "lucide-solid";
import { Button } from "@/components/ui/button";
import { IconButton, type IconButtonProps } from "@/components/ui/icon-button";
import { List, ListItem } from "@/components/ui/list";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider, SliderLabel, SliderThumb, SliderTrack } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea, type TextareaProps } from "@/components/ui/textarea";
import { Toggle, type ToggleProps } from "@/components/ui/toggle";
import { createControllableSignal } from "@/hooks/create-controllable-signal";
import { createDropZone } from "@/hooks/create-drop-zone";
import { cn } from "@/lib/cn";

export interface PromptMessage {
  text: string;
  files: File[];
}

export interface PromptCommand {
  /** Typed after the slash, e.g. "summarize" */
  name: string;
  description?: string;
  icon?: Component<{ class?: string }>;
  /** Runs instead of inserting the command into the text */
  onSelect?: () => void;
}

interface Attachment {
  id: string;
  file: File;
  /** Preview URL of an image */
  url?: string;
}

interface PromptInputContextValue {
  value: Accessor<string>;
  setValue: (value: string) => void;
  attachments: Accessor<Attachment[]>;
  removeAttachment: (id: string) => void;
  addFiles: (files: File[]) => void;
  openFileDialog: () => void;
  errors: Accessor<string[]>;
  isLoading: Accessor<boolean>;
  isDisabled: Accessor<boolean>;
  canSubmit: Accessor<boolean>;
  submit: () => void;
  stop: () => void;
  commands: Accessor<PromptCommand[]>;
  setTextarea: (element: HTMLTextAreaElement) => void;
  getBounds: () => DOMRect | undefined;
}

const PromptInputContext = createContext<PromptInputContextValue>();

/** Access the text, attachments, and actions of the surrounding PromptInput. */
export function usePromptInput(): PromptInputContextValue {
  const context = useContext(PromptInputContext);
  if (!context) throw new Error("PromptInput parts must be rendered inside <PromptInput>.");
  return context;
}

export interface PromptInputProps
  extends Omit<JSX.FormHTMLAttributes<HTMLFormElement>, "onSubmit" | "onChange"> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Called with the trimmed text and files. Return false to keep them in the input. */
  onSubmit?: (message: PromptMessage) => void | boolean;
  /** Turns the send button into a stop button while a response is running */
  loading?: boolean;
  onStop?: () => void;
  disabled?: boolean;
  /** Allowed files, like the accept attribute of a file input */
  accept?: string;
  /** Maximum number of attachments. Defaults to 10. */
  maxFiles?: number;
  /** Maximum size of a file in bytes */
  maxFileSize?: number;
  /** Offered when the text starts with a slash */
  commands?: PromptCommand[];
  class?: string;
}

/** Message field for chat interfaces with attachments, commands, and a toolbar. */
export const PromptInput: Component<PromptInputProps> = (props) => {
  const [local, rest] = splitProps(props, [
    "value",
    "defaultValue",
    "onValueChange",
    "onSubmit",
    "loading",
    "onStop",
    "disabled",
    "accept",
    "maxFiles",
    "maxFileSize",
    "commands",
    "class",
    "children",
  ]);

  let form: HTMLFormElement | undefined;
  let textarea: HTMLTextAreaElement | undefined;
  const [value, setValue] = createControllableSignal<string>({
    value: () => local.value,
    defaultValue: local.defaultValue ?? "",
    onChange: (next) => local.onValueChange?.(next),
  });
  const text = () => value() ?? "";

  const [attachments, setAttachments] = createSignal<Attachment[]>([]);
  const [errors, setErrors] = createSignal<string[]>([]);
  const revoke = (items: Attachment[]) =>
    items.forEach((item) => item.url && URL.revokeObjectURL(item.url));
  onCleanup(() => revoke(attachments()));

  const maxFiles = () => local.maxFiles ?? 10;
  const isDisabled = () => Boolean(local.disabled);

  const dropZone = createDropZone({
    get accept() {
      return local.accept;
    },
    get maxSize() {
      return local.maxFileSize;
    },
    disabled: isDisabled,
    onDragEnter: () => setErrors([]),
    onDrop: (files) => {
      const free = maxFiles() - attachments().length;
      const added = files.slice(0, Math.max(free, 0)).map((file) => ({
        id: createId(),
        file,
        url: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
      }));
      setAttachments((items) => [...items, ...added]);
      setErrors(files.length > free ? [`You can attach up to ${maxFiles()} files.`] : []);
      textarea?.focus({ preventScroll: true });
    },
    onDropRejected: (rejections) =>
      setErrors((current) => [
        ...current,
        ...rejections.map(({ file, errors: [error] }) => `${file.name}: ${error?.message}`),
      ]),
  });

  let nextId = 0;
  const createId = () => `attachment-${nextId++}`;

  const addFiles = (files: File[]) => {
    setErrors([]);
    dropZone.setFiles(files);
  };

  const canSubmit = () =>
    !isDisabled() && !local.loading && (text().trim() !== "" || attachments().length > 0);

  const submit = () => {
    if (!canSubmit()) return;
    const files = attachments().map((item) => item.file);
    if (local.onSubmit?.({ text: text().trim(), files }) === false) return;
    revoke(attachments());
    setAttachments([]);
    setErrors([]);
    setValue("");
    textarea?.focus({ preventScroll: true });
  };

  return (
    <PromptInputContext.Provider
      value={{
        value: text,
        setValue,
        attachments,
        removeAttachment: (id) => {
          revoke(attachments().filter((item) => item.id === id));
          setAttachments((items) => items.filter((item) => item.id !== id));
          setErrors([]);
          textarea?.focus({ preventScroll: true });
        },
        addFiles,
        openFileDialog: () => {
          setErrors([]);
          dropZone.openFileDialog();
        },
        errors,
        isLoading: () => Boolean(local.loading),
        isDisabled,
        canSubmit,
        submit,
        stop: () => {
          local.onStop?.();
          textarea?.focus({ preventScroll: true });
        },
        commands: () => local.commands ?? [],
        setTextarea: (element) => (textarea = element),
        getBounds: () => form?.getBoundingClientRect(),
      }}
    >
      <form
        ref={form}
        {...dropZone.props}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        data-dragging={dropZone.isOver() ? "" : undefined}
        class={cn(
          "relative flex w-full flex-col rounded-lg border border-input bg-card text-card-foreground shadow-sm transition-colors focus-within:border-primary data-dragging:border-dashed data-dragging:border-primary data-dragging:bg-primary/5",
          isDisabled() && "opacity-60",
          local.class
        )}
        {...rest}
      >
        {local.children}
      </form>
    </PromptInputContext.Provider>
  );
};

/* --- Attachments --- */

export interface PromptInputAttachmentsProps extends JSX.HTMLAttributes<HTMLDivElement> {
  class?: string;
}

/** Previews of the attached files and messages about files that were not accepted. */
export const PromptInputAttachments: Component<PromptInputAttachmentsProps> = (props) => {
  const [local, rest] = splitProps(props, ["class"]);
  const input = usePromptInput();

  return (
    <>
      <Show when={input.attachments().length > 0}>
        <div
          role="list"
          aria-label="Attachments"
          class={cn("flex flex-wrap gap-2 px-3 pt-3", local.class)}
          {...rest}
        >
          <For each={input.attachments()}>
            {(item) => (
              <div
                role="listitem"
                class="flex h-10 max-w-52 items-center gap-2 rounded-md border border-border bg-background pr-1"
              >
                <Show
                  when={item.url}
                  fallback={<FileText aria-hidden="true" class="ml-2.5 size-4 shrink-0 text-primary" />}
                >
                  <img src={item.url} alt="" class="size-9.5 shrink-0 rounded-l-md object-cover" />
                </Show>
                <span class="truncate text-xs font-medium">{item.file.name}</span>
                <IconButton
                  type="button"
                  label={`Remove ${item.file.name}`}
                  variant="ghost"
                  class="size-6 shrink-0 [&_svg]:size-3"
                  disabled={input.isDisabled()}
                  onClick={() => input.removeAttachment(item.id)}
                >
                  <X />
                </IconButton>
              </div>
            )}
          </For>
        </div>
      </Show>
      <div role="alert" class="px-3 text-xs text-destructive">
        <For each={input.errors()}>{(error) => <p class="pt-2">{error}</p>}</For>
      </div>
    </>
  );
};

/* --- Textarea --- */

export interface PromptInputTextareaProps
  extends Omit<TextareaProps, "value" | "defaultValue" | "onInput" | "ref"> {
  class?: string;
}

/** Grows with its content. Enter sends, Shift+Enter starts a new line. */
export const PromptInputTextarea: Component<PromptInputTextareaProps> = (props) => {
  const [local, rest] = splitProps(props, ["class", "placeholder"]);
  const input = usePromptInput();
  const listId = createUniqueId();
  const [element, setElement] = createSignal<HTMLTextAreaElement>();
  const [activeIndex, setActiveIndex] = createSignal(0);
  const [isDismissed, setIsDismissed] = createSignal(false);

  const query = () => /^\/(\S*)$/.exec(input.value())?.[1].toLowerCase();
  const matches = createMemo(() => {
    const search = query();
    if (search === undefined) return [];
    return input.commands().filter((command) => command.name.toLowerCase().includes(search));
  });
  const isListOpen = () => matches().length > 0 && !isDismissed() && !input.isDisabled();

  createEffect(
    on(query, (current) => {
      setActiveIndex(0);
      if (current === undefined) setIsDismissed(false);
    })
  );

  /* Browsers without field-sizing need the height to be set for every change. */
  createEffect(() => {
    const target = element();
    input.value();
    if (!target || CSS.supports("field-sizing", "content")) return;
    target.style.height = "auto";
    target.style.height = `${target.scrollHeight}px`;
  });

  const runCommand = (command: PromptCommand) => {
    if (command.onSelect) {
      input.setValue("");
      command.onSelect();
    } else {
      input.setValue(`/${command.name} `);
    }
    element()?.focus({ preventScroll: true });
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    /* While an input method editor composes text, Enter only confirms its suggestion. */
    if (event.isComposing || event.keyCode === 229) return;

    if (isListOpen()) {
      const count = matches().length;
      if (event.key === "ArrowDown") setActiveIndex((index) => (index + 1) % count);
      else if (event.key === "ArrowUp") setActiveIndex((index) => (index - 1 + count) % count);
      else if (event.key === "Enter" || event.key === "Tab") runCommand(matches()[activeIndex()]);
      else if (event.key === "Escape") setIsDismissed(true);
      else return;
      event.preventDefault();
      return;
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      input.submit();
    }
  };

  const handlePaste = (event: ClipboardEvent) => {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length === 0) return;
    event.preventDefault();
    input.addFiles(files);
  };

  return (
    <>
      <Show when={isListOpen()}>
        <div class="absolute inset-x-0 bottom-full z-50 mb-2 max-h-64 overflow-y-auto rounded-lg border border-border bg-popover text-popover-foreground shadow-md">
          <List id={listId} role="listbox" aria-label="Commands">
            <For each={matches()}>
              {(command, index) => (
                <ListItem
                  id={`${listId}-${index()}`}
                  role="option"
                  aria-selected={index() === activeIndex()}
                  title={`/${command.name}`}
                  subtitle={command.description}
                  icon={command.icon}
                  class={cn("cursor-pointer", index() === activeIndex() && "bg-accent")}
                  onPointerMove={() => setActiveIndex(index())}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => runCommand(command)}
                />
              )}
            </For>
          </List>
        </div>
      </Show>
      <Textarea
        ref={(target: HTMLTextAreaElement) => {
          setElement(target);
          input.setTextarea(target);
        }}
        rows={1}
        aria-label="Message"
        aria-controls={isListOpen() ? listId : undefined}
        aria-activedescendant={isListOpen() ? `${listId}-${activeIndex()}` : undefined}
        value={input.value()}
        placeholder={local.placeholder ?? "Write a message..."}
        disabled={input.isDisabled()}
        onInput={(event) => input.setValue(event.currentTarget.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        class={cn(
          "field-sizing-content max-h-52 min-h-12 resize-none border-0 bg-transparent px-4 py-3 shadow-none focus-visible:ring-0",
          local.class
        )}
        {...rest}
      />
    </>
  );
};

/* --- Toolbar --- */

export interface PromptInputToolbarProps extends JSX.HTMLAttributes<HTMLDivElement> {
  class?: string;
}

/** Row below the text. Its last child sits at the end. */
export const PromptInputToolbar: Component<PromptInputToolbarProps> = (props) => {
  const [local, rest] = splitProps(props, ["class"]);
  return (
    <div
      class={cn("flex flex-wrap items-center gap-1 px-2 pb-2 [&>:last-child]:ml-auto", local.class)}
      {...rest}
    />
  );
};

export interface PromptInputAttachButtonProps extends Omit<IconButtonProps, "label"> {
  label?: string;
}

export const PromptInputAttachButton: Component<PromptInputAttachButtonProps> = (props) => {
  const [local, rest] = splitProps(props, ["label"]);
  const input = usePromptInput();
  return (
    <IconButton
      type="button"
      label={local.label ?? "Attach files"}
      title={local.label ?? "Attach files"}
      variant="ghost"
      size="sm"
      disabled={input.isDisabled()}
      onClick={() => input.openFileDialog()}
      {...rest}
    >
      <Paperclip />
    </IconButton>
  );
};

/** Option that stays on for the next messages, e.g. "Web search". */
export const PromptInputToggle: Component<ToggleProps> = (props) => {
  const [local, rest] = splitProps(props, ["class", "disabled"]);
  const input = usePromptInput();
  return (
    <Toggle
      type="button"
      size="sm"
      disabled={local.disabled || input.isDisabled()}
      class={cn(
        "text-muted-foreground data-[pressed]:bg-primary/15 data-[pressed]:text-foreground data-[pressed]:[&_svg]:text-primary",
        local.class
      )}
      {...rest}
    />
  );
};

export interface PromptInputOption {
  value: string;
  label: string;
}

export interface PromptInputSelectProps {
  options: PromptInputOption[];
  value: string;
  onChange: (value: string) => void;
  /** Accessible name, e.g. "Model" */
  label: string;
  class?: string;
}

/** Compact select for the toolbar, e.g. to choose a model. */
export const PromptInputSelect: Component<PromptInputSelectProps> = (props) => {
  const input = usePromptInput();
  return (
    <Select<PromptInputOption>
      options={props.options}
      optionValue="value"
      optionTextValue="label"
      value={props.options.find((option) => option.value === props.value)}
      onChange={(option: PromptInputOption | null) => {
        if (option) props.onChange(option.value);
      }}
      disallowEmptySelection
      disabled={input.isDisabled()}
      class="w-auto"
      itemComponent={(item: any) => (
        <SelectItem item={item.item}>{item.item.rawValue.label}</SelectItem>
      )}
    >
      <SelectTrigger
        aria-label={props.label}
        class={cn(
          "h-8 w-auto gap-1.5 border-0 bg-transparent px-2 text-xs font-medium text-muted-foreground shadow-none hover:bg-muted",
          props.class
        )}
      >
        <SelectValue<PromptInputOption>>{(state) => state.selectedOption()?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent class="min-w-40" />
    </Select>
  );
};

/* --- Model Menu --- */

export interface PromptInputModel extends PromptInputOption {
  description?: string;
}

export interface PromptInputModelMenuProps {
  models: PromptInputModel[];
  value: string;
  onChange: (value: string) => void;
  /** Heading of the menu and accessible name of the button. Defaults to "Select a model". */
  label?: string;
  /** Shown after the model name on the button, e.g. the effort */
  summary?: JSX.Element;
  /** Settings below the models, such as PromptInputSteps and PromptInputSwitch */
  children?: JSX.Element;
  class?: string;
}

/** Panel above the input with model descriptions and optional settings. */
export const PromptInputModelMenu: Component<PromptInputModelMenuProps> = (props) => {
  const input = usePromptInput();
  const labelId = createUniqueId();
  const label = () => props.label ?? "Select a model";
  const current = () => props.models.find((model) => model.value === props.value);
  let listRef: HTMLDivElement | undefined;

  /* Arrow keys move between the models like in a radio group. */
  const handleKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    const index = props.models.findIndex((model) => model.value === props.value);
    if (event.key === " " || event.key === "Enter") event.preventDefault();
    if (!step) return;
    event.preventDefault();
    const next = (index + step + props.models.length) % props.models.length;
    props.onChange(props.models[next].value);
    listRef?.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus();
  };

  return (
    <Popover placement="top" gutter={8} sameWidth getAnchorRect={() => input.getBounds()}>
      <PopoverTrigger
        as={Button}
        type="button"
        variant="ghost"
        size="sm"
        disabled={input.isDisabled()}
        aria-label={`${label()}, ${current()?.label ?? "none"} selected`}
        class={cn("gap-1.5 bg-muted px-2.5 text-muted-foreground", props.class)}
      >
        <span class="text-foreground">{current()?.label}</span>
        {props.summary}
        <ChevronDown class="size-3.5 opacity-60" />
      </PopoverTrigger>
      <PopoverContent
        aria-labelledby={labelId}
        class="max-h-[min(28rem,70vh)] w-(--kb-popper-anchor-width) overflow-y-auto p-1.5"
      >
        <p id={labelId} class="px-2 py-1.5 text-xs text-muted-foreground">
          {label()}
        </p>
        <div ref={listRef} role="radiogroup" aria-labelledby={labelId} onKeyDown={handleKeyDown}>
          <For each={props.models}>
            {(model) => {
              const isSelected = () => model.value === props.value;
              return (
                <div
                  role="radio"
                  aria-checked={isSelected()}
                  aria-label={model.label}
                  tabindex={isSelected() ? 0 : -1}
                  onClick={() => props.onChange(model.value)}
                  class={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    isSelected() && "bg-accent"
                  )}
                >
                  <div class="min-w-0">
                    <div class="truncate text-sm font-medium">{model.label}</div>
                    <Show when={model.description}>
                      <div class="truncate text-xs text-muted-foreground">{model.description}</div>
                    </Show>
                  </div>
                  <Show when={isSelected()}>
                    <Check aria-hidden="true" class="size-4 shrink-0 text-primary" />
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
        <Show when={props.children}>
          <div class="mt-1 border-t border-border pt-1">{props.children}</div>
        </Show>
      </PopoverContent>
    </Popover>
  );
};

export interface PromptInputStepsProps {
  label: string;
  options: PromptInputOption[];
  value: string;
  onChange: (value: string) => void;
}

/** Setting with a few ordered steps, e.g. the effort of a model. */
export const PromptInputSteps: Component<PromptInputStepsProps> = (props) => {
  const last = () => props.options.length - 1;
  const index = () => Math.max(props.options.findIndex((option) => option.value === props.value), 0);

  return (
    <Slider
      class="flex-row items-center justify-between gap-4 px-2 py-2"
      minValue={0}
      maxValue={last()}
      step={1}
      value={[index()]}
      onChange={([next]: number[]) => props.onChange(props.options[next].value)}
      getValueLabel={() => props.options[index()].label}
    >
      <SliderLabel>
        {props.label} <span class="text-muted-foreground">({props.options[index()].label})</span>
      </SliderLabel>
      <div class="w-32 shrink-0 px-2.5">
        <SliderTrack class="h-1.5 bg-muted-foreground/25">
          <For each={props.options}>
            {(_, step) => (
              <span
                aria-hidden="true"
                class={cn(
                  "pointer-events-none absolute size-1.5 -translate-x-1/2 rounded-lg",
                  step() <= index() ? "bg-primary" : "bg-muted-foreground"
                )}
                style={{ left: `${(step() / last()) * 100}%` }}
              />
            )}
          </For>
          <SliderThumb
            aria-label={props.label}
            aria-valuetext={props.options[index()].label}
            class="size-4"
          />
        </SliderTrack>
      </div>
    </Slider>
  );
};

export interface PromptInputSwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Setting that can be turned on and off. */
export const PromptInputSwitch: Component<PromptInputSwitchProps> = (props) => {
  const id = createUniqueId();
  return (
    <div class="flex items-center justify-between gap-4 px-2 py-2">
      <label for={id} class="min-w-0 cursor-pointer">
        <span class="block text-sm font-medium">{props.label}</span>
        <Show when={props.description}>
          <span class="block text-xs text-muted-foreground">{props.description}</span>
        </Show>
      </label>
      <Switch id={id} checked={props.checked} onChange={(checked) => props.onChange(checked)} />
    </div>
  );
};

export interface PromptInputSubmitProps extends Omit<IconButtonProps, "label" | "type"> {}

/** Sends the message, or stops the response while one is running. */
export const PromptInputSubmit: Component<PromptInputSubmitProps> = (props) => {
  const input = usePromptInput();
  return (
    <Show
      when={input.isLoading()}
      fallback={
        <IconButton
          type="submit"
          label="Send message"
          size="sm"
          disabled={!input.canSubmit()}
          {...props}
        >
          <ArrowUp />
        </IconButton>
      }
    >
      <IconButton type="button" label="Stop response" size="sm" onClick={() => input.stop()} {...props}>
        <Square class="fill-current" />
      </IconButton>
    </Show>
  );
};
