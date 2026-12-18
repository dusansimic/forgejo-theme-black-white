# Install Black & White theme {{VERSION}}

This theme supports these Forgejo majors: {{MAJORS}}.

## 1. Copy the CSS files

Copy the three files in `css/` to `$FORGEJO_CUSTOM/public/assets/css/`.

| Install type         | Directory                                    |
| -------------------- | -------------------------------------------- |
| Root container image | `/data/gitea/public/assets/css/`             |
| Rootless image       | `/var/lib/gitea/custom/public/assets/css/`   |
| Binary install       | `custom/public/assets/css/` in the work path |

To find the custom path, open Site Administration, then Configuration.

## 2. Register the themes

Add this to `app.ini`:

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

## 3. Display names (Forgejo 18 and newer only)

Copy `forgejo-18+/options/locale_next/locale_en-US.json` to `$FORGEJO_CUSTOM/options/locale_next/locale_en-US.json`.

**Warning: do not install this file on Forgejo 15 or 17. On these versions, the file replaces all built-in English texts.** There, the theme menu shows `bw-auto`, `bw-light` and `bw-dark`.

## 4. Restart Forgejo

Restart Forgejo. Then hard-reload the browser. After an update of the theme, the browser can keep the old files for up to `STATIC_CACHE_TIME` (default 6 hours).
