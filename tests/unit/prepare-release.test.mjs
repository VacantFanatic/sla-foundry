import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    calculateNextVersion,
    isNewerVersion,
    prepareRelease,
    promoteChangelog,
    setJsonVersion,
    setReadmeBadge,
    unreleasedBody
} from '../../scripts/prepare-release.mjs';

const CHANGELOG = [
    '# Changelog',
    '',
    'New entries go under `## [Unreleased]`.',
    '',
    '## [Unreleased]',
    '',
    '### Added',
    '',
    '- A thing.',
    '',
    '## [1.0.0] - 2026-01-01',
    '',
    '### Fixed',
    '',
    '- Old thing.',
    ''
].join('\n');

test('promoteChangelog moves Unreleased entries under a dated heading', () => {
    const out = promoteChangelog(CHANGELOG, '1.1.0', '2026-02-02');
    assert.match(out, /## \[Unreleased\]\n\n## \[1\.1\.0\] - 2026-02-02\n\n### Added\n\n- A thing\.\n\n## \[1\.0\.0\]/);
});

test('promoteChangelog ignores prose that mentions the Unreleased heading', () => {
    // The changelog intro quotes "## [Unreleased]"; matching it made `npm version` see an empty section.
    const out = promoteChangelog(CHANGELOG, '1.1.0', '2026-02-02');
    assert.ok(out.includes('New entries go under `## [Unreleased]`.'));
    assert.ok(out.indexOf('## [1.1.0]') > out.indexOf('\n## [Unreleased]\n'));
});

test('promoteChangelog refuses an empty Unreleased section and a duplicate version', () => {
    const empty = CHANGELOG.replace('### Added\n\n- A thing.\n\n', '');
    assert.throws(() => promoteChangelog(empty, '1.1.0', '2026-02-02'), /empty/);
    assert.throws(() => promoteChangelog(CHANGELOG, '1.0.0', '2026-02-02'), /already has/);
});

test('promoteChangelog works when Unreleased is the last section', () => {
    const out = promoteChangelog('# C\n\n## [Unreleased]\n\n- x\n', '1.1.0', '2026-02-02');
    assert.match(out, /## \[Unreleased\]\n\n## \[1\.1\.0\] - 2026-02-02\n\n- x\n/);
});

test('setJsonVersion replaces only the requested number of leading versions', () => {
    const lock =
        '{\n    "version": "1.0.0",\n    "packages": {\n        "": { "version": "1.0.0" },\n        "x": { "version": "9.9.9" }\n    }\n}';
    const out = setJsonVersion(lock, '1.1.0', 2);
    assert.equal(out.match(/1\.1\.0/g).length, 2);
    assert.ok(out.includes('"9.9.9"'));
    assert.equal(
        setJsonVersion('{"version": "1.0.0", "a": {"version": "2.0.0"}}', '1.1.0').match(/1\.1\.0/g).length,
        1
    );
});

test('setReadmeBadge updates the version badge and rejects a README without one', () => {
    const readme = '![Version](https://img.shields.io/badge/version-1.0.0-orange)';
    assert.equal(setReadmeBadge(readme, '1.1.0'), '![Version](https://img.shields.io/badge/version-1.1.0-orange)');
    assert.throws(() => setReadmeBadge('no badge', '1.1.0'), /no version badge/);
});

test('isNewerVersion compares numerically, not as text', () => {
    assert.ok(isNewerVersion('2.19.0', '2.18.1'));
    assert.ok(isNewerVersion('2.10.0', '2.9.9'));
    assert.ok(!isNewerVersion('2.18.1', '2.18.1'));
    assert.ok(!isNewerVersion('2.9.0', '2.10.0'));
});

test('prepareRelease bumps every file in a project directory and rejects a non-newer version', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sla-release-'));
    writeFileSync(join(dir, 'package.json'), '{\n    "version": "1.0.0"\n}\n');
    writeFileSync(
        join(dir, 'package-lock.json'),
        '{\n  "version": "1.0.0",\n  "packages": { "": { "version": "1.0.0" } }\n}\n'
    );
    writeFileSync(join(dir, 'system.json'), '{\n    "version": "1.0.0"\n}\n');
    writeFileSync(join(dir, 'CHANGELOG.md'), CHANGELOG);
    writeFileSync(join(dir, 'README.md'), '![Version](https://img.shields.io/badge/version-1.0.0-orange)\n');

    const result = prepareRelease(dir, '1.1.0', '2026-02-02');
    assert.equal(result.previous, '1.0.0');
    for (const name of ['package.json', 'system.json'])
        assert.equal(JSON.parse(readFileSync(join(dir, name), 'utf8')).version, '1.1.0', name);
    const lock = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'));
    assert.equal(lock.version, '1.1.0');
    assert.equal(lock.packages[''].version, '1.1.0');
    assert.match(readFileSync(join(dir, 'CHANGELOG.md'), 'utf8'), /## \[1\.1\.0\] - 2026-02-02/);
    assert.match(readFileSync(join(dir, 'README.md'), 'utf8'), /version-1\.1\.0-orange/);

    assert.throws(() => prepareRelease(dir, '1.1.0', '2026-02-03'), /not newer/);
    assert.throws(() => prepareRelease(dir, '1.1', '2026-02-03'), /MAJOR\.MINOR\.PATCH/);
});

test('the real CHANGELOG.md has an Unreleased heading the release script can find', () => {
    const real = readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8');
    assert.match(real, /^## \[Unreleased\]\s*$/m);
});

test('calculateNextVersion: Added or Changed is a minor bump, Fixed alone is a patch, breaking is major', () => {
    assert.deepEqual(calculateNextVersion('2.18.1', '### Added\n\n- x'), { version: '2.19.0', bump: 'minor' });
    assert.deepEqual(calculateNextVersion('2.18.1', '### Changed\n\n- x\n\n### Fixed\n\n- y'), {
        version: '2.19.0',
        bump: 'minor'
    });
    assert.deepEqual(calculateNextVersion('2.18.1', '### Fixed\n\n- y'), { version: '2.18.2', bump: 'patch' });
    assert.deepEqual(calculateNextVersion('2.18.1', '### Fixed\n\n- y\n- **Breaking:** z'), {
        version: '3.0.0',
        bump: 'major'
    });
    assert.deepEqual(calculateNextVersion('2.18.1', '### Removed\n\n- z'), { version: '3.0.0', bump: 'major' });
    assert.throws(() => calculateNextVersion('2.18.1', '  \n'), /nothing to release/);
});

test('unreleasedBody reads only the Unreleased section', () => {
    assert.equal(unreleasedBody(CHANGELOG), '### Added\n\n- A thing.');
    assert.equal(unreleasedBody('# C\n\n## [Unreleased]\n\n## [1.0.0]\n\n- old\n'), '');
});

test('prepareRelease with no version calculates it from the Unreleased entries', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sla-release-auto-'));
    writeFileSync(join(dir, 'package.json'), '{\n    "version": "1.0.0"\n}\n');
    writeFileSync(
        join(dir, 'package-lock.json'),
        '{\n  "version": "1.0.0",\n  "packages": { "": { "version": "1.0.0" } }\n}\n'
    );
    writeFileSync(join(dir, 'system.json'), '{\n    "version": "1.0.0"\n}\n');
    writeFileSync(join(dir, 'CHANGELOG.md'), CHANGELOG.replace('### Added', '### Fixed'));
    writeFileSync(join(dir, 'README.md'), '![Version](https://img.shields.io/badge/version-1.0.0-orange)\n');
    assert.equal(prepareRelease(dir, undefined, '2026-02-02').version, '1.0.1');
});
