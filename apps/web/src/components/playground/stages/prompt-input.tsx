import { createSignal } from "solid-js";
import { Globe } from "lucide-solid";
import {
  PromptInput,
  PromptInputAttachButton,
  PromptInputAttachments,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputToggle,
  PromptInputToolbar,
} from "@/components/ui/prompt-input";
import type { ComponentSpec, StageProps } from "@/types";

export const config: ComponentSpec = {
  id: "prompt-input",
  name: "Prompt Input",
  props: [
    { name: "placeholder", label: "Placeholder", type: "text", default: "Ask anything..." },
    { name: "loading", label: "Loading", type: "boolean", default: false },
    { name: "disabled", label: "Disabled", type: "boolean", default: false },
  ],
  generateCode: (v) => `<PromptInput${v.loading ? " loading" : ""}${v.disabled ? " disabled" : ""} onSubmit={send}>
  <PromptInputAttachments />
  <PromptInputTextarea placeholder="${v.placeholder || "Ask anything..."}" />
  <PromptInputToolbar>
    <PromptInputAttachButton />
    <PromptInputToggle pressed={search()} onPressedChange={setSearch}>
      <Globe />
      Web search
    </PromptInputToggle>
    <PromptInputSubmit />
  </PromptInputToolbar>
</PromptInput>`,
};

export default function PromptInputStage(props: StageProps) {
  const [search, setSearch] = createSignal(false);
  return (
    <div class="w-full max-w-xl p-6">
      <PromptInput loading={props.values.loading} disabled={props.values.disabled}>
        <PromptInputAttachments />
        <PromptInputTextarea placeholder={props.values.placeholder} />
        <PromptInputToolbar>
          <PromptInputAttachButton />
          <PromptInputToggle pressed={search()} onPressedChange={setSearch}>
            <Globe />
            Web search
          </PromptInputToggle>
          <PromptInputSubmit />
        </PromptInputToolbar>
      </PromptInput>
    </div>
  );
}
