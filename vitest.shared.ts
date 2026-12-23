/**
 * What the `test` of every package's `vitest.config.ts` starts from. A package's own config is
 * all `pnpm --filter <pkg> test` reads, and the root's hands nothing down to its projects, so
 * each spreads this itself; `packages/ui/test/test-timeout.test.ts` fails on one that does not.
 */
export const testDefaults = {
  // Vitest's own five seconds failed tests that take one or two, whenever other work held the
  // machine's cores.
  testTimeout: 20_000,
};
