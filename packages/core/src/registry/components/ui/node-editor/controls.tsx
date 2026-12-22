import { children, splitProps, type Component, type JSX } from "solid-js";
import { Focus, Network, Redo2, Undo2, ZoomIn, ZoomOut } from "lucide-solid";
import { ButtonGroup } from "@/components/ui/button-group";
import { IconButton } from "@/components/ui/icon-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { useNodeEditor } from "./context.js";

interface ControlButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: JSX.Element;
}

const ControlButton: Component<ControlButtonProps> = (props) => (
  <Tooltip placement="top">
    <TooltipTrigger
      as={IconButton}
      label={props.label}
      variant="outline"
      size="sm"
      disabled={props.disabled}
      onClick={() => props.onClick()}
    >
      {props.children}
    </TooltipTrigger>
    <TooltipContent>{props.label}</TooltipContent>
  </Tooltip>
);

export interface NodeEditorControlsProps extends JSX.HTMLAttributes<HTMLDivElement> {
  class?: string;
}

/** Zoom, fit, tidy up, undo, and redo buttons. */
export const NodeEditorControls: Component<NodeEditorControlsProps> = (props) => {
  const [local, rest] = splitProps(props, ["class"]);
  const editor = useNodeEditor();

  return (
    <div class={cn("absolute bottom-3 left-3 z-20 flex flex-wrap gap-2", local.class)} {...rest}>
      <ButtonGroup aria-label="Zoom">
        <ControlButton label="Zoom out" onClick={() => editor.panZoom.zoomOut()}>
          <ZoomOut />
        </ControlButton>
        <ControlButton label="Zoom in" onClick={() => editor.panZoom.zoomIn()}>
          <ZoomIn />
        </ControlButton>
        <ControlButton label="Fit view" onClick={editor.fitView}>
          <Focus />
        </ControlButton>
        <ControlButton label="Tidy up" onClick={editor.tidyUp}>
          <Network />
        </ControlButton>
      </ButtonGroup>
      <ButtonGroup aria-label="History">
        <ControlButton label="Undo" onClick={editor.graph.undo} disabled={!editor.graph.canUndo()}>
          <Undo2 />
        </ControlButton>
        <ControlButton label="Redo" onClick={editor.graph.redo} disabled={!editor.graph.canRedo()}>
          <Redo2 />
        </ControlButton>
      </ButtonGroup>
    </div>
  );
};
