#!/usr/bin/env node
/**
 * Prepare a release PR's files for a target version.
 *
 *   node scripts/prepare-release.mjs 2.19.0 [--date 2026-11-30]
 *
 * It bumps `package.json`, `package-lock.json` and `system.json`, moves the `## [Unreleased]` entries of
 * `CHANGELOG.md` under a new `## [X.Y.Z] - date` heading, and points the README version badge at X.Y.Z.
 * Everything else (docs sync review, e2e) stays a human step; see `.docs/RELEASE.md`.
 *
 * The pure helpers are exported so `tests/unit/prepare-release.test.mjs` can cover them without touching disk.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER = /^\d+\.\d+\.\d+$/;
/** `## [Unreleased]` as a heading line. Anchored so prose that merely mentions it (the changelog intro) never matches. */
const UNRELEASED_HEADING = /^## \[Unreleased\][ \t]*$/m;

/** @param {string} version @returns {[number, number, number]} */
const parts = (version) => version.split('.').map(Number);

/** True when `a` is a higher MAJOR.MINOR.PATCH than `b`. */
export function isNewerVersion(a, b) {
    const [x, y] = [parts(a), parts(b)];
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
}

/**
 * Move the Unreleased entries under a dated version heading, leaving an empty Unreleased section.
 * @param {string} text CHANGELOG.md
 * @param {string} version
 * @param {string} date YYYY-MM-DD
 */
export function promoteChangelog(text, version, date) {
    const match = UNRELEASED_HEADING.exec(text);
    if (!match) throw new Error('No "## [Unreleased]" heading found in CHANGELOG.md');
    const afterHeading = match.index + match[0].length;
    const rest = text.slice(afterHeading);
    const next = rest.search(/\n## \[/);
    const body = (next === -1 ? rest : rest.slice(0, next)).trim();
    if (!body) throw new Error('The [Unreleased] section of CHANGELOG.md is empty; nothing to release.');
    if (new RegExp(`^## \\[${version.replaceAll('.', '\\.')}\\]`, 'm').test(text)) {
        throw new Error(`CHANGELOG.md already has a [${version}] section.`);
    }
    return `${text.slice(0, afterHeading)}\n\n## [${version}] - ${date}\n${rest.replace(/^\s*\n/, '\n')}`;
}

/**
 * Replace the first `count` `"version": "..."` values (package.json has one, package-lock.json two: the root and
 * `packages[""]`). Text-based so the files keep their exact formatting.
 */
export function setJsonVersion(text, version, count = 1) {
    let n = 0;
    return text.replace(/("version":\s*")[^"]*(")/g, (whole, open, close) =>
        n++ < count ? `${open}${version}${close}` : whole
    );
}

/** Point the README's shields.io version badge at `version`. */
export function setReadmeBadge(text, version) {
    if (!/badge\/version-[^-]+-/.test(text)) throw new Error('README.md has no version badge to update.');
    return text.replace(/(badge\/version-)[^-]+(-)/, `$1${version}$2`);
}

/** @param {string} root @param {string} version @param {string} date */
export function prepareRelease(root, version, date) {
    if (!SEMVER.test(version)) throw new Error(`"${version}" is not MAJOR.MINOR.PATCH.`);
    const file = (name) => path.join(root, name);
    const read = (name) => fs.readFileSync(file(name), 'utf8');
    const current = JSON.parse(read('system.json')).version;
    if (!isNewerVersion(version, current)) throw new Error(`${version} is not newer than the current ${current}.`);

    const writes = {
        'package.json': setJsonVersion(read('package.json'), version),
        'package-lock.json': setJsonVersion(read('package-lock.json'), version, 2),
        'system.json': setJsonVersion(read('system.json'), version),
        'CHANGELOG.md': promoteChangelog(read('CHANGELOG.md'), version, date),
        'README.md': setReadmeBadge(read('README.md'), version)
    };
    for (const [name, content] of Object.entries(writes)) fs.writeFileSync(file(name), content);
    return { previous: current, files: Object.keys(writes) };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
    const [version, flag, dateArg] = process.argv.slice(2);
    if (!version) {
        console.error('Usage: node scripts/prepare-release.mjs <X.Y.Z> [--date YYYY-MM-DD]');
        process.exit(1);
    }
    const date = flag === '--date' && dateArg ? dateArg : new Date().toISOString().slice(0, 10);
    try {
        const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
        const { previous, files } = prepareRelease(root, version, date);
        console.log(`Prepared ${version} (was ${previous}): ${files.join(', ')}`);
    } catch (error) {
        console.error(`ERROR: ${error.message}`);
        process.exit(1);
    }
}
