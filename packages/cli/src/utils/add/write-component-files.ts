import fs from "fs-extra";
import path from "node:path";
import pc from "picocolors";
import type { RegistryItem } from "../../types/registry.js";
import { resolveFilePath, type ProjectDirs } from "../paths.js";

/**
 * Writes registry component files to target workspace directories (ui vs blocks vs hooks).
 *
 * @param cwd - Working directory path of the target project
 * @param item - Registry item manifest containing files
 * @param dirs - Install directories of the target project
 * @param overwrite - Whether to overwrite existing files
 */
export async function writeComponentFiles(
  cwd: string,
  item: RegistryItem,
  dirs: ProjectDirs,
  overwrite: boolean = false
): Promise<void> {
  for (const file of item.files) {
    const targetFilePath = resolveFilePath(file, dirs);
    const displayPath = path.relative(cwd, targetFilePath);

    if ((await fs.pathExists(targetFilePath)) && !overwrite) {
      console.log(pc.yellow(`  ⚠️  ${displayPath} already exists. Use --overwrite to replace.`));
      continue;
    }

    await fs.ensureDir(path.dirname(targetFilePath));
    await fs.writeFile(targetFilePath, file.content, "utf-8");
    console.log(pc.green(`  ✓ Added ${displayPath}`));
  }
}
