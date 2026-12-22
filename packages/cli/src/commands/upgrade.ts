import fs from "fs-extra";
import path from "node:path";
import prompts from "prompts";
import pc from "picocolors";
import { readConfig } from "../utils/file.js";
import { getPackageName, installDependencies } from "../utils/pkg.js";
import { getRegistryIndex, getRegistryItem } from "../utils/registry.js";
import { writeComponentFiles } from "../utils/add/write-component-files.js";
import { findInstalledPath, getProjectDirs } from "../utils/paths.js";

interface UpgradeOptions {
  all?: boolean;
  overwrite?: boolean;
}

function getTypeLabel(type: string): string {
  if (type === "registry:hook") return "Hook";
  if (type === "registry:block") return "Block";
  return "Component";
}

/**
 * Command handler to inspect local components/hooks against the latest registry
 * and update them to the latest versions.
 */
export async function upgradeCommand(targets: string[] = [], options: UpgradeOptions = {}) {
  const cwd = process.cwd();
  const config = await readConfig(cwd);

  if (!config) {
    console.log(pc.red("❌ nikala.config.json not found! Run `nikala init` first."));
    process.exit(1);
  }

  const registryIndex = await getRegistryIndex();
  if (!registryIndex) {
    console.log(pc.red("❌ Failed to fetch registry index. Ensure network connection."));
    process.exit(1);
  }

  const dirs = getProjectDirs(cwd, config);

  // Inspect locally installed components, blocks, and hooks
  const installedItems: Array<{ name: string; type: string; title: string }> = [];

  for (const item of registryIndex) {
    if (await findInstalledPath(item, dirs)) {
      installedItems.push({
        name: item.name,
        type: item.type,
        title: item.title,
      });
    }
  }

  if (installedItems.length === 0) {
    console.log(pc.yellow("\n⚠️ No Nikala UI components or hooks found in your project to upgrade."));
    return;
  }

  let itemsToUpgrade: string[] = [];

  if (options.all || targets.includes("all")) {
    itemsToUpgrade = installedItems.map((i) => i.name);
  } else if (targets.length > 0) {
    itemsToUpgrade = targets.filter((t) => installedItems.some((i) => i.name === t));
    const notInstalled = targets.filter((t) => !itemsToUpgrade.includes(t));
    if (notInstalled.length > 0) {
      console.log(pc.red(`❌ Not installed locally: ${notInstalled.join(", ")}`));
      process.exitCode = 1;
      if (itemsToUpgrade.length === 0) return;
    }
  } else {
    const response = await prompts({
      type: "autocompleteMultiselect",
      name: "selected",
      message: "Select installed components/hooks to upgrade to latest version",
      choices: installedItems.map((item) => ({
        title: `${item.title} (${getTypeLabel(item.type)})`,
        value: item.name,
        selected: true,
      })),
      hint: "- Space to toggle selection. Return to confirm.",
    });

    if (!response.selected || response.selected.length === 0) {
      console.log(pc.yellow("\n❌ Upgrade cancelled. No items selected."));
      return;
    }

    itemsToUpgrade = response.selected;
  }

  // 2. Resolve internal registry component dependencies automatically
  const { resolveRegistryDependencies } = await import("../utils/registry.js");
  const resolvedUpgradeTargets = await resolveRegistryDependencies(itemsToUpgrade);

  console.log(pc.cyan(`\n🔄 Upgrading ${resolvedUpgradeTargets.length} item(s) to latest registry version...\n`));

  const requiredNpmDeps = new Set<string>();

  for (const name of resolvedUpgradeTargets) {
    const item = await getRegistryItem(name);
    if (!item) continue;

    if (item.dependencies) {
      for (const dep of item.dependencies) {
        requiredNpmDeps.add(dep);
      }
    }

    await writeComponentFiles(cwd, item, dirs, true);
    console.log(pc.green(`  ✓ Updated ${name} (${getTypeLabel(item.type)})`));
  }

  // Check npm packages upgrade
  const missingNpmDeps: string[] = [];
  const userPkgPath = path.join(cwd, "package.json");

  if (await fs.pathExists(userPkgPath)) {
    try {
      const userPkg = await fs.readJson(userPkgPath);
      const installed = { ...userPkg.dependencies, ...userPkg.devDependencies };

      for (const dep of requiredNpmDeps) {
        if (!installed[getPackageName(dep)]) {
          missingNpmDeps.push(dep);
        }
      }
    } catch {
      missingNpmDeps.push(...Array.from(requiredNpmDeps));
    }
  }

  if (missingNpmDeps.length > 0) {
    console.log(pc.yellow("\n📦 Installing newly required dependencies..."));
    await installDependencies(missingNpmDeps, cwd);
  }

  console.log(pc.green(`\n✅ Successfully upgraded ${itemsToUpgrade.length} item(s) to latest version!`));
}
