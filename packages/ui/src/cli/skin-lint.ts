// `orzui skin lint`: holds a skin, the stylesheets an app writes for the parts whose look it
// turned off, to the contracts of the @orz/* packages the app has, before a production build
// renames what the skin names.
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type CssSyntaxError, type Root } from "postcss";
import { nameProblems, type Problem } from "../vite/check.ts";
import {
  findContracts,
  fromModule,
  type MergedContract,
  mergeContracts,
  readContract,
  unknownLook,
} from "../vite/contracts.ts";
import { keptGrounds } from "../vite/grounds.ts";
import type { OrzApi, OrzOptions, OrzSkin } from "../vite/index.ts";
import { pseudoProblems } from "../vite/pseudos.ts";
import { partsDrawn } from "../vite/selectors.ts";

export const SKIN_LINT_USAGE = `Usage: orzui skin lint [--config <path> | --unstyled <looks>] [--contract <path>]… [<file.css>…]

Checks a skin's stylesheets against the contracts of the app's @orz/* packages: each orz- class it
names, each class it reads by its text, each part it finds by data-slot, each hit area it paints
(a part's ::before or ::after that its base file draws), each var() it reads without a fallback.
Exits 1 on a problem, 2 when the arguments are wrong or a file does not parse.

It also names each part a file fills whose look hands the fill's colour down as a token
(--orz-background) that the file does not set: a part inside, left in its default look, draws on the
ground that token names. Told which looks are off, it names the parts of those that no file has a
rule for. Both are reminders and never fail: give it every stylesheet of the skin.

Given --config and no file, it checks each skin the config names (orz()'s skins) by itself: its
stylesheet and those it imports by a relative path, for the looks off under it.

  --config <path>    The app's Vite config, which is run to read what its orz() is given: the looks
                     that are off (unstyled), the skins, contracts, and hash.
  --unstyled <looks> The looks that are off, "button,toolbar", or "true" for all, in place of
                     --config's, or in an app without Vite.
  --contract <path>  A contract.json to check against, in place of the default ones: the one this
                     @orz/ui ships, and those of the other @orz/* packages that a package.json
                     at or above the current directory reaches. May be given more than once.
`;

// dist/cli/orzui.js reads dist/contract.json, which the package's build writes.
const DEFAULT_CONTRACT = new URL("../contract.json", import.meta.url);

/** Where the command writes: what it found, and what stopped it. */
export interface Io {
  out(text: string): void;
  err(text: string): void;
}

const processIo: Io = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
};

// A look's own token (contract.json's `looks.<look>.tokens`) counts as a contract token.
const varProblem = (name: string) =>
  `var(${name}) has no fallback and is neither a contract token nor declared in these files`;

const VAR_RE = /var\(\s*(--[\w-]+)\s*([,)])/g;

/** Each `var(--x)` without a fallback whose `--x` neither a contract nor the skin declares. */
function varProblems(
  root: Root,
  tokens: ReadonlySet<string>,
  declared: ReadonlySet<string>,
): Problem[] {
  const problems: Problem[] = [];
  root.walkDecls((decl) => {
    const start = decl.source?.start?.offset;
    if (start === undefined) return;
    const value = decl.raws.value?.raw ?? decl.value;
    const valueStart =
      start + decl.prop.length + (decl.raws.between ?? "").length;
    for (const match of value.matchAll(VAR_RE)) {
      const [, name, after] = match;
      if (after === "," || tokens.has(name) || declared.has(name)) continue;
      problems.push({
        message: varProblem(name),
        offset: valueStart + (match.index ?? 0),
      });
    }
  });
  return problems;
}

interface Sheet {
  file: string;
  root: Root;
}

/** Where the contracts come from when no `--contract` names one. */
export interface Defaults {
  /** @orz/ui's own contract.json. */
  contract: string;
  /** Where the other packages are looked for from. */
  cwd: string;
}

/** What the `orz()` of a Vite config is given, and the root of its app. Runs the config, as a build does. */
async function readConfig(
  file: string,
): Promise<{ options: OrzOptions; root: string | undefined }> {
  const { loadConfigFromFile } = await import("vite");
  const loaded = await loadConfigFromFile(
    { command: "build", mode: "production" },
    file,
    undefined,
    "silent",
  );
  // A plugin may be a promise, a list, or nothing where a condition leaves it out.
  const flat = async (option: unknown): Promise<unknown[]> => {
    const plugin = await option;
    return Array.isArray(plugin)
      ? (await Promise.all(plugin.map(flat))).flat()
      : [plugin];
  };
  for (const plugin of await flat(loaded?.config.plugins)) {
    const { name, api } = (plugin || {}) as { name?: string; api?: OrzApi };
    if (name === "orz" && api !== undefined)
      return { options: api.orz, root: loaded?.config.root };
  }
  throw new Error("it has no orz() among its plugins");
}

/** The parts of the looks in `off` that `sheets` have no rule for, by look, but for those with nothing to draw. */
function partsLeftOut(
  sheets: readonly Sheet[],
  { looks, undrawn }: MergedContract,
  off: Iterable<string>,
): Map<string, string[]> {
  const drawn = new Set(sheets.flatMap(({ root }) => [...partsDrawn(root)]));
  const left = new Map<string, string[]>();
  for (const look of off) {
    const parts = (looks.get(look) ?? []).filter(
      (part) => !drawn.has(part) && !undrawn.has(part),
    );
    if (parts.length > 0) left.set(look, parts);
  }
  return left;
}

/** How many tokens a line lists; a masthead's look sets every colour there is. */
const LISTED = 3;

/** A line for each fill in `sheets` whose part's ground is not handed down, naming every part it fills. */
function keptLines(
  sheets: readonly Sheet[],
  handsDown: MergedContract["handsDown"],
): string[] {
  const kept = keptGrounds(
    sheets.map(({ root }) => root),
    handsDown,
  );
  return sheets.flatMap(({ file, root }) => {
    const lines = new Map<
      string,
      { offset: number; at: string; on: string[]; sets: string }
    >();
    for (const { decl, on, token, others } of kept) {
      if (decl.root() !== root) continue;
      const { offset = 0, line = 1, column = 1 } = decl.source?.start ?? {};
      const also =
        others.length > LISTED ? `${others.length} more` : others.join(", ");
      const sets = `${token}${also && ` (its look sets ${also} too)`}`;
      const same = lines.get(offset + sets);
      if (same) same.on.push(on);
      else
        lines.set(offset + sets, {
          offset,
          at: `${file}:${line}:${column}`,
          on: [on],
          sets,
        });
    }
    return [...lines.values()]
      .sort((a, b) => a.offset - b.offset)
      .map(({ at, on, sets }) => `${at} ${on.join(", ")}: ${sets}`);
  });
}

/** Runs `orzui skin lint` on its arguments, and gives the exit code. */
export async function skinLint(
  args: readonly string[],
  io: Io = processIo,
  defaults: Defaults = {
    contract: fileURLToPath(DEFAULT_CONTRACT),
    cwd: process.cwd(),
  },
): Promise<number> {
  const given: Record<string, string[]> = {
    "--config": [],
    "--contract": [],
    "--unstyled": [],
  };
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const [option, ...inline] = arg.split("=");
    if (arg === "--help" || arg === "-h") {
      io.out(SKIN_LINT_USAGE);
      return 0;
    }
    if (Object.hasOwn(given, option)) {
      const value = inline.length > 0 ? inline.join("=") : args[++i];
      if (value === undefined) {
        const what = option === "--unstyled" ? "a list of looks" : "a path";
        io.err(`orzui: ${option} needs ${what}\n\n${SKIN_LINT_USAGE}`);
        return 2;
      }
      given[option].push(value);
    } else if (arg === "--") {
      files.push(...args.slice(i + 1));
      break;
    } else if (arg.startsWith("-")) {
      io.err(`orzui: unknown option ${arg}\n\n${SKIN_LINT_USAGE}`);
      return 2;
    } else {
      files.push(arg);
    }
  }
  const configPath = given["--config"].at(-1);
  if (files.length === 0 && configPath === undefined) {
    io.err(SKIN_LINT_USAGE);
    return 2;
  }

  let config: OrzOptions = {};
  let { cwd } = defaults;
  if (configPath !== undefined) {
    try {
      const { options, root } = await readConfig(resolve(cwd, configPath));
      config = options;
      if (root !== undefined) cwd = resolve(cwd, root);
    } catch (error) {
      io.err(`orzui: cannot read ${configPath}: ${(error as Error).message}\n`);
      return 2;
    }
  }
  const skins = Object.entries(config.skins ?? {});
  if (files.length === 0 && skins.length === 0) {
    io.err(SKIN_LINT_USAGE);
    return 2;
  }

  const contractPaths = given["--contract"];
  if (contractPaths.length === 0 && !existsSync(defaults.contract)) {
    io.err(
      `orzui: no contract at ${defaults.contract}; build @orz/ui first, or pass --contract <path>\n`,
    );
    return 2;
  }
  let contract: MergedContract;
  try {
    const read =
      contractPaths.length > 0
        ? contractPaths.map(readContract)
        : [
            readContract(defaults.contract),
            ...findContracts(
              cwd,
              "build it, or pass --contract <path> for each contract",
            ),
          ];
    // A contract.json holds what a module does not, the tokens among it, so it comes first.
    const packages = new Set(read.map((each) => each.package));
    contract = mergeContracts([
      ...read,
      ...(config.contracts ?? [])
        .filter((each) => !packages.has(each.package))
        .map(fromModule),
    ]);
  } catch (error) {
    io.err(`${(error as Error).message}\n`);
    return 2;
  }

  const named = given["--unstyled"].flatMap((list) =>
    list.split(",").map((look) => look.trim()),
  );
  const unstyled =
    given["--unstyled"].length === 0
      ? (config.unstyled ?? false)
      : named.includes("true") || named.filter((look) => look !== "");
  /** The looks a list names, or null, said why, where one is none. */
  const looksOf = (
    list: OrzSkin["unstyled"],
    where?: string,
  ): readonly string[] | null => {
    if (typeof list === "boolean")
      return list ? [...contract.looks.keys()] : [];
    const unknown = list.find((look) => !contract.looks.has(look));
    if (unknown === undefined) return list;
    io.err(`${unknownLook(unknown, contract, where)}\n`);
    return null;
  };
  const off = looksOf(unstyled);
  if (off === null) return 2;
  const check = (paths: readonly NamedFile[], off: ReadonlySet<string>) =>
    checkSkin(paths, off, contract, config.hash !== false, io);
  if (files.length > 0)
    return check(
      files.map((file) => ({ file, path: file })),
      new Set(off),
    );

  let code = 0;
  for (const [name, skin] of skins) {
    const more = looksOf(skin.unstyled, `skins.${name}.unstyled`);
    if (more === null) return 2;
    if (skins.length > 1) io.out(`${name}\n`);
    const paths = withImports(resolve(cwd, skin.css));
    code = Math.max(
      code,
      check(
        paths.map((path) => ({ file: relative(defaults.cwd, path), path })),
        new Set([...off, ...more]),
      ),
    );
  }
  return code;
}

/** A stylesheet by its path, and by what the output calls it. */
interface NamedFile {
  file: string;
  path: string;
}

const IMPORT_RE = /^\s*(?:url\(\s*)?["']?([^"')\s]+)/i;

/** A stylesheet and those it brings by a relative path, theirs too, each once and after what it imports. */
function withImports(path: string, seen = new Set<string>()): string[] {
  seen.add(path);
  const found: string[] = [];
  let css: string;
  try {
    css = readFileSync(path, "utf8");
  } catch {
    return [path]; // Reading it to check it says why.
  }
  // Read by its text, as a file that does not parse is reported where it is checked.
  for (const [, params] of css.matchAll(/@import\s+([^;]+);/gi)) {
    const [, target = ""] = IMPORT_RE.exec(params) ?? [];
    const next = resolve(dirname(path), target);
    // A name alone may be a file beside this one or a package's, and the build looks for both.
    if (!/^\.\.?\//.test(target) && !existsSync(next)) continue;
    if (!seen.has(next)) found.push(...withImports(next, seen));
  }
  return [...found, path];
}

/** Checks the stylesheets of one skin, `off` the looks that are off under it, and gives the exit code. */
function checkSkin(
  files: readonly NamedFile[],
  off: ReadonlySet<string>,
  contract: MergedContract,
  hash: boolean,
  io: Io,
): number {
  const sheets: Sheet[] = [];
  let unreadable = false;
  for (const { file, path } of files) {
    try {
      sheets.push({
        file,
        root: postcss.parse(readFileSync(path, "utf8"), { from: path }),
      });
    } catch (error) {
      unreadable = true;
      const syntax = error as CssSyntaxError;
      io.err(
        syntax.name === "CssSyntaxError"
          ? `${file}:${syntax.line}:${syntax.column} ${syntax.reason}\n`
          : `orzui: cannot read ${file}: ${(error as Error).message}\n`,
      );
    }
  }
  if (unreadable) return 2;

  // A skin may declare a variable in one file and read it in another.
  const declared = new Set<string>();
  for (const { root } of sheets) {
    root.walkDecls(/^--/, (decl) => {
      declared.add(decl.prop);
    });
    root.walkAtRules("property", (rule) => {
      declared.add(rule.params.trim());
    });
  }

  let found = 0;
  for (const { file, root } of sheets) {
    let problems: Problem[];
    try {
      problems = [
        ...nameProblems(root, contract, hash),
        ...pseudoProblems(root, contract.pseudos),
        ...varProblems(root, contract.tokens, declared),
      ];
    } catch (error) {
      io.err(`${file}: ${(error as Error).message}\n`);
      return 2;
    }
    problems.sort((a, b) => a.offset - b.offset);
    for (const { message, offset } of problems) {
      const at = root.source?.input.fromOffset(offset);
      io.out(`${file}:${at?.line ?? 1}:${at?.col ?? 1} ${message}\n`);
    }
    found += problems.length;
  }

  const kept = keptLines(sheets, contract.handsDown);
  if (kept.length > 0) {
    io.out(
      "\nParts filled without handing the colour down: what stands in one draws on the ground round it. Set the token to the fill, or to `inherit` where the two are one colour:\n",
    );
    for (const line of kept) io.out(`  ${line}\n`);
  }

  const left = partsLeftOut(sheets, contract, off);
  if (left.size > 0) {
    io.out(
      "\nParts of looks turned off that no file has a rule for. A part your app never shows needs none:\n",
    );
    for (const [look, parts] of left)
      io.out(`  ${look}: ${parts.map((part) => `.orz-${part}`).join(", ")}\n`);
  }
  return found > 0 ? 1 : 0;
}
