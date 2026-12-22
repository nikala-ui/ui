import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { add } from "../../../../packages/cli/src/commands/add";
import { upgradeCommand } from "../../../../packages/cli/src/commands/upgrade";
import { getProjectDirs, resolveFilePath } from "../../../../packages/cli/src/utils/paths";

describe("CLI add and upgrade", () => {
  let cwd: string;
  let output: string;
  const read = (file: string) => fs.readFileSync(path.join(cwd, file), "utf-8");

  beforeEach(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), "nikala-cli-"));
    fs.writeFileSync(
      path.join(cwd, "nikala.config.json"),
      JSON.stringify({ alias: { components: "src/components/ui", hooks: "src/primitives" } })
    );
    output = "";
    vi.spyOn(process, "cwd").mockReturnValue(cwd);
    vi.spyOn(console, "log").mockImplementation((line = "") => {
      output += `${line}\n`;
    });
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.exitCode = undefined;
    fs.rmSync(cwd, { recursive: true, force: true });
  });

  it("fails when an item does not exist", async () => {
    await add(["does-not-exist"]);
    expect(process.exitCode).toBe(1);
    expect(output).toContain("does-not-exist");
    expect(output).not.toContain("Successfully");
  });

  it("installs valid items but still reports the missing ones", async () => {
    await add(["kbd", "does-not-exist"]);
    expect(process.exitCode).toBe(1);
    expect(fs.existsSync(path.join(cwd, "src/components/ui/kbd.tsx"))).toBe(true);
  });

  it.each([
    ["hero-01", "src/components/blocks/hero-01.tsx"],
    ["theme-manager", "src/components/ui/theme-toggle.tsx"],
    ["rich-text-editor", "src/components/ui/rich-text-editor/index.ts"],
    ["create-hover", "src/primitives/create-hover.ts"],
  ])("upgrades %s in place", async (name, file) => {
    await add([name]);
    const original = read(file);
    fs.writeFileSync(path.join(cwd, file), "outdated");

    await upgradeCommand([name]);

    expect(read(file)).toBe(original);
    expect(process.exitCode).toBeUndefined();
  });

  it("rejects registry files that escape their target directory", () => {
    const dirs = getProjectDirs(cwd);
    for (const filePath of ["ui/../../../../x.ts", "../x.ts", "hooks/../x.ts"]) {
      expect(() =>
        resolveFilePath({ path: filePath, content: "", type: "registry:ui" }, dirs)
      ).toThrow("escapes");
    }
  });
});
