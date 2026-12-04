# SLA Industries: Developer Guide

Architecture, data models, public API, migrations and contributor patterns, split by area. Open
only the file matching your change; `grep -n '^#' .docs/dev/*.md` lists every section.

| File                                             | Covers                                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| [architecture.md](dev/architecture.md)           | Project structure and tech stack                                                      |
| [data-models.md](dev/data-models.md)             | Actor/item data models, Active Effects stats, derived data, migrations                |
| [api-hooks.md](dev/api-hooks.md)                 | `game.sla` API summary, hotbar macros, hooks used                                     |
| [rolls-combat.md](dev/rolls-combat.md)           | Roll system, combat flow (attack→damage→wounds), ammo, shields, armor PV, powersuits  |
| [character-systems.md](dev/character-systems.md) | Encumbrance, XP and advancement                                                       |
| [sheets-ui.md](dev/sheets-ui.md)                 | Token ruler colors, template rules, item sheet themes, colours, labels, movement lock |
| [testing-build.md](dev/testing-build.md)         | Running unit/e2e tests, SCSS compilation, GitHub release                              |
| [recipes.md](dev/recipes.md)                     | Common-task recipes and coding conventions                                            |

Full `game.sla` reference: [API.md](API.md). Past footguns: [LESSONS_LEARNED.md](LESSONS_LEARNED.md).
