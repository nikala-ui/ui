import fs from "fs-extra";
import path from "node:path";
import type { RegistryFile, RegistryIndexItem } from "../types/registry.js";

export interface ProjectDirs {
  components: string;
  blocks: string;
  hooks: string;
  src: string;
}

/** Items whose main file is not named after the registry item. */
const MAIN_FILE_NAMES: Record<string, string> = {
  "theme-manager": "theme-toggle",
};

/**
 * Resolves the install directories of a project from its nikala.config.json aliases.
 */
export function getProjectDirs(
  cwd: string,
  config?: { alias: { components: string; hooks?: string } } | null
): ProjectDirs {
  const components = path.resolve(cwd, config?.alias.components ?? "src/components/ui");

  return {
    components,
    blocks: path.resolve(path.dirname(components), "blocks"),
    hooks: path.resolve(cwd, config?.alias.hooks ?? "src/hooks"),
    src: path.resolve(cwd, "src"),
  };
}

/**
 * Maps a registry file to its destination and rejects paths that escape the target directory.
 */
export function resolveFilePath(file: RegistryFile, dirs: ProjectDirs): string {
  let baseDir = dirs.src;
  let relativePath = file.path;

  if (file.path.startsWith("ui/")) {
    baseDir = dirs.components;
    relativePath = file.path.slice("ui/".length);
  } else if (file.path.startsWith("blocks/") || file.type === "registry:block") {
    baseDir = dirs.blocks;
    relativePath = file.path.replace(/^blocks\//, "");
  } else if (file.path.startsWith("hooks/")) {
    baseDir = dirs.hooks;
    relativePath = file.path.slice("hooks/".length);
  }

  const resolved = path.resolve(baseDir, relativePath);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error(`Registry file path "${file.path}" escapes its target directory.`);
  }
  return resolved;
}

/**
 * Finds the main local file of an installed registry item, or null when it is not installed.
 */
export async function findInstalledPath(
  item: Pick<RegistryIndexItem, "name" | "type">,
  dirs: ProjectDirs
): Promise<string | null> {
  const baseDir =
    item.type === "registry:hook"
      ? dirs.hooks
      : item.type === "registry:block"
        ? dirs.blocks
        : dirs.components;
  const name = MAIN_FILE_NAMES[item.name] ?? item.name;

  for (const candidate of [`${name}.tsx`, `${name}.ts`, `${name}/index.ts`, `${name}/index.tsx`]) {
    const candidatePath = path.join(baseDir, candidate);
    if (await fs.pathExists(candidatePath)) return candidatePath;
  }
  return null;
}
