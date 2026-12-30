# lib

Publishable npm packages: Node, NestJS, React, and other JS/TS libraries.

pnpm workspaces + Turborepo + Changesets. Node 20.19+, pnpm 11.

```bash
pnpm install
pnpm storybook   # showcase on http://localhost:6006
pnpm validate    # lint + typecheck + test + build
```

## Packages

| Package                                | What it is                                                                                         | Status                                                      |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `packages/admin-ui`                    | MUI stat tiles that double as filters, and a day-grouped, paged timeline                           | 0.1.0 on npm                                                |
| `packages/datatable`                   | Server-driven React data table (TanStack Table + MUI)                                              | 3.3.0 on npm                                                |
| `packages/form`                        | MUI fields for TanStack Form, with pickers, phone and maps entries                                 | 0.5.0 on npm                                                |
| `packages/image-editor`                | MUI dialog that crops, rotates and adjusts an image into an upload-ready `File`                    | 0.2.1 on npm                                                |
| `packages/nestjs-notification-preview` | A NestJS module that serves a preview and test-send page for an app's email and push notifications | 0.1.1 on npm (renamed from `@vt-labs/notification-preview`) |

Packages are scoped `@vt-labs/*`. See the [roadmap](docs/roadmap.md#1-publishing).

## Showcase

`apps/storybook` aggregates stories from every package. Stories live next to the source
they document, and they double as the test suite: `@storybook/addon-vitest` runs each one
in a real browser, `play` functions are the interaction tests, and an axe violation fails
the run.

## License

[MIT](LICENSE).

## Working here

Read [`CLAUDE.md`](CLAUDE.md). The short version: this is library code, so it runs inside
somebody else's build, under their React, their bundler, their theme, their locale. Nothing
app-specific gets imported; it gets injected.
