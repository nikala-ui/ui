import { describe, expect, it } from "vitest";
import { getAdjacentPages } from "@/config/docs";

describe("getAdjacentPages", () => {
  it("follows the sidebar order", () => {
    const pages = getAdjacentPages("/docs/components/node-editor/");
    expect(pages?.prev?.title).toBe("Message");
    expect(pages?.next?.title).toBe("Progress");
  });

  it("ignores pages outside of the sidebar sections", () => {
    expect(getAdjacentPages("/docs/theming")).toBeUndefined();
    expect(getAdjacentPages("/docs/components/missing")).toBeUndefined();
  });
});
