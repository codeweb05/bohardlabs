---
'@vt-labs/image-editor': patch
---

The package now ships a `docs/` folder of plain Markdown beside `dist`: `api.md` (every export, its props and their defaults), `recipes.md` (common tasks, from the showcase stories) and `gotchas.md` (peers, SSR, the theme and labels contract). The README points a coding agent at them, and the type declarations now carry `@defaultValue` for each feature, input and output option, and an `@example` on `ImageEditor` and `DEFAULT_IMAGE_EDITOR_LABELS`. No runtime code changed.
