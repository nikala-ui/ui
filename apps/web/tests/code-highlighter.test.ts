import { describe, expect, it, vi } from "vitest";
import { highlightCode } from "@/lib/code-highlighter";

describe("highlightCode", () => {
  it("keeps JSX tags visible when highlighting fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const html = await highlightCode('<Button class="a">Hi</Button>', "unknown-language");
    expect(html).toContain("&lt;Button");
    expect(html).not.toContain("<Button");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
