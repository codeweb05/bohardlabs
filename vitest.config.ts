import {fileURLToPath} from 'node:url';

import {storybookTest} from '@storybook/addon-vitest/vitest-plugin';
import {playwright} from '@vitest/browser-playwright';
import {defineConfig} from 'vitest/config';

// Resolved against this file rather than the cwd: the Storybook panel starts its runner
// from `apps/storybook`, and a relative path would resolve twice into
// `apps/storybook/apps/storybook/.storybook`.
const storybookConfigDir = fileURLToPath(new URL('./apps/storybook/.storybook', import.meta.url));
const storybookRoot = fileURLToPath(new URL('./apps/storybook', import.meta.url));
const datatableRoot = fileURLToPath(new URL('./packages/datatable', import.meta.url));

// This config exists at the root rather than in `apps/storybook` for one reason: coverage.
//
// Vitest scopes coverage collection to the project root, and neither the v8 nor the
// istanbul provider reports a file that sits outside it. With the story run rooted at
// `apps/storybook`, the only source file in scope was `.storybook/preview.tsx`, so the
// Storybook test panel reported coverage of its own config and nothing about the library.
// Rooting the run here puts `packages/*/src` in scope and merges the story run with each
// package's unit run into one number.
//
// `@storybook/addon-vitest` finds this file the same way: it walks up from the Storybook
// config dir looking for a vitest config that mentions `storybookTest`, and uses that
// directory as the root. That search only ever goes up, which is why the storybook project
// is declared inline here instead of being pointed at a config inside the app.
export default defineConfig({
  test: {
    projects: [
      // Each package brings its own test config (jsdom, setup files, pool sizing).
      'packages/*',
      {
        // The datatable's server-render tests, in a real node environment with no `window`.
        // They are a project of their own, left out of `pnpm test:cov`, because Vite loads
        // modules for a node test through its SSR transform, and v8 cannot merge those
        // statement maps with the web transform's: the shared components lose statements
        // they did run. Everything they execute is covered by the jsdom tests anyway.
        root: datatableRoot,
        test: {
          name: '@vt-labs/datatable:ssr',
          environment: 'node',
          include: ['src/**/*.ssr.test.tsx'],
          // Its own group, since its worker count differs from the jsdom project's.
          sequence: {groupOrder: 2},
        },
      },
      {
        // The plugin resolves the story globs from `main.ts` against this root, so it has
        // to be the app rather than the repo root or nothing matches.
        root: storybookRoot,
        plugins: [storybookTest({configDir: storybookConfigDir})],
        // Vite discovering a new dependency mid-run reloads the page under the test, which
        // Vitest reports as a lost suite rather than as what it is. These are imported from
        // the preview config, which the scanner does not crawl, so they are named here. The
        // arrow icons are the row detail panel's; a cold cache found them mid-run.
        optimizeDeps: {
          include: [
            'storybook/viewport',
            '@mui/icons-material/KeyboardArrowDown',
            '@mui/icons-material/KeyboardArrowUp',
          ],
        },
        test: {
          // Overridden to `storybook:<configDir>` when the Storybook panel runs this; the
          // name here is what a CLI run and `--project` filtering see.
          name: 'storybook',
          // The package project pins `maxWorkers` to half the cores for its jsdom forks.
          // Vitest refuses to run projects with different worker counts in one group, and
          // a separate group is what we want anyway: one Chromium competing with 26 jsdom
          // forks is how the story timeouts start.
          sequence: {groupOrder: 1},
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{browser: 'chromium'}],
          },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      // The published sources, and only those. Anything outside a package's `src` is
      // tooling rather than something a consumer runs.
      //
      // Twice, because Vitest matches a file inside the root only by its root-relative path,
      // and a file outside it only by its absolute path. A full run needs the relative glob.
      // A run filtered to one project (`--project storybook`, which is exactly what the
      // Storybook test panel does) needs the absolute one: the provider then replaces the
      // config root with the roots of the surviving projects, so the scope collapses to
      // `apps/storybook`, and every package file the stories covered sits outside it.
      // `allowExternal` keeps those files from being dropped outright. A run filtered to one
      // package (`--project @vt-labs/form`) has that package as its root, so its own files
      // show up as `src/...` and need the third glob. The floors below still run there and
      // fail, since they hold only for the full run; read such a run for its rows.
      include: [
        'packages/*/src/**/*.{ts,tsx}',
        'src/**/*.{ts,tsx}',
        fileURLToPath(new URL('./packages/*/src/**/*.{ts,tsx}', import.meta.url)),
      ],
      allowExternal: true,
      exclude: [
        // The test suite is not its own subject.
        '**/test/**',
        '**/*.stories.tsx',
        '**/stories/**',
        // Barrels and type-only modules re-export and declare; they run no logic, so
        // counting them only moves the denominator.
        '**/index.ts',
        '**/packages/form/src/pickers.ts',
        '**/packages/form/src/phone.ts',
        '**/packages/form/src/maps.ts',
        '**/server.ts',
        '**/types.ts',
        // Compile-time assertions that `tsc` checks and nothing ever executes.
        '**/*.typetest.ts',
      ],
      // Per package, so a new package starts with a floor of its own instead of being
      // averaged into the others.
      // Relative, unlike `include`: Vitest matches threshold globs against root-relative
      // paths, and an absolute key never applies.
      // Every floor holds for the merged run (`pnpm test:cov`) and only for it: the canvas,
      // cropper and pixel paths of image-editor, and a good part of the other two, run only
      // in the stories, so a unit-only run lands under it.
      // At 100 a line that cannot run is marked where it sits, with a `v8 ignore` comment
      // that says why, instead of being absorbed by a lower number.
      thresholds: {
        'packages/datatable/src/**': {lines: 100, functions: 100, branches: 100, statements: 100},
        'packages/image-editor/src/**': {lines: 100, functions: 100, branches: 100, statements: 100},
        'packages/form/src/**': {lines: 100, functions: 100, branches: 100, statements: 100},
        'packages/admin-ui/src/**': {lines: 100, functions: 100, branches: 100, statements: 100},
        // nestjs-notification-preview starts below 100: its page's branches (clipboard, theme and
        // send failure paths) are not all reached yet. Raise it to 100, with reasoned
        // `v8 ignore` comments, as those tests land.
        'packages/nestjs-notification-preview/src/**': {lines: 90, functions: 85, branches: 80, statements: 90},
      },
    },
  },
});
