#!/usr/bin/env node
/**
 * Writes the installable Frappe app as a standalone tree: the Python package with its
 * prebuilt assets, pyproject.toml, the README and the licence. Nothing else.
 *
 * Why: Bench inspects the app root. A package.json makes it run a Node install, and a
 * pnpm-lock.yaml makes it require pnpm and install the whole library workspace. The app
 * needs neither, because its renderer is prebuilt. The Marketplace also expects one app per
 * repository. Install, CI and releases should all use this tree.
 *
 *   node scripts/frappe/export-app.mjs <output-dir> [--git]
 *
 * --git initialises a repository with one commit, for `bench get-app <output-dir>`.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--'));
if (!out) throw Error('Usage: node scripts/frappe/export-app.mjs <output-dir> [--git]');
const target = resolve(out);
if (basename(target) !== 'aibyters_charts') throw Error('The output directory must be named aibyters_charts; Bench derives the app name from it.');
if (existsSync(target) && readdirSync(target).length) throw Error(`Refusing to write into a non-empty directory: ${target}`);

execFileSync(process.execPath, ['scripts/frappe/verify-assets.mjs'], { stdio: 'inherit' });

mkdirSync(target, { recursive: true });
const skip = new Set(['__pycache__', 'node_modules', '.DS_Store']);
cpSync('aibyters_charts', join(target, 'aibyters_charts'), {
  recursive: true,
  filter: (source) => !skip.has(basename(source)) && !source.endsWith('.pyc'),
});
for (const file of ['pyproject.toml', 'FRAPPE_README.md', 'LICENSE']) cpSync(file, join(target, file));

// The tree must not trigger a Node install on Bench.
for (const forbidden of ['package.json', 'pnpm-lock.yaml', 'yarn.lock', 'pnpm-workspace.yaml']) {
  if (existsSync(join(target, forbidden))) throw Error(`Export must not contain ${forbidden}`);
}
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const files = walk(target);
if (!files.some((f) => f.endsWith(join('public', 'vendor', 'aibyters-charts.js')))) throw Error('Prebuilt renderer missing from export');

if (args.includes('--git')) {
  const git = (...a) => execFileSync('git', a, { cwd: target, stdio: 'inherit' });
  git('init', '--quiet', '--initial-branch', 'main');
  git('add', '-A');
  git('-c', 'user.name=AI Byters release', '-c', 'user.email=contact@aibyters.com', 'commit', '--quiet', '-m', 'AI Byters Charts app export');
} else {
  rmSync(join(target, '.git'), { recursive: true, force: true });
}
console.log(`Exported standalone Frappe app: ${files.length} files to ${target}`);
