import { Focus, ZoomIn, ZoomOut } from "lucide-solid";
import { createPanZoom } from "@nikala-ui/hooks";
import { ButtonGroup } from "@/components/ui/button-group";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { Seo } from "@/components/seo";
import { DocPageHeader } from "@/components/docs/doc-page-header";
import { DocSectionHeader } from "@/components/docs/doc-section-header";
import { DocNextSteps } from "@/components/docs/doc-next-steps";
import { DocApiTable } from "@/components/docs/doc-api-table";
import { ComponentPreview } from "@/components/component-preview";
import { CodeBlock } from "@/components/code-block";

const importCode = `import { createPanZoom } from "@/hooks/create-pan-zoom";`;

const basicUsageCode = `const panZoom = createPanZoom({ minScale: 0.5, maxScale: 2 });

<div ref={panZoom.setContainerRef} class="relative h-72 overflow-hidden border">
  <div class="absolute left-1/2 top-1/2" style={panZoom.transformStyle()}>
    Drag the background, or hold Ctrl and scroll to zoom
  </div>
</div>

<button onClick={() => panZoom.zoomIn()}>Zoom in</button>
<button onClick={() => panZoom.reset()}>{panZoom.zoomPercent()}%</button>`;

function PanZoomDemo() {
  const panZoom = createPanZoom({ minScale: 0.5, maxScale: 2 });

  return (
    <div class="w-full space-y-3">
      <div
        ref={panZoom.setContainerRef}
        class="relative h-72 w-full cursor-grab touch-none select-none overflow-hidden rounded-lg border border-border bg-background active:cursor-grabbing"
      >
        <div
          class="pointer-events-none absolute left-1/2 top-1/2"
          style={panZoom.transformStyle()}
        >
          <Card class="w-64 p-4 text-center text-sm">
            Drag the background, or hold Ctrl and scroll to zoom
          </Card>
        </div>
      </div>
      <div class="flex items-center justify-between">
        <ButtonGroup aria-label="Zoom">
          <IconButton label="Zoom out" variant="outline" size="sm" onClick={() => panZoom.zoomOut()}>
            <ZoomOut />
          </IconButton>
          <IconButton label="Zoom in" variant="outline" size="sm" onClick={() => panZoom.zoomIn()}>
            <ZoomIn />
          </IconButton>
          <IconButton label="Reset view" variant="outline" size="sm" onClick={() => panZoom.reset()}>
            <Focus />
          </IconButton>
        </ButtonGroup>
        <span class="font-mono text-xs text-muted-foreground">{panZoom.zoomPercent()}%</span>
      </div>
    </div>
  );
}

export default function CreatePanZoomDocPage() {
  return (
    <>
      <Seo
        title="createPanZoom Primitive"
        description="Reactive primitive for infinite canvas pan and zoom with trackpad gestures, wheel zoom, and spacebar navigation."
        path="/docs/hooks/create-pan-zoom"
      />

      <div class="space-y-10 pb-16">
        <DocPageHeader
          title="createPanZoom"
          badge="primitive"
          description="Reactive primitive for infinite canvas pan and zoom with trackpad gestures, wheel zoom, and spacebar navigation."
        />

        <ComponentPreview isHook name="create-pan-zoom" code={basicUsageCode}>
          <PanZoomDemo />
        </ComponentPreview>

        <div class="space-y-4">
          <DocSectionHeader title="Import" />
          <CodeBlock code={importCode} lang="tsx" />
        </div>

        <div class="space-y-6 pt-6">
          <DocSectionHeader title="API Reference" />

          <DocApiTable
            title="CreatePanZoomOptions"
            items={[
              {
                prop: "minScale",
                type: "number",
                default: "0.1",
                description: "Smallest zoom level.",
              },
              {
                prop: "maxScale",
                type: "number",
                default: "5",
                description: "Largest zoom level.",
              },
              {
                prop: "initialScale",
                type: "number",
                default: "1",
                description: "Zoom level on first render and after reset.",
              },
              {
                prop: "initialX / initialY",
                type: "number",
                default: "0",
                description: "Initial offset in pixels.",
              },
              {
                prop: "origin",
                type: "'center' | 'top-left'",
                default: "'center'",
                description: "Point the content is positioned from.",
              },
              {
                prop: "zoomStep",
                type: "number",
                default: "1.2",
                description: "Factor used by zoomIn and zoomOut.",
              },
              {
                prop: "wheelModifier",
                type: "'ctrl' | 'alt' | 'none'",
                default: "'ctrl'",
                description: "Key that turns wheel scrolling into zooming.",
              },
              {
                prop: "enablePan / enableZoom",
                type: "boolean | Accessor<boolean>",
                default: "true",
                description: "Turns each interaction on or off.",
              },
              {
                prop: "onTransformChange",
                type: "(transform: PanZoomTransform) => void",
                default: "-",
                description: "Called when the position or zoom changes.",
              },
            ]}
          />

          <DocApiTable
            title="CreatePanZoomReturn"
            items={[
              {
                prop: "x / y / scale",
                type: "Accessor<number>",
                default: "-",
                description: "Current offset and zoom level.",
              },
              {
                prop: "zoomPercent",
                type: "Accessor<number>",
                default: "-",
                description: "Zoom level as a rounded percentage.",
              },
              {
                prop: "isPanning",
                type: "Accessor<boolean>",
                default: "-",
                description: "Whether the user is dragging the canvas.",
              },
              {
                prop: "isSpacePressed",
                type: "Accessor<boolean>",
                default: "-",
                description: "Whether Space is held over the canvas.",
              },
              {
                prop: "transformStyle",
                type: "Accessor<JSX.CSSProperties>",
                default: "-",
                description: "Style for the moving content layer.",
              },
              {
                prop: "setContainerRef",
                type: "(el: HTMLElement) => void",
                default: "-",
                description: "Ref for the element that receives gestures.",
              },
              {
                prop: "zoomIn / zoomOut",
                type: "(factor?: number) => void",
                default: "-",
                description: "Zoom by one step.",
              },
              {
                prop: "setScale",
                type: "(scale: number, point?: { x: number; y: number }) => void",
                default: "-",
                description: "Set the zoom level, optionally around a point in the container.",
              },
              {
                prop: "panBy / panTo",
                type: "(x: number, y: number) => void",
                default: "-",
                description: "Move by a distance or to a position.",
              },
              {
                prop: "fitToView",
                type: "(size: { width: number; height: number }, padding?: number) => void",
                default: "-",
                description: "Fit content of the given size into the container.",
              },
              {
                prop: "reset",
                type: "() => void",
                default: "-",
                description: "Return to the initial position and zoom.",
              },
            ]}
          />
        </div>

        <DocNextSteps
          prev={{ title: "createMousePosition", href: "/docs/hooks/create-mouse-position" }}
          next={{ title: "createScrollIntoView", href: "/docs/hooks/create-scroll-into-view" }}
        />
      </div>
    </>
  );
}
