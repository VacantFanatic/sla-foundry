# Lessons learned

Non-obvious lessons discovered during past sessions — bug classes, testing pitfalls, footguns in
this codebase or in Foundry's API. Read this before making non-trivial changes (see
[CLAUDE.md](../CLAUDE.md) → "Before starting work").

When you discover a new one, add it to the matching area file before ending your turn, in the same style as the
entries in the area files: concrete, evidenced by a specific file/commit, and generalized into an actionable
rule for next time. Do this even if the session's main task was something else — this file is
only useful if it stays current.

## Where to look

Read only the area file matching your change, or `grep -n '^- \*\*' .docs/lessons/*.md` to list every
lesson title. Add new lessons to the matching file.

| File                                           | Covers                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [sheets-ui.md](lessons/sheets-ui.md)           | Sheet/dialog templates, ApplicationV2 parts, accessibility, partials, ids, listeners             |
| [testing.md](lessons/testing.md)               | Test design pitfalls: unit vs e2e, locators, mutation checks, mocks, Playwright behavior         |
| [effects.md](lessons/effects.md)               | Active Effects: copy-to-actor, durations, world time, suppression, cleanup paths                 |
| [styling.md](lessons/styling.md)               | CSS/SCSS: specificity, tokens, themes, contrast, dead-rule cleanup                               |
| [ci-cloud.md](lessons/ci-cloud.md)             | CI, cloud Foundry/build/install, releases, process and tooling workarounds                       |
| [data-and-rules.md](lessons/data-and-rules.md) | Data model/schema, documents and hooks, derived data, chat, settings, i18n, rules implementation |
