# Release Process

## Overview

Changes land on `main` as they are finished. Release candidates are built from `main`, so several merged changes
are tested together before a release exists. A release is then cut through one **release PR**:

1. **Feature and fix PRs** merge to `main` on their own (CI green, review). They carry no version bump and no
   release candidate; their changelog entries sit under `## [Unreleased]`.
2. **Release candidates** (`-rc1`, `-rc2`, …) are built from `main`. One candidate tests every change merged since
   the last release. The version is calculated from the `[Unreleased]` entries.
3. **Release PR** (`release/X.Y.Z` → `main`), opened once a candidate checks out and `main` has not moved since.
   It bumps the version, promotes the changelog and updates the README badge: no code changes.
4. **Merging the release PR** (after approval) triggers the **Release** workflow, which builds the zip and creates
   the draft stable release. Publishing the draft notifies Foundry.

CI (`main.yml`) runs on every push to `main` and every PR: version sync check, Prettier, unit tests, and dist validation. No manual steps are needed for CI.

---

## Version numbering

`system.json` and `package.json` on `main` carry the **latest released semver**; the release PR bumps them to the target (e.g. `2.9.0`). The target is **calculated**, never typed: `scripts/next-prerelease.mjs` runs the same calculation as the release PR on the `[Unreleased]` entries, so an rc built from `main` is already named for the version it will ship as. The rc suffix is injected at build time by the pre-release workflow; it never appears in committed files. If more changes merge and the calculated version changes (say a breaking entry arrives), the next candidate is `rc1` of the new version; old tags stay untouched.

Version numbers must follow [Semantic Versioning](https://semver.org/) — `MAJOR.MINOR.PATCH`, where MAJOR bumps on breaking changes, MINOR on backward-compatible features, and PATCH on backward-compatible bug fixes. Pre-release identifiers (`-rc1`, `-rc2`, …) follow the same spec's precedence rules for pre-release versions.

| Git tag         | Version shown in Foundry | What it means                              |
| --------------- | ------------------------ | ------------------------------------------ |
| `pre-2.9.0-rc1` | `2.9.0-rc1`              | First release candidate for 2.9.0          |
| `pre-2.9.0-rc2` | `2.9.0-rc2`              | Second candidate after bug fixes           |
| `pre-2.9.0`     | `2.9.0`                  | Optional final candidate with no rc suffix |
| `2.9.0`         | `2.9.0`                  | Stable release                             |

Both `pre-X.Y.Z` and `pre-vX.Y.Z` are accepted (the `v` is stripped automatically).

Testers can always confirm which candidate they have installed by checking **Settings → System** in Foundry — the version field will show `2.9.0-rc2` (or whichever rc is installed).

---

## The release cycle

### 1. Merge the changes

Feature and fix PRs merge to `main` as usual (see [CONTRIBUTING.md](../CONTRIBUTING.md)). Do not bump the
version, add a `## [X.Y.Z]` changelog heading, tag, or ask for a release candidate in these PRs.

### 2. Build and test release candidates from `main`

Once the changes you want to ship (say #439 and #440) are merged:

- **Actions → sla-industries Pre-Release → Run workflow**, choosing branch `main` and leaving the tag blank. It
  calculates the version from the `[Unreleased]` entries and uses the next free `pre-X.Y.Z-rcN`. It refuses to run
  on `main` when `[Unreleased]` is empty (nothing to release), or
- push the tag yourself on the `main` commit to test: `git tag pre-X.Y.Z-rc1 <sha> && git push origin pre-X.Y.Z-rc1`
  (`X.Y.Z` must equal the calculated version, or the workflow fails its "release target" check).

The **Pre-release** workflow patches `system.json` and `package.json` to `X.Y.Z-rc1`, patches the manifest URLs
for the dev channel, builds `sla-industries.zip`, creates a versioned GitHub pre-release (`pre-X.Y.Z-rc1`, whose
body records the commit built), and updates the `latest-pre` release. Testers install via:

```
https://github.com/VacantFanatic/sla-foundry/releases/download/latest-pre/system.json
```

**Never undo or rebuild a candidate — always bump to the next one.** Once an rc is published (it may already be
installed on a tester's Foundry), do not delete its release or tag, force-move the tag, or re-run the build to
overwrite it. Fix forward and build the next candidate (`-rc2`, `-rc3`, …); the workflow picks the next free
`pre-X.Y.Z-rcN` when the tag is left blank. A reused version number is not seen as an update by Foundry.

Fix any bug with a normal PR into `main` and build the next candidate (`-rc2`, …).

**Freeze rule:** the release must ship the `main` commit the last candidate tested. If anything merges to `main`
after the last candidate, build a new one before opening the release PR. The release PR body says whether `main`
has moved since the latest `pre-X.Y.Z-rcN`. Source `system.json` stays at the last released version on `main`
throughout; the workflow stamps the rc version at build time.

### 3. Open the release PR

When a candidate checks out and `main` has not moved since, open the release PR. Either:

- **Actions → sla-industries Prepare Release PR → Run workflow**, leaving the version blank (type one only to
  override the calculation). It opens `release/X.Y.Z` with the release commit and a checklist. Without a
  `RELEASE_PR_TOKEN` secret (a personal access token with repo and pull-request write access) GitHub does not
  start CI on a PR opened by the workflow's own token, so push any commit to the branch (or close and reopen the
  PR) to get the checks to run.
- or locally: `git checkout -b release/X.Y.Z origin/main && npm run release:prepare` (add `-- X.Y.Z` to override),
  review the diff, run `npx prettier --write .`, commit and open the PR yourself. The branch must be named
  `release/X.Y.Z` for the version the script chose, or the merge will not trigger the release.

`scripts/prepare-release.mjs` does the mechanical part: `package.json`, `package-lock.json` and `system.json`
get the new version, the `## [Unreleased]` entries move under `## [X.Y.Z] - date` (leaving `[Unreleased]` empty;
it refuses if there is nothing to release), and the README version badge changes to X.Y.Z. It is covered by
`tests/unit/prepare-release.test.mjs`.

Then, on the release branch:

1. Tidy the release notes (merge duplicate `### Added`/`### Changed`/`### Fixed` headings).
   `release.yml` takes the release body from the `## [X.Y.Z]` section.
2. Doc sync review: read back over the entry and check whether any of it touched a data model class
   (`module/data/actor.mjs`, `module/data/item.mjs`), a document class (`module/documents/actor.mjs`,
   `module/documents/item.mjs`, `module/documents/derived/*.mjs`), or the public `game.sla` API surface. If so,
   confirm [.docs/dev/](dev/) (and [.docs/API.md](API.md) for API changes) already describes it
   — don't assume the PR that made the change updated the docs; check. See
   [.docs/LESSONS_LEARNED.md](LESSONS_LEARNED.md) for what happens when a doc drifts from the code it describes.

Changes to the release branch beyond these edits are not tested by the rc. A fix that must ship goes to `main`
first, then a new candidate; the release PR is then re-prepared from the new `main`. A fix that lands on `main`
whose changelog entry is under `[Unreleased]` after the release PR was prepared needs the entry moved under
`## [X.Y.Z]` by hand, and a new candidate.

### 4. Approve and merge the release PR

When a candidate checks out, get the release PR approved and merge it to `main`. That push triggers
`release.yml`. Its `detect` job only releases when all of these hold, so an ordinary merge never releases:

- the commit came from a pull request whose branch is named `release/*`,
- no GitHub release for the `system.json` version exists yet,
- `CHANGELOG.md` has a `## [X.Y.Z]` section for it.

The workflow then verifies the versions, runs the unit tests, builds and validates the zip, and creates a **draft**
GitHub release for the version and `latest`. It does not create the git tag; publishing the draft does.

### 5. Publish

Review the draft on GitHub and **publish** it. The **Foundry Website Update** workflow
(`foundry_manifest_update.yml`) runs on `release: published` and notifies the Foundry package browser.
`system.json`'s `download` URL does **not** need manual updating. In source it is a placeholder,
`https://github.com/VacantFanatic/sla-foundry/releases/latest/download/sla-industries.zip`, which always resolves to
the newest published zip. The Release and Pre-Release workflows overwrite it with the exact tag's zip at build time,
and `tests/unit/system-manifest.test.mjs` fails if a versioned URL comes back into source. The `version` field is not
a placeholder: it is the last released version, which the release PR bumps and the next-version calculation reads.

### Release checklist

- [ ] Every change for the release is merged to `main`; CI green there
- [ ] At least one rc built from `main` and tested against a real Foundry instance, with nothing merged to `main` since
- [ ] Release PR opened (`release/X.Y.Z`): version bumped in `package.json`, `package-lock.json` and `system.json`
- [ ] `CHANGELOG.md` entry complete under `## [X.Y.Z]`, `[Unreleased]` empty
- [ ] Doc sync review done
- [ ] README version badge shows X.Y.Z
- [ ] Release PR approved and merged
- [ ] Draft release reviewed and published on GitHub

### Recovery

- **The release workflow did not start or failed:** re-run it from the Actions tab (a re-run on the merge commit is
  safe, it updates the same draft), or run **sla-industries Release → Run workflow** with the version.
- **Release by hand:** push the tag (`git tag X.Y.Z && git push origin X.Y.Z`); the workflow still runs for tag
  pushes, with the same checks.

---

## Workflow reference

| Workflow                      | Trigger                                                            | What it does                                                                       |
| ----------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `main.yml`                    | Push to `main`, PRs                                                | Prettier check, unit tests, dist validation, e2e                                   |
| `release-prepare.yml`         | Manual (version input)                                             | Opens `release/X.Y.Z` → `main` with the bump, changelog promotion and README badge |
| `pre-release.yml`             | Manual on `main` (or a release branch), or a `pre-X.Y.Z[-rcN]` tag | Builds zip, creates versioned pre-release, updates `latest-pre`                    |
| `release.yml`                 | Push to `main` (release PR merge), `X.Y.Z` tag, or manual          | Builds zip, creates draft stable release for the version and `latest`              |
| `foundry_manifest_update.yml` | `release: published`                                               | Notifies Foundry package browser                                                   |

## Further reading

- [Pull requests (GitHub Docs)](https://docs.github.com/en/pull-requests): index for everything below
- [Merging a pull request](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/merging-a-pull-request): merge methods
- [Automatically merging a pull request](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/automatically-merging-a-pull-request)
- [Approving a pull request with required reviews](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews)
- [About rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets): the `Main Branch protect` ruleset and its required checks
- [Troubleshooting required status checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)
- [Semantic Versioning](https://semver.org/)

`scripts/resolve-prerelease-tag.mjs` (tag parsing, next rc number, release target) and `scripts/next-prerelease.mjs` (its CLI) serve `pre-release.yml` and are covered by `tests/unit/resolve-prerelease-tag.test.mjs`.
