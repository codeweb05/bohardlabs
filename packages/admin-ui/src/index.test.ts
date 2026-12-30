/**
 * The entry point is the contract a consumer codes against, so its list is pinned: a rename
 * or an accidentally dropped export fails here instead of in someone else's build. Types are
 * erased at runtime and are covered by `pnpm typecheck` instead.
 */
import {describe, expect, it} from 'vitest';

import * as root from './index.js';

const ROOT_API = ['DEFAULT_TIMELINE_LIST_LABELS', 'StatTile', 'StatTileRow', 'TimelineList'];

describe('public surface', () => {
  it('@vt-labs/admin-ui exports exactly the pinned list', () => {
    expect(Object.keys(root).sort()).toEqual([...ROOT_API].sort());
  });
});
