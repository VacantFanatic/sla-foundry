#!/usr/bin/env node
/**
 * Work out which release candidate this checkout should build (used by `.github/workflows/pre-release.yml`).
 *
 *   node scripts/next-prerelease.mjs [--target] [--branch NAME]
 *
 * Prints `KEY=value` lines for `$GITHUB_OUTPUT`: `target` (the X.Y.Z being tested), and unless `--target` is
 * given also `tag` (the next free `pre-X.Y.Z-rcN`). On `main` the target is calculated from the `## [Unreleased]`
 * changelog entries (what the release PR will pick); on a `release/*` branch it is `system.json`'s version.
 * With nothing unreleased, only a `release/*` branch may build a candidate, so `main` right after a release
 * can never produce an rc of a version that is already out. See `.docs/RELEASE.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { unreleasedBody } from './prepare-release.mjs';
import { nextRcTag, targetVersion } from './resolve-prerelease-tag.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const branchAt = args.indexOf('--branch');
const branch = branchAt !== -1 ? (args[branchAt + 1] ?? '') : '';

try {
    const manifestVersion = JSON.parse(fs.readFileSync(path.join(root, 'system.json'), 'utf8')).version;
    const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
    if (!unreleasedBody(changelog) && branch && !branch.startsWith('release/')) {
        throw new Error(
            `Nothing is unreleased on "${branch}"; release candidates come from main (with changelog entries) or a release/* branch.`
        );
    }
    const target = targetVersion(manifestVersion, changelog);
    process.stdout.write(`target=${target}\n`);
    if (!args.includes('--target')) {
        const tags = execFileSync('git', ['tag', '-l', 'pre-*'], { cwd: root, encoding: 'utf8' }).split('\n');
        process.stdout.write(`tag=${nextRcTag(target, tags)}\n`);
    }
} catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exit(1);
}
