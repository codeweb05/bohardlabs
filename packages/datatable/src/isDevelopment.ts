// Declared here rather than pulling in `@types/node`: this is browser code, and the only use
// is the `NODE_ENV` read below.
declare const process: {readonly env: {readonly NODE_ENV?: string}};

/**
 * Bundlers replace `process.env.NODE_ENV` textually at build time, and `process` itself is
 * `undefined` in a browser bundle whose bundler did not, so the read sits in a `try`.
 */
export function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}
