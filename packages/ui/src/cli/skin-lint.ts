// `orzui skin lint`: holds a skin, the stylesheets an app writes for the parts whose look it
// turned off, to the contracts of the @orz/* packages the app has, before a production build
// renames what the skin names.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss, { type CssSyntaxError, type Root } from "postcss";
import { nameProblems, type Problem } from "../vite/check.ts";
import {
  findContracts,
  type MergedContract,
  mergeContracts,
  readContract,
} from "../vite/contracts.ts";
import { pseudoProblems } from "../vite/pseudos.ts";

export const SKIN_LINT_USAGE = `Usage: orzui skin lint [--contract <path>]… <file.css>…

Checks a skin's stylesheets against the contracts of the app's @orz/* packages: each orz- class it
names, each class it reads by its text, each part it finds by data-slot, each hit area it paints
(a part's ::before or ::after that its base file draws), each var() it reads without a fallback.
Exits 1 on a problem, 2 when the arguments are wrong or a file does not parse.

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

/** Runs `orzui skin lint` on its arguments, and gives the exit code. */
export function skinLint(
  args: readonly string[],
  io: Io = processIo,
  defaults: Defaults = {
    contract: fileURLToPath(DEFAULT_CONTRACT),
    cwd: process.cwd(),
  },
): number {
  const contractPaths: string[] = [];
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      io.out(SKIN_LINT_USAGE);
      return 0;
    }
    if (arg === "--contract") {
      const path = args[++i];
      if (path === undefined) {
        io.err(`orzui: --contract needs a path\n\n${SKIN_LINT_USAGE}`);
        return 2;
      }
      contractPaths.push(path);
    } else if (arg.startsWith("--contract=")) {
      contractPaths.push(arg.slice("--contract=".length));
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
  if (files.length === 0) {
    io.err(SKIN_LINT_USAGE);
    return 2;
  }

  const given = contractPaths.length > 0;
  if (!given && !existsSync(defaults.contract)) {
    io.err(
      `orzui: no contract at ${defaults.contract}; build @orz/ui first, or pass --contract <path>\n`,
    );
    return 2;
  }
  let contract: MergedContract;
  try {
    contract = mergeContracts(
      given
        ? contractPaths.map(readContract)
        : [
            readContract(defaults.contract),
            ...findContracts(
              defaults.cwd,
              "build it, or pass --contract <path> for each contract",
            ),
          ],
    );
  } catch (error) {
    io.err(`${(error as Error).message}\n`);
    return 2;
  }

  const sheets: Sheet[] = [];
  let unreadable = false;
  for (const file of files) {
    try {
      sheets.push({
        file,
        root: postcss.parse(readFileSync(file, "utf8"), { from: file }),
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
        ...nameProblems(root, contract),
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
  return found > 0 ? 1 : 0;
}
