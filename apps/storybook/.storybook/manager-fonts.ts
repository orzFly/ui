import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// @orz/ui's own faces, as its fonts.css imports them: its own stylesheets by
// path, and the packages it names resolved from it, since the app does not
// depend on them.
const UI = fileURLToPath(new URL("../../../packages/ui/", import.meta.url));
const require = createRequire(join(UI, "package.json"));

const SHEETS = [
  ...readFileSync(join(UI, "fonts.css"), "utf8").matchAll(
    /@import\s+"([^"]+)"/g,
  ),
].map(([, spec]) =>
  spec.startsWith(".") ? join(UI, spec) : require.resolve(spec),
);

/** Where the manager's index.html finds the files, relative to itself. */
export const MANAGER_FONTS_AT = "fonts";

/**
 * The faces' `@font-face` rules for the manager's head, and the directory
 * that serves their files. The manager is not built by Vite, so nothing
 * would bundle `styles.css`'s imports. The URLs are relative so they hold
 * under the docs site's `storybook/` and the `/ui/` base.
 */
export function managerFonts(): { head: string; dir: string } {
  // Only the files the rules name: a fontsource package also ships its other
  // axes and formats, several megabytes the deployed site would carry for
  // nothing.
  const dir = fileURLToPath(
    new URL("../node_modules/.cache/orz-manager-fonts", import.meta.url),
  );
  mkdirSync(dir, { recursive: true });
  const rules = SHEETS.map((css) =>
    readFileSync(css, "utf8").replaceAll(
      /url\("?\.\/([^")]+)"?\)/g,
      (_, path: string) => {
        // fontsource's files sit in files/, which the copy drops, as before;
        // @orz/ui's keep the directory each face's files are in.
        const to = path.replace(/^files\//, "");
        mkdirSync(dirname(join(dir, to)), { recursive: true });
        copyFileSync(join(dirname(css), path), join(dir, to));
        return `url(./${MANAGER_FONTS_AT}/${to})`;
      },
    ),
  );
  return {
    head: `<style>\n${rules.join("\n")}</style>`,
    dir,
  };
}
