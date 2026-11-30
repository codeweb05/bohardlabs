---
'@vt-labs/form': patch
---

The package now ships a `docs/` folder next to `dist/`: `api.md` lists every export of the root, `/pickers`, `/phone` and `/maps` entries with its props and defaults, `recipes.md` has task-shaped examples, and `gotchas.md` covers peers, SSR, translation and the usual mistakes. The README points to it in a new "For coding agents" section. Prop doc comments now carry `@defaultValue` where the component sets one, so your editor shows the default on hover. No runtime change.
