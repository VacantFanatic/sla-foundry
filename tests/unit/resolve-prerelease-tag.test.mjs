import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTag, nextRcTag, targetVersion } from '../../scripts/resolve-prerelease-tag.mjs';

test('resolves plain pre-release tag', () => {
    const r = resolveTag('pre-2.9.0');
    assert.equal(r.tagName, 'pre-2.9.0');
    assert.equal(r.version, '2.9.0');
    assert.equal(r.baseVersion, '2.9.0');
});

test('resolves v-prefixed pre-release tag', () => {
    const r = resolveTag('pre-v2.9.0');
    assert.equal(r.tagName, 'pre-v2.9.0');
    assert.equal(r.version, '2.9.0');
    assert.equal(r.baseVersion, '2.9.0');
});

test('resolves rc1 tag', () => {
    const r = resolveTag('pre-2.9.0-rc1');
    assert.equal(r.tagName, 'pre-2.9.0-rc1');
    assert.equal(r.version, '2.9.0-rc1');
    assert.equal(r.baseVersion, '2.9.0');
});

test('resolves rc2 tag', () => {
    const r = resolveTag('pre-2.9.0-rc2');
    assert.equal(r.tagName, 'pre-2.9.0-rc2');
    assert.equal(r.version, '2.9.0-rc2');
    assert.equal(r.baseVersion, '2.9.0');
});

test('resolves v-prefixed rc tag', () => {
    const r = resolveTag('pre-v2.9.0-rc3');
    assert.equal(r.tagName, 'pre-v2.9.0-rc3');
    assert.equal(r.version, '2.9.0-rc3');
    assert.equal(r.baseVersion, '2.9.0');
});

test('resolves double-digit rc number', () => {
    const r = resolveTag('pre-3.0.0-rc10');
    assert.equal(r.version, '3.0.0-rc10');
    assert.equal(r.baseVersion, '3.0.0');
});

const changelog = (unreleased, released = '2.22.0') =>
    `# Changelog\n\n## [Unreleased]\n${unreleased}\n\n## [${released}] - 2026-11-01\n\n### Added\n\n- Old entry\n`;

test('nextRcTag starts at rc1 when the version has no candidate yet', () => {
    assert.equal(nextRcTag('2.23.0', []), 'pre-2.23.0-rc1');
    assert.equal(nextRcTag('2.23.0', ['pre-2.22.0-rc4', 'latest-pre']), 'pre-2.23.0-rc1');
});

test('nextRcTag continues after the highest existing rc, numerically', () => {
    assert.equal(nextRcTag('2.23.0', ['pre-2.23.0-rc1', 'pre-2.23.0-rc2', 'pre-2.23.0-rc10']), 'pre-2.23.0-rc11');
    assert.equal(nextRcTag('2.23.0', ['pre-v2.23.0-rc3']), 'pre-2.23.0-rc4');
});

test('nextRcTag does not confuse 2.23.0 with 2.230.0 or 12.23.0', () => {
    assert.equal(nextRcTag('2.23.0', ['pre-2.230.0-rc5', 'pre-12.23.0-rc7']), 'pre-2.23.0-rc1');
});

test('targetVersion calculates from the Unreleased entries on main', () => {
    assert.equal(targetVersion('2.22.0', changelog('\n### Added\n\n- A thing')), '2.23.0');
    assert.equal(targetVersion('2.22.0', changelog('\n### Fixed\n\n- A bug')), '2.22.1');
    assert.equal(targetVersion('2.22.0', changelog('\n### Changed\n\n- **Breaking** rename')), '3.0.0');
});

test('targetVersion uses system.json on a release branch (Unreleased already promoted)', () => {
    const text = changelog('', '2.23.0');
    assert.equal(targetVersion('2.23.0', text), '2.23.0');
});

test('targetVersion throws when there is nothing to release', () => {
    assert.throws(() => targetVersion('2.22.0', changelog('', '2.21.0')), /nothing to release/i);
});
