# Showcase

A repository with content for theme checks. It has `inline code`, **bold**, _italic_, ~~strike~~ and [links](https://forgejo.org).

## Headings

### Third level

#### Fourth level

##### Fifth level

###### Sixth level

## Table

| Name  | Role     | Status  | Score |
| ----- | -------- | ------- | ----: |
| alice | reviewer | active  |    42 |
| dev   | admin    | active  |   100 |
| bob   | guest    | blocked |     0 |

## Task list

- [x] Write the theme
- [x] Build `dist/`
- [ ] Check contrast
- [ ] Release

## Alerts

> [!NOTE]
> Useful information that users should know.

> [!TIP]
> Helpful advice for doing things better.

> [!IMPORTANT]
> Key information users need to know.

> [!WARNING]
> Urgent info that needs immediate attention.

> [!CAUTION]
> Advises about risks or negative outcomes.

## Quote

> A plain block quote.
>
> > A nested quote.

## Diagram

```mermaid
flowchart LR
    A[Start] --> B{Dark mode?}
    B -->|yes| C[Black]
    B -->|no| D[White]
    C --> E[Done]
    D --> E
```

## Code

```go
package main

import "fmt"

// Greet returns a greeting.
func Greet(name string) string {
	return fmt.Sprintf("Hello, %s! %d", name, 42)
}
```

```ts
interface User {
  id: number;
  name: string;
}

export const greet = (user: User): string => `Hello, ${user.name}!`;
```

```python
def greet(name: str) -> str:
    """Return a greeting."""
    return f"Hello, {name}! {0x2A}"
```

```sh
#!/usr/bin/env bash
set -euo pipefail
for f in *.txt; do echo "$f" | tr a-z A-Z; done
```

```diff
--- a/hello.txt
+++ b/hello.txt
@@ -1,3 +1,3 @@
 unchanged
-removed line
+added line
```

## Other

Footnote reference[^1], an emoji :tada:, and a horizontal rule.

---

[^1]: The footnote text.
