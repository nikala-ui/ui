import { Title, Meta } from "@solidjs/meta";
import { BlockViewer } from "@/components/blocks/block-viewer";
import { Chat01 } from "@/components/blocks/chat-01";
import { BLOCKS_LIST } from "@/config/blocks";

export default function Chat01BlockPage() {
  const block = BLOCKS_LIST.find((b) => b.id === "chat-01")!;

  return (
    <>
      <Title>{block.title} — Nikala UI</Title>
      <Meta name="description" content={block.description} />

      <div class="space-y-8 pb-16">
        <BlockViewer block={block}>
          <Chat01 />
        </BlockViewer>
      </div>
    </>
  );
}
