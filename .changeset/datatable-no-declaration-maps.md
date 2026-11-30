---
'@vt-labs/datatable': patch
---

The package no longer ships `.d.ts.map` files. They pointed at TypeScript sources the package does not include, so go-to-definition on a datatable export opened nothing. It now lands on the `.d.ts` declaration, with its JSDoc, as it already does for `@vt-labs/form` and `@vt-labs/image-editor`.
