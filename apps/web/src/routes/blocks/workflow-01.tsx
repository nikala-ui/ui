import { Title, Meta } from "@solidjs/meta";
import { BlockViewer } from "@/components/blocks/block-viewer";
import { Workflow01 } from "@/components/blocks/workflow-01";
import { BLOCKS_LIST } from "@/config/blocks";

export default function Workflow01BlockPage() {
  const block = BLOCKS_LIST.find((b) => b.id === "workflow-01")!;

  return (
    <>
      <Title>{block.title} — Nikala UI</Title>
      <Meta name="description" content={block.description} />

      <div class="space-y-8 pb-16">
        <BlockViewer block={block}>
          <Workflow01 />
        </BlockViewer>
      </div>
    </>
  );
}
