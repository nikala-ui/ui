import { createSignal, onCleanup } from "solid-js";
import { FileText, Globe, Languages } from "lucide-solid";
import {
  PromptInput,
  PromptInputAttachButton,
  PromptInputAttachments,
  PromptInputModelMenu,
  PromptInputSelect,
  PromptInputSteps,
  PromptInputSubmit,
  PromptInputSwitch,
  PromptInputTextarea,
  PromptInputToggle,
  PromptInputToolbar,
} from "@/components/ui/prompt-input";
import { Kbd } from "@/components/ui/kbd";
import { List, ListItem } from "@/components/ui/list";
import { Seo } from "@/components/seo";
import { DocPageHeader } from "@/components/docs/doc-page-header";
import { DocSectionHeader } from "@/components/docs/doc-section-header";
import { DocNextSteps } from "@/components/docs/doc-next-steps";
import { DocApiTable } from "@/components/docs/doc-api-table";
import { ComponentPreview } from "@/components/component-preview";
import { CodeBlock } from "@/components/code-block";

const importCode = `import {
  PromptInput,
  PromptInputAttachButton,
  PromptInputAttachments,
  PromptInputModelMenu,
  PromptInputSelect,
  PromptInputSteps,
  PromptInputSubmit,
  PromptInputSwitch,
  PromptInputTextarea,
  PromptInputToggle,
  PromptInputToolbar,
} from "@/components/ui/prompt-input";`;

const basicUsageCode = `<PromptInput
  onSubmit={({ text, files }) => send(text, files)}
  loading={isResponding()}
  onStop={stop}
  commands={[{ name: "summarize", description: "Summarize the conversation" }]}
>
  <PromptInputAttachments />
  <PromptInputTextarea placeholder="Ask anything..." />
  <PromptInputToolbar>
    <PromptInputAttachButton />
    <PromptInputToggle pressed={search()} onPressedChange={setSearch}>
      <Globe />
      Web search
    </PromptInputToggle>
    <PromptInputSelect label="Model" options={MODELS} value={model()} onChange={setModel} />
    <PromptInputSubmit />
  </PromptInputToolbar>
</PromptInput>`;

const MODELS = [
  { value: "fast", label: "Fast" },
  { value: "precise", label: "Precise" },
];

const submitCode = `<PromptInput
  accept="image/*,.pdf"
  maxFiles={5}
  maxFileSize={10 * 1024 * 1024}
  onSubmit={({ text, files }) => {
    if (!isOnline()) return false; // Keeps the message in the input
    const body = new FormData();
    body.append("text", text);
    files.forEach((file) => body.append("files", file));
    void fetch("/api/chat", { method: "POST", body });
  }}
>
  ...
</PromptInput>`;

const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ["Enter"], action: "Send the message" },
  { keys: ["Shift", "Enter"], action: "Start a new line" },
  { keys: ["/"], action: "Open the commands, then use the arrow keys and Enter" },
  { keys: ["Escape"], action: "Close the commands" },
  { keys: ["Ctrl", "V"], action: "Attach a copied file or screenshot" },
];

const modelMenuCode = `<PromptInputModelMenu
  models={[
    { value: "fast", label: "Fast", description: "Quick answers to simple questions" },
    { value: "precise", label: "Precise", description: "For your toughest challenges" },
  ]}
  value={model()}
  onChange={setModel}
  summary={effort()}
>
  <PromptInputSteps label="Effort" options={EFFORTS} value={effort()} onChange={setEffort} />
  <PromptInputSwitch label="Memory" checked={memory()} onChange={setMemory} />
</PromptInputModelMenu>`;

function ModelMenuDemo() {
  const [model, setModel] = createSignal("fast");
  const [effort, setEffort] = createSignal("Medium");
  const [memory, setMemory] = createSignal(true);

  return (
    <div class="w-full max-w-xl pt-64">
      <PromptInput>
        <PromptInputTextarea />
        <PromptInputToolbar>
          <PromptInputModelMenu
            models={[
              { value: "fast", label: "Fast", description: "Quick answers to simple questions" },
              { value: "precise", label: "Precise", description: "For your toughest challenges" },
            ]}
            value={model()}
            onChange={setModel}
            summary={effort()}
          >
            <PromptInputSteps
              label="Effort"
              options={["Low", "Medium", "High"].map((value) => ({ value, label: value }))}
              value={effort()}
              onChange={setEffort}
            />
            <PromptInputSwitch label="Memory" checked={memory()} onChange={setMemory} />
          </PromptInputModelMenu>
          <PromptInputSubmit />
        </PromptInputToolbar>
      </PromptInput>
    </div>
  );
}

function PromptInputDemo() {
  const [search, setSearch] = createSignal(true);
  const [model, setModel] = createSignal("fast");
  const [isResponding, setIsResponding] = createSignal(false);
  const [sent, setSent] = createSignal("");
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  return (
    <div class="w-full max-w-xl space-y-3 pt-32">
      <PromptInput
        loading={isResponding()}
        onStop={() => {
          clearTimeout(timer);
          setIsResponding(false);
        }}
        onSubmit={({ text, files }) => {
          setSent([text, ...files.map((file) => file.name)].filter(Boolean).join(", "));
          setIsResponding(true);
          timer = setTimeout(() => setIsResponding(false), 3000);
        }}
        commands={[
          { name: "summarize", description: "Summarize the conversation", icon: FileText },
          { name: "translate", description: "Translate a text", icon: Languages },
        ]}
      >
        <PromptInputAttachments />
        <PromptInputTextarea placeholder="Ask anything, or type / for commands..." />
        <PromptInputToolbar>
          <PromptInputAttachButton />
          <PromptInputToggle pressed={search()} onPressedChange={setSearch}>
            <Globe />
            Web search
          </PromptInputToggle>
          <PromptInputSelect label="Model" options={MODELS} value={model()} onChange={setModel} />
          <PromptInputSubmit />
        </PromptInputToolbar>
      </PromptInput>
      <p class="min-h-4 text-xs text-muted-foreground">{sent() && `Sent: ${sent()}`}</p>
    </div>
  );
}

export default function PromptInputDocsPage() {
  return (
    <>
      <Seo
        title="Prompt Input Component"
        description="A message field for chat interfaces with attachments, slash commands, toggles, a model select, and a stop button."
        path="/docs/components/prompt-input"
      />

      <div class="space-y-10 pb-16">
        <DocPageHeader
          title="Prompt Input"
          badge="Component"
          description="A message field for chat interfaces with attachments, slash commands, toggles, a model select, and a stop button."
        />

        <ComponentPreview name="prompt-input" code={basicUsageCode}>
          <PromptInputDemo />
        </ComponentPreview>

        <div class="space-y-4">
          <DocSectionHeader title="Import" />
          <CodeBlock code={importCode} lang="tsx" />
        </div>

        <div class="space-y-8 pt-4">
          <DocSectionHeader title="Examples" />

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Sending messages and files</h3>
            <p class="text-sm text-muted-foreground">
              The component does not call an API. Files can be chosen, dropped, or pasted. See the{" "}
              <a href="/blocks/chat-01" class="text-primary underline-offset-4 hover:underline">Chat 01 block</a>{" "}
              for a complete conversation.
            </p>
            <CodeBlock code={submitCode} lang="tsx" />
          </div>

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Model menu with settings</h3>
            <p class="text-sm text-muted-foreground">
              Use the model menu instead of the select when models need a description or settings of their own.
            </p>
            <ComponentPreview name="prompt-input" code={modelMenuCode}>
              <ModelMenuDemo />
            </ComponentPreview>
          </div>

          <div class="space-y-3">
            <h3 class="text-lg font-semibold tracking-tight">Shortcuts</h3>
            <List>
              {SHORTCUTS.map((shortcut) => (
                <ListItem>
                  <span class="flex flex-wrap items-center gap-2 text-sm">
                    <span class="flex gap-1">
                      {shortcut.keys.map((key) => (
                        <Kbd>{key}</Kbd>
                      ))}
                    </span>
                    {shortcut.action}
                  </span>
                </ListItem>
              ))}
            </List>
          </div>
        </div>

        <div class="space-y-6 pt-6">
          <DocSectionHeader title="API Reference" />

          <DocApiTable
            title="PromptInput"
            items={[
              {
                prop: "value / defaultValue",
                type: "string",
                default: "-",
                description: "Controlled or initial text.",
              },
              {
                prop: "onValueChange",
                type: "(value: string) => void",
                default: "-",
                description: "Called when the text changes.",
              },
              {
                prop: "onSubmit",
                type: "(message: { text: string; files: File[] }) => void | boolean",
                default: "-",
                description: "Called when a message is sent. Return false to keep it in the input.",
              },
              {
                prop: "loading",
                type: "boolean",
                default: "false",
                description: "Shows the stop button while a response is running.",
              },
              {
                prop: "onStop",
                type: "() => void",
                default: "-",
                description: "Called by the stop button.",
              },
              {
                prop: "commands",
                type: "PromptCommand[]",
                default: "[]",
                description: "Offered when the text starts with a slash. A command is inserted as text unless it has onSelect.",
              },
              {
                prop: "accept",
                type: "string",
                default: "-",
                description: "Allowed file types.",
              },
              {
                prop: "maxFiles",
                type: "number",
                default: "10",
                description: "Maximum number of attachments.",
              },
              {
                prop: "maxFileSize",
                type: "number",
                default: "-",
                description: "Maximum size of a file in bytes.",
              },
              {
                prop: "disabled",
                type: "boolean",
                default: "false",
                description: "Disables all parts.",
              },
            ]}
          />

          <DocApiTable
            title="PromptInputSelect"
            items={[
              {
                prop: "options",
                type: "{ value: string; label: string }[]",
                default: "-",
                description: "Available options.",
              },
              {
                prop: "value",
                type: "string",
                default: "-",
                description: "Selected value.",
              },
              {
                prop: "onChange",
                type: "(value: string) => void",
                default: "-",
                description: "Called with the new value.",
              },
              {
                prop: "label",
                type: "string",
                default: "-",
                description: "Accessible name.",
              },
            ]}
          />

          <DocApiTable
            title="PromptInputModelMenu"
            items={[
              { prop: "models", type: "{ value: string; label: string; description?: string }[]", default: "-", description: "Available models." },
              { prop: "value / onChange", type: "string / (value: string) => void", default: "-", description: "Selected model." },
              { prop: "label", type: "string", default: "'Select a model'", description: "Heading of the menu." },
              { prop: "summary", type: "JSX.Element", default: "-", description: "Shown after the model name on the button." },
              { prop: "children", type: "JSX.Element", default: "-", description: "Settings below the models." },
            ]}
          />

          <DocApiTable
            title="PromptInputSteps and PromptInputSwitch"
            items={[
              { prop: "label", type: "string", default: "-", description: "Name of the setting." },
              { prop: "options", type: "{ value: string; label: string }[]", default: "-", description: "Steps of PromptInputSteps in order." },
              { prop: "value / checked", type: "string / boolean", default: "-", description: "Current setting." },
              { prop: "onChange", type: "(value) => void", default: "-", description: "Called with the new setting." },
              { prop: "description", type: "string", default: "-", description: "Help text of PromptInputSwitch." },
            ]}
          />

          <DocApiTable
            title="PromptInputToggle"
            items={[
              {
                prop: "pressed",
                type: "boolean",
                default: "-",
                description: "Whether the option is on.",
              },
              {
                prop: "onPressedChange",
                type: "(pressed: boolean) => void",
                default: "-",
                description: "Called when the option changes.",
              },
            ]}
          />
        </div>

        <DocNextSteps
          prev={{ title: "Pin Input", href: "/docs/components/pin-input" }}
          next={{ title: "Radio Group", href: "/docs/components/radio-group" }}
        />
      </div>
    </>
  );
}
