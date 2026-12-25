import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { build, resolveConfig } from "vite";
import { afterAll, describe, expect, it } from "vitest";
import { optimizedTailwind } from "../../../scripts/optimized-tailwind.ts";

// lightningcss, in Tailwind's plugin and again in Vite's own minifier, loses a rule in about one
// process in a hundred for each spot written as the ones here (packages/ui/scripts/optimize-css.ts).
// 600 of them in a sheet, each with hashes of its own, lose about four in whichever step merges them.
const SPOTS = 600;
const STATES = ["open", "on", "held"];

/** The six rules of each spot, all of them about `.<name><i>`. */
const spots = (name: string) =>
  Array.from({ length: SPOTS }, (_, i) => {
    const rules = STATES.flatMap((state) => [
      `&[data-${state}="${name}${i}"] { top: 1px }`,
      `&[data-${state}="${name}${i}"] { left: 2px }`,
    ]);
    // With the hover ahead of them, as a look has it, Tailwind hands them on as they are written;
    // without, it merges them itself.
    const hover = "@media (hover: hover) { &:hover { top: 0 } }";
    return `.${name}${i} { color: red; ${hover} ${rules.join(" ")} }`;
  }).join("\n");

/** How many of the spots under `name` lack a declaration of one of their states. */
function lost(css: string, name: string): number {
  const found = new Set<string>();
  for (const [, selectors = "", body = ""] of css.matchAll(
    /([^{}]+)\{([^{}]*)\}/g,
  ))
    for (const [, i, state] of selectors.matchAll(
      new RegExp(`\\.${name}(\\d+)\\[data-(\\w+)=`, "g"),
    ))
      for (const [property] of body.matchAll(/\b(?:top|left)(?=:)/g))
        found.add(`${i} ${state} ${property}`);
  return Array.from({ length: SPOTS }, (_, i) => i).filter((i) =>
    STATES.some(
      (state) =>
        !found.has(`${i} ${state} top`) || !found.has(`${i} ${state} left`),
    ),
  ).length;
}

describe("optimizedTailwind", () => {
  // Inside the app, so the sheets' `tailwindcss` resolves from its node_modules.
  const dir = join(
    import.meta.dirname,
    `../node_modules/.cache/optimized-tailwind-test-${process.pid}`,
  );
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("keeps every rule of a build, whichever way a stylesheet comes into it", async () => {
    mkdirSync(dir, { recursive: true });
    const files = {
      "tailwind.css": `@import "tailwindcss/theme.css" theme(reference);\n.probe { @apply flex }\n${spots("tailwind")}`,
      "plain.css": `@import "./imported.css";\n${spots("plain")}`,
      "imported.css": spots("imported"),
      "alone.css": spots("alone"),
      "main.js":
        'import "./tailwind.css";\nimport "./plain.css";\nimport href from "./alone.css?url";\nconsole.log(href);\n',
    };
    for (const [file, text] of Object.entries(files))
      writeFileSync(join(dir, file), text);
    await build({
      configFile: false,
      root: dir,
      logLevel: "error",
      plugins: [optimizedTailwind(tailwindcss)],
      build: { rolldownOptions: { input: join(dir, "main.js") } },
    });
    const assets = join(dir, "dist/assets");
    const css = readdirSync(assets)
      .filter((file) => file.endsWith(".css"))
      .map((file) => readFileSync(join(assets, file), "utf8"))
      .join("\n");
    expect(css).toContain("display:flex");
    expect(css).not.toContain("--orz-apart");
    for (const name of ["tailwind", "plain", "imported", "alone"])
      expect(lost(css, name), name).toBe(0);
  });

  it("leaves the dev server as Tailwind's plugin has it", async () => {
    const names = async (plugins: ReturnType<typeof tailwindcss>) =>
      (
        await resolveConfig(
          { configFile: false, logLevel: "error", plugins },
          "serve",
        )
      ).plugins.map((plugin) => plugin.name);
    expect(await names(optimizedTailwind(tailwindcss))).toEqual(
      await names(tailwindcss()),
    );
  });
});
