import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const registryDir = path.resolve(import.meta.dirname, "../../../../packages/core/registry");
const readManifest = (name: string) =>
  JSON.parse(fs.readFileSync(path.join(registryDir, `${name}.json`), "utf-8"));
const index: { name: string; type: string }[] = readManifest("index");

describe("Registry manifests", () => {
  it("contain at least one source file each", () => {
    const empty = index.filter(({ name }) => readManifest(name).files.length === 0);
    expect(empty.map(({ name }) => name)).toEqual([]);
  });

  it("only reference registry items that exist", () => {
    const names = new Set(index.map(({ name }) => name));
    for (const { name } of index) {
      for (const dep of readManifest(name).registryDependencies ?? []) {
        expect(names.has(dep), `${name} -> ${dep}`).toBe(true);
      }
    }
  });

  it("blocks import through the project alias and declare what they import", () => {
    for (const { name } of index.filter(({ type }) => type === "registry:block")) {
      const manifest = readManifest(name);
      for (const file of manifest.files) {
        expect(file.content, name).not.toMatch(/from "(\.\.?\/|@nikala-ui\/)/);
        for (const [, dep] of file.content.matchAll(/from "@\/(?:components\/ui|hooks)\/([^"]+)"/g)) {
          expect(manifest.registryDependencies, name).toContain(dep);
        }
      }
    }
  });

  it("hooks declare the sibling hooks they import", () => {
    for (const { name } of index.filter(({ type }) => type === "registry:hook")) {
      const manifest = readManifest(name);
      for (const file of manifest.files) {
        for (const [, dep] of file.content.matchAll(/from "\.\/([^"]+)"/g)) {
          expect(manifest.registryDependencies ?? [], name).toContain(dep);
        }
      }
    }
  });

  it("pin Kobalte, because newer major versions need SolidJS 2", () => {
    for (const { name } of index) {
      const kobalte = (readManifest(name).dependencies ?? []).filter((dep: string) =>
        dep.startsWith("@kobalte/core")
      );
      for (const dep of kobalte) expect(dep, name).toBe("@kobalte/core@^0.13.12");
    }
  });
});
