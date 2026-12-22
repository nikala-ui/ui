import { For, Show, createSignal, onCleanup, type Component } from "solid-js";
import { createStore, produce } from "solid-js/store";
import { ArrowDown, Brain, Eraser, FileText, Globe, Languages, MessagesSquare, Sparkles } from "lucide-solid";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Empty, EmptyAction, EmptyDescription, EmptyIcon, EmptyTitle } from "@/components/ui/empty";
import { IconButton } from "@/components/ui/icon-button";
import { Message, MessageAvatar, MessageContent } from "@/components/ui/message";
import {
  PromptInput,
  PromptInputAttachButton,
  PromptInputAttachments,
  PromptInputModelMenu,
  PromptInputSteps,
  PromptInputSubmit,
  PromptInputSwitch,
  PromptInputTextarea,
  PromptInputToggle,
  PromptInputToolbar,
  type PromptCommand,
  type PromptMessage,
} from "@/components/ui/prompt-input";
import { Spinner } from "@/components/ui/spinner";
import { createChatScroll } from "@/hooks/create-chat-scroll";

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  files: string[];
}

const MODELS = [
  { value: "fast", label: "Fast", description: "Quick answers to simple questions" },
  { value: "balanced", label: "Balanced", description: "For everyday tasks" },
  { value: "precise", label: "Precise", description: "For your toughest challenges" },
];

const EFFORTS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "max", label: "Max" },
];

const SUGGESTIONS = ["Plan a weekend in Tbilisi", "Explain signals in SolidJS"];
const WORD_DELAY = 45;

export const Chat01: Component = () => {
  const [messages, setMessages] = createStore<ChatMessage[]>([]);
  const [isResponding, setIsResponding] = createSignal(false);
  const [model, setModel] = createSignal("balanced");
  const [effort, setEffort] = createSignal("medium");
  const [useMemory, setUseMemory] = createSignal(true);
  const [useSearch, setUseSearch] = createSignal(false);
  const [useThinking, setUseThinking] = createSignal(false);
  const [viewport, setViewport] = createSignal<HTMLDivElement>();
  const scroll = createChatScroll({ target: viewport, trigger: () => [messages.length, messages.at(-1)?.text] });

  let nextId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  const addMessage = (role: ChatMessage["role"], text: string, files: string[] = []) => {
    setMessages(produce((all) => void all.push({ id: nextId++, role, text, files })));
  };

  const stop = () => {
    clearTimeout(timer);
    setIsResponding(false);
  };

  /* Demo response that types a fixed text. Replace it with a request to your own backend. */
  const send = ({ text, files }: PromptMessage) => {
    addMessage("user", text, files.map((file) => file.name));
    const options = [`${effort()} effort`, useMemory() && "memory", useSearch() && "web search", useThinking() && "thinking"].filter(Boolean);
    const label = MODELS.find((item) => item.value === model())?.label;
    const words =
      `This is a simulated answer from the ${label} model with ${options.join(", ")}. Connect your own backend to stream a real response here.`.split(
        " "
      );

    addMessage("assistant", "");
    const index = messages.length - 1;
    setIsResponding(true);
    const typeNext = (count: number) => {
      setMessages(index, "text", words.slice(0, count).join(" "));
      if (count < words.length) timer = setTimeout(() => typeNext(count + 1), WORD_DELAY);
      else setIsResponding(false);
    };
    timer = setTimeout(() => typeNext(1), 600);
  };

  const clear = () => {
    stop();
    setMessages([]);
  };

  const commands: PromptCommand[] = [
    { name: "summarize", description: "Summarize the conversation", icon: FileText },
    { name: "translate", description: "Translate a text", icon: Languages },
    { name: "clear", description: "Start a new conversation", icon: Eraser, onSelect: clear },
  ];

  return (
    <section class="mx-auto flex h-160 w-full max-w-3xl flex-col rounded-lg border border-border bg-background text-foreground">
      <header class="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 class="text-sm font-semibold">Assistant</h2>
        <Button variant="ghost" size="sm" disabled={messages.length === 0} onClick={clear}>
          New chat
        </Button>
      </header>

      <div class="relative min-h-0 flex-1">
        <div
          ref={setViewport}
          role="log"
          aria-label="Conversation"
          tabindex={0}
          class="h-full space-y-4 overflow-y-auto p-4 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <For
            each={messages}
            fallback={
              <Empty class="h-full border-0 bg-transparent">
                <EmptyIcon>
                  <MessagesSquare />
                </EmptyIcon>
                <EmptyTitle>How can I help?</EmptyTitle>
                <EmptyDescription>Ask a question, attach a file, or type / for commands.</EmptyDescription>
                <EmptyAction class="flex-wrap justify-center">
                  <For each={SUGGESTIONS}>
                    {(text) => (
                      <Button variant="outline" size="sm" onClick={() => send({ text, files: [] })}>
                        {text}
                      </Button>
                    )}
                  </For>
                </EmptyAction>
              </Empty>
            }
          >
            {(message) => (
              <Message align={message.role === "user" ? "end" : "start"}>
                <Show when={message.role === "assistant"}>
                  <MessageAvatar>
                    <Sparkles class="size-4 text-primary" />
                  </MessageAvatar>
                </Show>
                <MessageContent>
                  <Bubble variant={message.role === "user" ? "default" : "muted"}>
                    <BubbleContent>
                      <Show when={message.text || message.role === "user"} fallback={<Spinner size="sm" />}>
                        <span class="whitespace-pre-wrap">{message.text}</span>
                      </Show>
                      <Show when={message.files.length > 0}>
                        <span class="mt-1 flex flex-wrap gap-1">
                          <For each={message.files}>{(name) => <Badge variant="secondary">{name}</Badge>}</For>
                        </span>
                      </Show>
                    </BubbleContent>
                  </Bubble>
                </MessageContent>
              </Message>
            )}
          </For>
        </div>
        <Show when={messages.length > 0 && scroll.isScrolledUp()}>
          <IconButton
            label="Scroll to latest message"
            variant="outline"
            size="sm"
            class="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-sm"
            onClick={() => scroll.scrollToBottom({ smooth: true })}
          >
            <ArrowDown />
          </IconButton>
        </Show>
      </div>

      <div class="p-3 pt-0">
        <PromptInput
          onSubmit={send}
          loading={isResponding()}
          onStop={stop}
          commands={commands}
          accept="image/*,.pdf,.txt,.md"
          maxFiles={5}
          maxFileSize={10 * 1024 * 1024}
        >
          <PromptInputAttachments />
          <PromptInputTextarea placeholder="Ask anything, or type / for commands..." />
          <PromptInputToolbar>
            <PromptInputAttachButton />
            <PromptInputToggle pressed={useSearch()} onPressedChange={setUseSearch}>
              <Globe />
              Web search
            </PromptInputToggle>
            <PromptInputToggle pressed={useThinking()} onPressedChange={setUseThinking}>
              <Brain />
              Think
            </PromptInputToggle>
            <PromptInputModelMenu
              models={MODELS}
              value={model()}
              onChange={setModel}
              summary={EFFORTS.find((item) => item.value === effort())?.label}
            >
              <PromptInputSteps label="Effort" options={EFFORTS} value={effort()} onChange={setEffort} />
              <PromptInputSwitch
                label="Memory"
                description="Use earlier conversations"
                checked={useMemory()}
                onChange={setUseMemory}
              />
            </PromptInputModelMenu>
            <PromptInputSubmit />
          </PromptInputToolbar>
        </PromptInput>
      </div>
    </section>
  );
};

export default Chat01;
