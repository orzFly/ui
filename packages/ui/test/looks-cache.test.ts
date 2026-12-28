// @vitest-environment node
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOOK_FILES, ROOT } from "./compile-looks.ts";
import { keptLooks, LooksCache, lookInputs, looksKey } from "./looks-cache.ts";

const inputs = lookInputs(ROOT);
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "orz-looks-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true });
});

describe("what a compiled look is filed under", () => {
  /** Every file of the workspace that `from` leads to, by the imports, stylesheets and paths each names. */
  function reached(from: readonly string[]): Set<string> {
    const seen = new Set<string>();
    const visit = (path: string) => {
      if (seen.has(path)) return;
      seen.add(path);
      const text = readFileSync(join(ROOT, path), "utf8");
      const named = path.endsWith(".css")
        ? [
            ...text.matchAll(
              /@(?:import|reference|plugin|config)\s+["']([^"']+)/g,
            ),
          ]
        : [
            ...text.matchAll(/^(?:import|export)\b[^;]*?["']([^"']+)["'];/gm),
            ...text.matchAll(/\b(?:import|URL)\(\s*["']([^"']+)["']/g),
          ];
      for (const [, name = ""] of named) {
        const file = name.startsWith(".")
          ? join(dirname(path), name)
          : name.startsWith("@orz/ui/")
            ? name.replace("@orz/ui", "packages/ui")
            : null;
        // What a comment or a message names is no file, and a directory is read by its files' names.
        if (
          file !== null &&
          /\.\w+$/.test(file) &&
          existsSync(join(ROOT, file))
        )
          visit(file);
      }
    };
    for (const path of from) visit(path);
    return seen;
  }

  it("covers every file a compile reads", () => {
    const dirs = new Map(
      inputs
        .filter((path) => path.includes("/src/css/"))
        .map((path) => [path.split("/").at(-1), path]),
    );
    const looks = LOOK_FILES.map(({ file }) => dirs.get(file) ?? file);
    const read = reached(["packages/ui/scripts/build-css.ts", ...looks]);
    for (const known of [
      "packages/ui/theme.css",
      "packages/ui/scripts/optimize-css.ts",
      "packages/ui/src/css/shared/frame.css",
      "packages/ui-hex/src/contract.ts",
      "scripts/contracts.ts",
    ])
      expect(read).toContain(known);
    // The built stylesheets are what a compile writes; styles.css imports them for an app.
    expect([...read].filter((path) => !inputs.includes(path))).toEqual([]);
  });

  it("is another for one character more in any of them, and for a file more or less", () => {
    for (const path of inputs)
      cpSync(join(ROOT, path), join(dir, path), { recursive: true });
    const key = looksKey(dir);
    expect(key).toBe(looksKey(ROOT));
    // One of each kind; all of them would hash the whole 370 times over.
    for (const path of [
      "node_modules/.pnpm/lock.yaml",
      "packages/ui/theme.css",
      "packages/ui/package.json",
      "packages/ui/src/contract.ts",
      "packages/ui/src/css/button.css",
      "packages/ui/src/css/shared/frame.css",
      "packages/ui/src/vite/selectors.ts",
      "packages/ui/scripts/build-css.ts",
      "packages/ui/scripts/optimize-css.ts",
      "packages/ui/test/compile-looks.ts",
      "packages/ui-hex/src/css/hex.css",
      "scripts/contracts.ts",
    ]) {
      expect(inputs, path).toContain(path);
      const was = readFileSync(join(dir, path));
      appendFileSync(join(dir, path), " ");
      expect(looksKey(dir), path).not.toBe(key);
      writeFileSync(join(dir, path), was);
    }
    expect(looksKey(dir)).toBe(key);
    const added = join(dir, "packages/ui-hex/src/css/new.css");
    writeFileSync(added, "");
    expect(looksKey(dir)).not.toBe(key);
    rmSync(added);
    rmSync(join(dir, "packages/ui/src/css/shared/frame.css"));
    expect(looksKey(dir)).not.toBe(key);
  });

  it("is nothing where one of them cannot be read, and then nothing is kept", () => {
    expect(looksKey(dir)).toBeNull();
  });
});

describe("compiled looks on disk", () => {
  const files = (key = "k") => readdirSync(join(dir, key)).sort();

  it("are taken once two processes have made the same of the sources", () => {
    const cache = new LooksCache(dir, "k");
    expect(cache.read("ui")).toBeUndefined();
    expect(cache.add("ui", "{}")).toBe(1);
    expect(cache.read("ui")).toBeUndefined();
    expect(cache.add("ui", "{}")).toBe(1);
    expect(cache.read("ui")).toBe("{}");
    expect(cache.read("ui-hex")).toBeUndefined();
    expect(new LooksCache(dir, "other").read("ui")).toBeUndefined();
  });

  // A process whose lightningcss lost a rule: its tests alone go without it.
  it("are not taken from the one that made something else of them", () => {
    const cache = new LooksCache(dir, "k");
    cache.add("ui", "short");
    expect(cache.add("ui", "whole")).toBe(2);
    expect(cache.read("ui")).toBeUndefined();
    cache.add("ui", "whole");
    expect(cache.read("ui")).toBe("whole");
    // As many for either say nothing.
    cache.add("ui", "short");
    expect(cache.read("ui")).toBeUndefined();
  });

  it("are not taken half written, changed or gone", () => {
    const cache = new LooksCache(dir, "k");
    const spoil = [
      (path: string) => truncateSync(path, 4),
      (path: string) => writeFileSync(path, "another"),
      (path: string) => rmSync(path),
    ];
    for (const each of spoil) {
      cache.add("ui", "the looks");
      cache.add("ui", "the looks");
      expect(cache.read("ui")).toBe("the looks");
      each(
        join(dir, "k", files().find((file) => file.endsWith(".json")) ?? ""),
      );
      expect(cache.read("ui")).toBeUndefined();
      // The next to compile them sets it right.
      cache.add("ui", "the looks");
      expect(cache.read("ui")).toBe("the looks");
    }
    expect(files().filter((file) => file.startsWith("."))).toEqual([]);
  });

  it("are kept for the last four states of the sources used", () => {
    const used = (key: string, at: number) =>
      utimesSync(join(dir, key), at, at);
    for (const [i, key] of ["a", "b", "c", "d"].entries()) {
      const cache = new LooksCache(dir, key);
      cache.add("ui", key);
      cache.add("ui", key);
      used(key, i + 1);
    }
    // Read again, the oldest is the last used.
    expect(new LooksCache(dir, "a").read("ui")).toBe("a");
    new LooksCache(dir, "e").add("ui", "e");
    expect(readdirSync(dir).sort()).toEqual(["a", "c", "d", "e"]);
  });

  it("fail no test on a disk that cannot be written to", () => {
    writeFileSync(join(dir, "file"), "");
    const cache = new LooksCache(join(dir, "file"), "k");
    expect(cache.add("ui", "{}")).toBe(0);
    expect(cache.read("ui")).toBeUndefined();
  });
});

describe("the looks a test file reads", () => {
  const BUTTON = "packages/ui/src/css/button.css";
  /** A test file's reading of the looks of @orz/ui, and what it had to compile for that. */
  function reading(also = () => {}) {
    const asked: string[] = [];
    const looks = keptLooks(
      ["@orz/ui"],
      (names) => {
        asked.push(...names);
        const css = readFileSync(join(dir, "root", BUTTON), "utf8");
        also();
        return { "@orz/ui": { "button.css": css } };
      },
      join(dir, "root"),
      join(dir, "cache"),
    );
    return { asked, css: looks["@orz/ui"]?.["button.css"] };
  }
  const edit = (more: string) =>
    appendFileSync(join(dir, "root", BUTTON), more);
  beforeEach(() => {
    for (const path of inputs)
      cpSync(join(ROOT, path), join(dir, "root", path), { recursive: true });
  });

  it("are compiled again after an edit of one character, though it keeps its size and time", () => {
    const { css } = reading();
    expect(reading().asked).toEqual(["@orz/ui"]);
    expect(reading()).toEqual({ asked: [], css });

    const path = join(dir, "root", BUTTON);
    const { atime, mtime } = statSync(path);
    const was = readFileSync(path, "utf8");
    const now = was.replace("a", "b");
    writeFileSync(path, now);
    utimesSync(path, atime, mtime);
    expect(reading()).toEqual({ asked: ["@orz/ui"], css: now });
    expect(reading()).toEqual({ asked: ["@orz/ui"], css: now });
    expect(reading()).toEqual({ asked: [], css: now });
    // And back: the first state is still there.
    writeFileSync(path, was);
    expect(reading()).toEqual({ asked: [], css });
  });

  it("are not kept where the sources change while they compile", () => {
    for (let i = 0; i < 3; i++)
      expect(reading(() => edit(" ")).asked).toEqual(["@orz/ui"]);
    expect(existsSync(join(dir, "cache"))).toBe(false);
  });

  it("say so where one process made something else of the same sources", () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    reading();
    expect(warned).not.toHaveBeenCalled();
    const kept = keptLooks(
      ["@orz/ui"],
      () => ({ "@orz/ui": { "button.css": "" } }),
      join(dir, "root"),
      join(dir, "cache"),
    );
    // What it compiled is its own to use, and nobody else's.
    expect(kept).toEqual({ "@orz/ui": { "button.css": "" } });
    expect(warned).toHaveBeenCalledOnce();
    expect(reading().asked).toEqual(["@orz/ui"]);
    warned.mockRestore();
  });
});
