# 0013. The notification preview package is removed

**Status:** decided, 2026-11-30. Supersedes [0011](0011-nestjs-notification-preview-name-and-bundled-react.md).

## Decision

`packages/nestjs-notification-preview` is deleted from the repo, and both npm names it shipped under,
`@vt-labs/nestjs-notification-preview` and the earlier `@vt-labs/notification-preview`, come off the registry.
The repo no longer maintains a notification preview.

## Consequences

The code stays reachable in git history, at `f039cff` and before. Bringing it back means restoring the package
directory and publishing under a fresh version, since npm never reuses an unpublished version number.
