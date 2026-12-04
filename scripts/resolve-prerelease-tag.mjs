import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { calculateNextVersion, unreleasedBody } from './prepare-release.mjs';

/**
 * @param {string} tag - e.g. "pre-2.9.0-rc2" or "pre-v2.9.0"
 * @returns {{ tagName: string, version: string, baseVersion: string }}
 */
export function resolveTag(tag) {
    const version = tag.replace(/^pre-v?/, '');
    const baseVersion = version.replace(/-rc\d+$/, '');
    return { tagName: tag, version, baseVersion };
}

/**
 * The next free release-candidate tag for `version`: `pre-X.Y.Z-rcN`, N one above the highest existing rc of that
 * exact version (a new version starts again at rc1). Existing tags are never reused.
 * @param {string} version MAJOR.MINOR.PATCH
 * @param {string[]} existingTags e.g. `git tag -l 'pre-*'`
 */
export function nextRcTag(version, existingTags) {
    const escaped = version.replaceAll('.', '\\.');
    const pattern = new RegExp(`^pre-v?${escaped}-rc(\\d+)$`);
    const highest = existingTags.reduce((max, tag) => {
        const match = pattern.exec(tag);
        return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    return `pre-${version}-rc${highest + 1}`;
}

/**
 * The version a release candidate built from this checkout is for.
 *  - `main`: `system.json` still holds the last released version, so the target is calculated from the
 *    `## [Unreleased]` entries, exactly as the release PR will calculate it.
 *  - a release branch: Unreleased was already promoted, so the target is `system.json`'s version, provided
 *    `CHANGELOG.md` has its `## [X.Y.Z]` heading.
 * Throws when neither applies (nothing to release).
 * @param {string} manifestVersion `system.json` version
 * @param {string} changelogText CHANGELOG.md
 */
export function targetVersion(manifestVersion, changelogText) {
    const unreleased = unreleasedBody(changelogText);
    if (unreleased) return calculateNextVersion(manifestVersion, unreleased).version;
    const promoted = new RegExp(`^## \\[${manifestVersion.replaceAll('.', '\\.')}\\]`, 'm');
    if (promoted.test(changelogText)) return manifestVersion;
    throw new Error('The [Unreleased] section of CHANGELOG.md is empty; nothing to release.');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
    const tag = process.argv[2];
    if (!tag) {
        console.error('Usage: node resolve-prerelease-tag.mjs <tag>');
        process.exit(1);
    }
    const { tagName, version, baseVersion } = resolveTag(tag);
    process.stdout.write(`tag_name=${tagName}\nversion=${version}\nbase_version=${baseVersion}\n`);
}
