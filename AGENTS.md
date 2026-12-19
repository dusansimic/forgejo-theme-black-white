# AGENTS.md

Instructions for coding agents that work on this repository. `CLAUDE.md` is a symlink to this file. Edit only `AGENTS.md`.

> **Status:** in implementation. The implementation plan is at https://report.d4s4.xyz/p/M4qNTyinOyxh (plan v2, 2026-12-18). Some paths and tasks below do not exist yet. When the real code is different from this file, update this file in the same commit.

## 1. Project

A custom color theme for [Forgejo](https://codeberg.org/forgejo/forgejo).

- **Light mode:** pure white background (`#ffffff`), black text.
- **Dark mode:** pure black background (`#000000`), white text.
- **Neutrals** are true grays (OKLCH chroma 0).
- **Accents** are vibrant colors with fixed meanings (see section 4).
- **Scope:** colors only. Do not change fonts, spacing, layout, icons or templates.

| Item         | Value                                                                         |
| ------------ | ----------------------------------------------------------------------------- |
| Theme ID     | `bw`                                                                          |
| Theme names  | `bw-light`, `bw-dark`, `bw-auto`                                              |
| Display name | "Black & White"                                                               |
| Output files | `dist/theme-bw-light.css`, `dist/theme-bw-dark.css`, `dist/theme-bw-auto.css` |
| License      | BSD-2-Clause                                                                  |

## 2. How Forgejo themes work

There is no official Forgejo documentation for themes. These facts come from the Forgejo source code (checked on v15.0.14, v17.0.4, the `v18.0/forgejo` branch and `main`).

- **Loading:** Forgejo loads `index.css`, then `/assets/css/theme-<name>.css`. Files in `$FORGEJO_CUSTOM/public/assets/css/` are served before the built-in assets (`templates/base/head_style.tmpl`, `modules/public`).
- **File names:** a custom file with a built-in name replaces the built-in file. **Never name a file `theme-forgejo-*` or `theme-gitea-*`.**
- **Registration:** `[ui] THEMES` in `app.ini` **replaces** the default list. A theme that is not in the list cannot be selected. `DEFAULT_THEME` sets the default. Changes to `app.ini` need a restart. Changes to CSS files do not.
- **No metadata header.** Forgejo ignores Gitea's `gitea-theme-meta-info`. The display name comes from the locale key `themes.names.<name>`. If the key does not exist, the raw ID shows.
- **Locale file:** `$FORGEJO_CUSTOM/options/locale_next/locale_en-US.json`.
  - **Forgejo ≥ 18:** Forgejo merges the custom file with the built-in file (`ReadAllLayerFiles`).
  - **Forgejo 15 and 17:** the custom file **replaces** the built-in English file (`ReadFile` returns only the top layer), so all new-style UI strings disappear. **Do not install the locale file on 15 or 17.**
  - Never use the old `options/locale/*.ini` files. They replace the whole built-in file.
- **Auto theme:** plain CSS `@import` with `prefers-color-scheme`. The server does nothing.
- **JavaScript** reads `--is-dark-theme` (CodeMirror, Mermaid, captcha) once per page load. Chart.js reads `--color-text`, `--color-secondary-alpha-60`, `--color-primary-alpha-60`, `--color-green` and `--color-red` with `getComputedStyle` and `tinycolor` (`web_src/js/utils/color.ts`). **These values must be literal hex.** For this reason the build writes hex for all variables, and `color-mix()` or `oklch()` values are not used in variables.
- **Inverted names in dark mode:** in upstream `theme-forgejo-dark.css`, `--color-primary-dark-N` is _lighter_ and `--color-primary-light-N` is _darker_. Use the same direction.
- **Built-in theme files are self-contained.** The Forgejo build inlines their `@import`s (chroma, CodeMirror 5, markup rules). A relative `@import "./theme-forgejo-dark.css"` from the custom directory works.
- **Variables used only in Vue components:** for example, `ActivityHeatmap.vue` uses `--color-primary-light-2/4` and `--color-primary-dark-2/4`, and `ActionJobStep.vue` uses `--color-console-*`. A search of `web_src/css` does not find them.

## 3. Theme architecture

Each mode imports the upstream theme as a base, then overrides **all** color variables:

```css
/* dist/theme-bw-light.css */
@import "./theme-forgejo-light.css";
:root {
  --is-dark-theme: false;
  color-scheme: light; /* all variables, hex */
}

/* dist/theme-bw-dark.css */
@import "./theme-forgejo-dark.css";
:root {
  --is-dark-theme: true;
  color-scheme: dark; /* all variables, hex */
}

/* dist/theme-bw-auto.css: exclusive pattern, light rules cannot leak into dark mode */
@import "./theme-bw-light.css" (prefers-color-scheme: light);
@import "./theme-bw-dark.css" (prefers-color-scheme: dark);
```

Why import upstream: new upstream variables and rules still get a working value, and the chroma, markup and emoji rules come with it.

Rules:

- Every `@import` must come before all other rules. Browsers ignore an `@import` that comes after a rule.
- Use relative import paths only. An absolute `/assets/...` path breaks when `ROOT_URL` has a sub-path or `STATIC_URL_PREFIX` is set.
- Do not load external URLs or fonts.
- Also remap the upstream gray scales (`--zinc-*` in light mode, `--steel-*` in dark mode) to neutral grays. Some upstream rules use these scales directly.
- Use variables first. Add a selector rule in `src/overrides.css` only when a screenshot shows a wrong color that no variable controls. Each rule needs a comment that gives the page and the reason. Do not copy upstream selector rules that already use variables.
- `src/overrides.css` is appended to both modes. Optional `src/overrides-light.css` and `src/overrides-dark.css` are appended after it, only to the matching build. Use them when a rule is right for one mode only (for example, upstream dark fills basic red buttons, upstream light outlines them). A missing file or a file with only comments adds nothing.
- Do not override `.basic` colored buttons and labels in `overrides.css`. Upstream draws them as outlines with colored text. Exclude them with `:not(.basic)`.

## 4. Color system

- **Single source of truth:** `src/palette.ts` (OKLCH). `src/ramps.ts` calculates the derived values, and `src/tokens.ts` maps them to Forgejo variables.
- **Accent lightness:**
  - Light mode: the highest OKLCH lightness that gives at least 4.6:1 contrast on white.
  - Dark mode: L = 0.72 with the maximum chroma in the sRGB gamut.
- **Primary:** electric blue, `#006bfd` (light) and `#6da4ff` (dark). It is one token, so it is easy to change.

Accent meanings:

| Accent             | Meaning                                                       |
| ------------------ | ------------------------------------------------------------- |
| primary (blue)     | links, primary buttons, focus, active tab, selection, heatmap |
| green              | success, open, CI pass, additions                             |
| red                | danger, closed, CI fail, deletions                            |
| violet / purple    | merged, "important" alert                                     |
| yellow / orange    | warning, pending, moved lines                                 |
| cyan / teal        | info, "note" alert                                            |
| pink, olive, brown | label presets                                                 |

Derived values:

| Value             | Rule                                                              |
| ----------------- | ----------------------------------------------------------------- |
| Primary ramp      | OKLCH L in steps of ±0.05; invert the direction in dark mode      |
| Alpha variants    | upstream alpha bytes `19 33 4b 66 80 99 b3 cc e1`                 |
| Badge backgrounds | alpha `22` and `44`                                               |
| Status boxes      | the accent mixed into the page background (10 % light, 18 % dark) |
| Diff rows         | 12 % (light) and 20 % (dark); word highlight 28 % and 40 %        |
| Console           | black background in both modes                                    |

The full rules are in the plan, section 3.

**Contrast:** text pairs need at least 4.5:1. UI borders that are the only cue need at least 3:1. `scripts/check-contrast.ts` enforces this. Do not lower a threshold to make the check pass. Change the color.

## 5. Versioning and Forgejo support

### Tags

- Plain theme semver: `v1.3.0`. **Do not put a Forgejo version in the tag.**
- Do not use `v1.3.0-17.0.4`. In semver, `-` starts a pre-release, so `v1.3.0-17.0.4` sorts before `v1.3.0`.
- Forgejo patch releases do not change theme variables, so the patch number has no use.
- Each release states the Forgejo versions it was tested with, in three places: `CHANGELOG.md`, the header comment in each `dist/` file, and the README compatibility table.

### Semver rules

| Bump  | When                                                                                                                                              |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| MAJOR | A change that breaks an existing install: theme ID or file names, install layout, a required `app.ini` change                                     |
| MINOR | The supported Forgejo set changes (a major is added or removed at EOL), a new variant, a visible design change (for example, a new primary color) |
| PATCH | Contrast fixes, a missed variable, a page-specific override, with no intended design change                                                       |

Removing an EOL Forgejo major is **MINOR**. The README states that support follows the Forgejo lifecycle.

### Supported Forgejo versions

- **Supported:** every Forgejo major where `release ≤ today < eol` in https://codeberg.org/forgejo/docs/raw/branch/next/release-schedule.json. This gives the active LTS versions, the latest stable version, and the previous stable version during its overlap of about 2 weeks.
- **Preview:** the next major after its branch cut and before its release. Test it, but a failure does not block a release.
- `scripts/supported.ts` (task `support:update`) writes `support.json`, with the supported majors and the latest stable patch tag of each.
- `upstream/<tag>/` holds the upstream `theme-forgejo-{light,dark}.css` and `base.css` for each tag in `support.json`. These files are committed and are the reference for the parity check.
- **One `dist/` build for all supported majors.** The token map defines the **union** of the variables of all supported tags. Unused variables do nothing.
- Make per-major builds (`dist/forgejo-<major>/`) **only** if a variable changes its meaning between two supported majors. Then release assets are named `forgejo-theme-bw-vX.Y.Z-forgejo<major>.tar.gz`. The tag format does not change.

Status on 2026-12-18:

- Supported: **15 LTS** (EOL 2027-07-15) and **17** (EOL 2027-01-28).
- Preview: **18**, released 2027-01-14.
- Differences between 15 and 17: 11 variables exist only in 15 (`--color-primary-dark-5..7`, `--color-blue-light`, `--color-blue-dark-1/2`, `--color-violet-light`, `--color-thin-{green,orange,purple,red}`). 6 variables exist only in 17 (`--hue-*`).

### When a new Forgejo major is released (or a major reaches EOL)

1. Run `mise run support:update`.
2. Run `mise run check`. The parity check lists new or removed variables for each tag.
3. Update `src/tokens.ts`. Remove variables that no supported tag uses any more.
4. Run `mise run qa:matrix` and review the screenshots.
5. Release a MINOR version, even if `dist/` did not change. The release notes are the compatibility record.

### Release runbook

1. Run `mise run support:update`, then `mise run qa:matrix`. Every supported major must pass.
2. Run `mise run release -- <major|minor|patch> [--dry-run]`. It needs a clean tree, a `support.json` generated today, and a passing `mise run check`. It does not run `qa:matrix` (step 1). `--dry-run` does everything in a temporary copy and prints the CHANGELOG section, README table, tarball listing and git commands. The real run:
   - bumps the version in `package.json`
   - moves `## [Unreleased]` in `CHANGELOG.md` to the new version and adds a "Tested with Forgejo: …" line
   - rebuilds `dist/`
   - updates the README compatibility table
   - commits `chore(release): vX.Y.Z` and creates the annotated tag `vX.Y.Z`
   - creates `release/forgejo-theme-bw-vX.Y.Z.tar.gz` and `.sha256` (`css/`, locale file in `forgejo-18+/`, `INSTALL.md` from `scripts/templates/INSTALL.md`, `LICENSE`; deterministic `tar` + `gzip -n`; `release/` is gitignored)
3. **Do not push, publish a release or delete tags without approval from Dušan.**
4. After approval, push the branch and the tag: `git push origin <branch> vX.Y.Z`. The workflow `.github/workflows/release.yml` runs on the tag. It checks that the tag matches `package.json`, runs `mise run check` and `mise run test`, builds the tarball with `mise run release:pack`, and creates the GitHub release with the tarball, the `.sha256` file and the CHANGELOG section (`mise run release:notes`) as notes. A tag with `-` in it gives a pre-release.
5. **CI creates the GitHub release from the pushed tag. Never create it by hand, unless CI fails.** The tarball is the same on every machine, because the file dates are the committer date of the commit. To compare, run `mise run release:pack` on the tagged commit and check the `.sha256` file.

## 6. Tooling

All tools come from **mise**. Node packages come from **pnpm**. Do not install anything globally.

- Node 26 LTS, pnpm 12, TypeScript (Node runs `.ts` files directly with type stripping; `tsc` only checks types).
- `culori` for color calculations; Prettier; Stylelint (`stylelint-config-standard`); Playwright.
- The per-worktree values (ports, container names) are in `mise.local.toml`, which is gitignored and written by `mise run dev:init`.

Planned mise tasks:

| Task                      | Purpose                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `fmt` / `lint`            | Prettier, Stylelint, `tsc --noEmit`                                                                                  |
| `build`                   | write `dist/*.css` from `src/` (must be deterministic)                                                               |
| `swatches`                | write `screenshots/swatches.html`: color chips of all tokens, light and dark                                         |
| `check`                   | lint + parity + contrast + "`dist/` is up to date"                                                                   |
| `support:update`          | refresh `support.json` and `upstream/`                                                                               |
| `test`                    | unit tests (`node --test`)                                                                                           |
| `dev:init [--force]`      | choose 4+ free ports from 3000 and a container prefix; write `mise.local.toml` (kept unless `--force`)               |
| `dev:up [major]`          | start a Forgejo container (default: newest supported major); wait for `/api/healthz`                                 |
| `dev:down [major\|all]`   | remove the container(s); `.dev/<major>` data stays (default: all)                                                    |
| `dev:logs [major]`        | follow the container log                                                                                             |
| `dev:reset [major\|all]`  | remove container(s) and `.dev/<major>` (default: all)                                                                |
| `dev:seed [major]`        | test data through the API (idempotent), files from `dev/seed/`                                                       |
| `dev [major]`             | `build`, `dev:up`, then `mise watch dev:rebuild` (rebuilds `dist/` when `src/**` changes)                            |
| `check:contrast`          | contrast table for light and dark mode; exit 1 on a failure                                                          |
| `qa [major]`              | `check`, `build`, then screenshots against one instance (starts and seeds it)                                        |
| `qa:shots [major]`        | screenshots only (no `check`)                                                                                        |
| `qa:matrix`               | every supported major, then preview majors, one after another. A preview failure prints WARN only                    |
| `release -- <bump>`       | see the release runbook (`scripts/release.ts`, helpers and tests in `scripts/lib/release*.ts`)                       |
| `release:pack`            | write `release/forgejo-theme-bw-vX.Y.Z.tar.gz` and `.sha256` from the current tree (file date = HEAD committer date) |
| `release:notes [version]` | print the CHANGELOG section of a version, without the heading; fails if it is missing                                |

QA details:

- `scripts/check-contrast.ts` has a pair table in code. It resolves `var()` references, composites alpha colors over the page and prints a table. Text pairs need 4.5:1, UI pairs 3:1. A pair with a documented reason can be `exempt` (the decorative `--color-secondary` border is only printed). Do not lower a threshold. Change the color.
- `scripts/qa.sh` starts and seeds an instance, then runs Playwright with `FORGEJO_URL` and `FORGEJO_MAJOR`. Playwright uses one worker, because the theme is a per-user server setting.
- If the instance does not start (no image, image check failed, not healthy) or the seed fails, `qa.sh` stops for that major and prints the reason. It does not run Playwright. `qa`, `qa:shots` and a supported major in `qa:matrix` then exit with a non-zero code. A preview major in `qa:matrix` prints WARN only.
- `playwright.config.ts`, `tests/env.ts` (URL, themes), `tests/global-setup.ts` (login, saved in `screenshots/.auth/`), `tests/global-teardown.ts` (puts the dev user back on `bw-auto`), `tests/screens.spec.ts` (the page list). Output: `screenshots/forgejo-<major>/<theme>/<page>.png`, with themes `bw-light`, `bw-dark`, `bw-auto-light`, `bw-auto-dark`. Tests fail only on an HTTP error or a missing element. A person reviews the images.
- Fomantic hardcodes white text on colored buttons and labels. `src/overrides.css` sets `--color-primary-contrast` on filled (not basic) ones instead (black in dark mode). `src/overrides-dark.css` does the same for basic red buttons, which upstream dark fills.

CI:

- `.github/workflows/ci.yml` runs on pull requests to `main` and on pushes to `main`. It runs `mise run check` and `mise run test`.
- It does not run Playwright, podman or the tasks `qa`, `qa:shots` and `qa:matrix`. They need local Forgejo containers. Run `qa:matrix` on your machine.
- The setup steps are copied from `release.yml`: checkout, mise-action (with its cache) and `pnpm install --frozen-lockfile`. When you change them in one file, change them in the other.

Dev container details:

- Scripts: `scripts/dev-init.sh`, `scripts/dev.sh` (up, down, logs, reset), `scripts/dev-seed.sh`, shared helpers in `scripts/dev-lib.sh`. Seed files are in `dev/seed/` (tracked). Needs `jq`, `curl`, `ss` and `skopeo`.
- `dev:init` writes `FORGEJO_PORT_BASE` and `FORGEJO_INSTANCE` (`forgejo-bw-<first 8 hex of sha1 of the worktree path>`) to `mise.local.toml`.
- Entry `n` of `support.json` (`supported`, then `preview`, in order) uses port `FORGEJO_PORT_BASE + n`, container `${FORGEJO_INSTANCE}-<major>` and data dir `.dev/<major>`. The URL is `http://127.0.0.1:<port>`. Ports bind to `127.0.0.1` only.
- `CONTAINER_CLI` is `podman` by default (`docker` also works).
- Image: `codeberg.org/forgejo/forgejo:<major>-rootless`. A preview major with no image there uses `codeberg.org/forgejo-experimental/forgejo:<major>-rootless`. The check is in `scripts/dev-lib.sh`:
  - An image that is already in local storage (`$CONTAINER_CLI image inspect`) is used without a registry check.
  - Else `skopeo inspect` checks the registry (timeout `DEV_SKOPEO_TIMEOUT`, default `30s`). "Manifest unknown" (skopeo exit code 2) means that the image does not exist.
  - Other errors (network, 5xx, timeout) are tried again after each delay in `DEV_SKOPEO_DELAYS` (default `2 5` seconds, so 3 tries).
  - If no image exists, `dev:up` prints "No image for Forgejo <major>", skips it and exits with 2. If the check still fails after all tries, it prints the skopeo error, skips it and exits with 3.
- Mounts: `.dev/<major>` at `/var/lib/gitea` (data, `custom/conf/app.ini` with the generated secrets, token file `.dev/<major>/token`), `dist/` read-only at `/var/lib/gitea/custom/public/assets/css`, and `locale_next/` read-only at `/var/lib/gitea/custom/options/locale_next`, **only for major ≥ 18**. The rootless image has `GITEA_CUSTOM=/var/lib/gitea/custom` and `GITEA_APP_INI=/var/lib/gitea/custom/conf/app.ini`.
- Podman: `--userns=keep-id:uid=1000,gid=1000` (the image user `git` is uid 1000), and mounts use `:z` (shared SELinux label, so several containers can mount `dist/`; `:Z` would break the second container). The script creates the mount point directories on the host first. Without that, they belong to a sub-uid and the container cannot write to `custom/`. `dev:reset` uses `podman unshare rm -rf`.
- Environment: `FORGEJO__security__INSTALL_LOCK=true`, `FORGEJO__database__DB_TYPE=sqlite3`, `FORGEJO__server__ROOT_URL=http://127.0.0.1:<port>/`, `FORGEJO__server__STATIC_CACHE_TIME=1s`, `FORGEJO__ui__DEFAULT_THEME=bw-auto`, `FORGEJO__ui__THEMES=bw-auto,bw-light,bw-dark,forgejo-auto,forgejo-light,forgejo-dark`, `FORGEJO__service__DISABLE_REGISTRATION=true`, `FORGEJO__repository__ENABLE_PUSH_CREATE_USER=true`, SSH disabled.
- Seed data: users `dev` (admin) and `alice`, both with password `dev-password-123`; org `acme`; repo `dev/showcase` (README with alerts, mermaid and code; `src/`, `scripts/`; `ansi.sh-session`, because Forgejo's console renderer only handles `.sh-session` files); labels in every accent color and scoped labels; milestone, 3 issues, an open PR with a review comment, a merged PR, release `v0.1.0`, a wiki page, star and watch from alice.
- The container paths for users of the root image are `/data/gitea/...`. Those of the rootless image are `/var/lib/gitea/custom/...`.

## 7. Repository layout (planned)

```
mise.toml  package.json  pnpm-lock.yaml  tsconfig.json
src/        palette.ts ramps.ts tokens.ts chroma.ts (+ chroma.test.ts) overrides.css overrides-light.css overrides-dark.css (the last two are optional) parity-allowlist.ts
scripts/    build.ts swatches.ts supported.ts upstream-sync.ts check-parity.ts check-contrast.ts release.ts pack.ts release-notes.ts dev-init.sh dev.sh dev-lib.sh dev-seed.sh
            lib/ (css-vars.ts, support.ts, release.ts, pack.ts)  fixtures/ (release-schedule.json for tests)
.github/workflows/      ci.yml (runs `mise run check` and `mise run test` on pull requests to main and pushes to main)
                        release.yml (publishes the GitHub release when a tag vX.Y.Z is pushed)
dev/seed/               seed files for dev:seed
support.json            generated, committed
upstream/<tag>/         upstream reference CSS, committed
dist/                   generated, committed (never edit by hand)
locale_next/            display names (Forgejo ≥ 18 only)
docs/screenshots/       README preview images (top 1280x900 of the forgejo-17 QA screenshots)
release/                release tarballs (generated, gitignored)
scripts/templates/      INSTALL.md template for the tarball
tests/                  Playwright screenshot specs
AGENTS.md  CLAUDE.md -> AGENTS.md  README.md  CHANGELOG.md  LICENSE
```

## 8. Rules for agents

- Never edit `dist/` by hand. Change `src/` and run `mise run build`.
- Run `mise run check` before each commit. It must pass. CI runs it too.
- Commit messages: Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, …). Do not add a "Co-authored-by" or "authored by" footer.
- Add user-visible changes to `## [Unreleased]` in `CHANGELOG.md`.
- Do not push, tag or publish without approval from Dušan.
- Write documentation in simple, clear English (ASD-STE100 style). This rule does not apply to UI text.
- If you are not sure about a design decision (a color, the scope, the support policy), ask. Do not guess.
- Keep this file correct. When a task name, path or convention changes, update `AGENTS.md` in the same commit.
