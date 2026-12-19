<img src="assets/icon.svg" width="64" height="64" alt="">

# Black & White theme for Forgejo

A color theme for [Forgejo](https://forgejo.org). The light variant has a pure white page and black text. The dark variant has a pure black page and white text. All grays are true grays. Accent colors have fixed meanings.

|                              Light                               |                              Dark                              |
| :--------------------------------------------------------------: | :------------------------------------------------------------: |
| ![Repository page, light](docs/screenshots/repo-home-light.png)  | ![Repository page, dark](docs/screenshots/repo-home-dark.png)  |
| ![Pull request diff, light](docs/screenshots/pr-files-light.png) | ![Pull request diff, dark](docs/screenshots/pr-files-dark.png) |

## Features

- Three themes: `bw-light`, `bw-dark` and `bw-auto` (follows the system setting).
- Colors only. Fonts, spacing, layout and icons stay the same.
- Electric blue primary color. Green, red, violet, yellow, orange and teal show status, labels and diffs.
- Checked contrast: text has at least 4.5:1, and form field borders have at least 3:1.
- Syntax highlighting colors made from the same palette.
- One build works on all supported Forgejo majors.

## Compatibility

<!-- compat:start -->

| Theme version | Forgejo majors |
| ------------- | -------------- |
| 1.0.0         | 15 (LTS), 17   |

<!-- compat:end -->

### Support policy

- The theme follows the Forgejo lifecycle. It supports each Forgejo major that is not end of life (EOL). The dates are in the [Forgejo release schedule](https://codeberg.org/forgejo/docs/raw/branch/next/release-schedule.json).
- When a Forgejo major reaches EOL, the theme drops it. This is a MINOR release.
- The next Forgejo major is tested before it is released. A problem with it does not block a release.

### Versioning

The tag is the theme version only, for example `v1.3.0`. It has no Forgejo version.

| Bump  | When                                                                                         |
| ----- | -------------------------------------------------------------------------------------------- |
| MAJOR | A change that breaks an existing install: theme ID, file names, install layout, `app.ini`    |
| MINOR | The supported Forgejo set changes, a new variant, or a visible design change (a new primary) |
| PATCH | Contrast fixes, a missed variable, a page-specific override, no intended design change       |

## Installation

Each release has a tarball with the CSS files, the locale file and these notes (`INSTALL.md`).

### 1. Copy the CSS files

Copy `theme-bw-light.css`, `theme-bw-dark.css` and `theme-bw-auto.css` from `dist/` to `$FORGEJO_CUSTOM/public/assets/css/`.

| Install type         | Directory                                    |
| -------------------- | -------------------------------------------- |
| Root container image | `/data/gitea/public/assets/css/`             |
| Rootless image       | `/var/lib/gitea/custom/public/assets/css/`   |
| Binary install       | `custom/public/assets/css/` in the work path |

To find the custom path of your installation, open Site Administration, then Configuration. You can also set the path with the `FORGEJO_CUSTOM` environment variable or the `--custom-path` option.

Create the directory if it does not exist. Do not rename the files. Never use a name that starts with `theme-forgejo-` or `theme-gitea-`.

### 2. Register the themes

Forgejo shows only the themes in the `THEMES` list. Add the full list, with the built-in themes, to `app.ini`:

```ini
[ui]
THEMES = bw-auto,bw-light,bw-dark,forgejo-auto,forgejo-light,forgejo-dark
DEFAULT_THEME = bw-auto
```

In a container, you can use environment variables instead:

```
FORGEJO__ui__THEMES=bw-auto,bw-light,bw-dark,forgejo-auto,forgejo-light,forgejo-dark
FORGEJO__ui__DEFAULT_THEME=bw-auto
```

### 3. Display names (Forgejo 18 and newer only)

Copy `locale_next/locale_en-US.json` to `$FORGEJO_CUSTOM/options/locale_next/locale_en-US.json`.

**Warning: do not install this file on Forgejo 15 or 17. On these versions, the file replaces all built-in English texts, and most of the interface loses its text.** On 15 and 17, the theme menu shows `bw-auto`, `bw-light` and `bw-dark`. In the release tarball, the file is in `forgejo-18+/`.

### 4. Restart and reload

Restart Forgejo. A change in `app.ini` needs a restart.

After you update the theme, hard-reload the browser. The browser keeps the imported CSS files for up to `STATIC_CACHE_TIME` (default 6 hours).

Each user can select the theme in Settings, then Appearance. `bw-auto` reads the system setting when the page loads. Code editors and Mermaid diagrams read the mode only at page load.

## Development

Prerequisites: [mise](https://mise.jdx.dev), and podman or docker.

```sh
mise install && pnpm install   # tools and packages
mise run dev:init              # choose ports for this worktree
mise run dev                   # build, start Forgejo, rebuild on changes
mise run qa:matrix             # screenshots on every supported major
```

- **Change the primary color:** edit `PRIMARY` in `src/palette.ts`. Run `mise run build`, then `mise run check`.
- **Update for a new Forgejo major:** run `mise run support:update`, then `mise run check`. Fix the tokens in `src/tokens.ts`. Run `mise run qa:matrix`. Release a MINOR version.
- **Release:** run `mise run release -- minor`. Add `--dry-run` to see the result first. The script does not push. After approval, push the branch and the tag. The GitHub Actions workflow then publishes the release with the tarball and a checksum.

CI runs `mise run check` and `mise run test` on each pull request.

See [AGENTS.md](AGENTS.md) for all details.

## License

The theme is under the [BSD 2-Clause license](LICENSE). The files in `upstream/` are references from Forgejo and are under GPL-3.0-or-later.
