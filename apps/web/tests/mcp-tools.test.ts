import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleToolCall } from "../../../packages/mcp/src/tools/handlers";

const item = {
  name: "button",
  type: "registry:ui",
  files: [{ path: "ui/button.tsx", content: "export {};", type: "registry:ui" }],
};

describe("MCP tool input validation", () => {
  let root: string;
  let workspace: string;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "nikala-mcp-"));
    workspace = path.join(root, "project");
    fs.mkdirSync(workspace);
    fetchMock = vi.fn(async (url: string) =>
      Response.json(url.includes("/index.json") ? [] : item)
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it.each(["../../../../../../other/repo/main/x", "%2e%2e/x", "a/b", "x?y", ""])(
    "rejects registry name %j without fetching it",
    async (name) => {
      const result = await handleToolCall("install_component", { name, workspace_dir: workspace });
      expect(result).toMatchObject({ isError: true });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fs.readdirSync(workspace)).toEqual([]);
    }
  );

  it.each(["install_component", "install_hook"])(
    "%s refuses a target_dir outside the workspace",
    async (tool) => {
      for (const target_dir of ["../outside", path.join(root, "outside")]) {
        await expect(
          handleToolCall(tool, { name: "button", workspace_dir: workspace, target_dir })
        ).rejects.toThrow("inside the workspace");
      }
      expect(fs.existsSync(path.join(root, "outside"))).toBe(false);
    }
  );

  it("still installs into the workspace", async () => {
    await handleToolCall("install_component", { name: "button", workspace_dir: workspace });
    expect(fs.existsSync(path.join(workspace, "src/components/ui/button.tsx"))).toBe(true);
  });

  it("keeps registry folders separate when installing", async () => {
    const files = [
      "blocks/hero-01.tsx",
      "providers/theme-provider.tsx",
      "ui/rich-text-editor/index.ts",
      "hooks/create-form.ts",
    ].map((filePath) => ({ path: filePath, content: "export {};", type: "registry:ui" }));
    fetchMock.mockImplementation(async (url: string) =>
      Response.json(url.includes("/index.json") ? [] : { ...item, files })
    );

    await handleToolCall("install_component", { name: "mixed", workspace_dir: workspace });

    for (const expected of [
      "src/components/blocks/hero-01.tsx",
      "src/providers/theme-provider.tsx",
      "src/components/ui/rich-text-editor/index.ts",
      "src/hooks/create-form.ts",
    ]) {
      expect(fs.existsSync(path.join(workspace, expected)), expected).toBe(true);
    }
  });
});
