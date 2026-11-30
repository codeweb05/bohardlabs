---
'@vt-labs/nestjs-notification-preview': patch
---

The avatar in the email preview now shows the whole first character of `appName` when that character is an emoji built from several code points (a flag, or a person at a laptop) or a letter followed by a combining accent. Before, it showed only the first code point, which could be half an emoji or the bare letter without its accent.
