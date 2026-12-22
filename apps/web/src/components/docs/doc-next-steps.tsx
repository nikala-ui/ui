import { useLocation } from "@solidjs/router";
import { type Component, Show } from "solid-js";
import { getAdjacentPages } from "@/config/docs";
import type { DocNextStepsProps } from "@/types";

/** Previous and next links in sidebar order. The props apply to pages that are not in the sidebar. */
export const DocNextSteps: Component<DocNextStepsProps> = (props) => {
  const location = useLocation();
  const links = () => getAdjacentPages(location.pathname) ?? props;

  return (
    <div class="flex items-center justify-between border-t border-border/50 pt-6 mt-10">
      <Show when={links().prev} fallback={<div />}>
        {(prev) => (
          <a
            href={prev().href}
            class="flex flex-col gap-1 text-sm font-medium hover:text-primary transition-colors"
          >
            <span class="text-xs text-muted-foreground">← Previous</span>
            <span>{prev().title}</span>
          </a>
        )}
      </Show>

      <Show when={links().next}>
        {(next) => (
          <a
            href={next().href}
            class="flex flex-col gap-1 text-sm font-medium text-right hover:text-primary transition-colors ml-auto"
          >
            <span class="text-xs text-muted-foreground">Next →</span>
            <span>{next().title}</span>
          </a>
        )}
      </Show>
    </div>
  );
};
