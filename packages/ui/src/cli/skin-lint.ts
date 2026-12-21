// `orzui skin lint`: holds a skin, the stylesheets an app writes for the parts whose look it
// turned off, to the contract this build of @orz/ui ships, before a production build renames
// what the skin names.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss, { type CssSyntaxError, type Root } from "postcss";
import {
  type NameContract,
  nameContract,
  nameProblems,
  type Problem,
} from "../vite/check.ts";

export const SKIN_LINT_USAGE = `Usage: orzui skin lint [--contract <path>] <file.css>…

Checks a skin's stylesheets against @orz/ui's contract: each orz- class it names, each class it
reads by its text, each var() it reads without a fallback. Exits 1 on a problem, 2 when the
arguments are wrong or a file does not parse.

  --contract <path>  The contract.json to check against; by default the one this @orz/ui ships.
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

interface Contract {
  names: NameContract;
  tokens: ReadonlySet<string>;
}

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((each) => typeof each === "string");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The tokens each look declares as its own, which a skin may read as it reads theme.css's. */
function lookTokens(looks: unknown): string[] | null {
  if (looks === undefined) return [];
  if (!isRecord(looks)) return null;
  const found: string[] = [];
  for (const look of Object.values(looks)) {
    if (!isRecord(look)) return null;
    if (look.tokens === undefined) continue;
    if (!isRecord(look.tokens)) return null;
    found.push(...Object.keys(look.tokens));
  }
  return found;
}

function readContract(file: string): Contract | string {
  let data: {
    names?: unknown;
    tokens?: unknown;
    reserved?: unknown;
    looks?: unknown;
  };
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    return `orzui: cannot read the contract ${file}: ${(error as Error).message}`;
  }
  const { names, tokens, reserved } = data;
  const own = lookTokens(data.looks);
  if (
    names === null ||
    typeof names !== "object" ||
    !Object.values(names).every((short) => typeof short === "string") ||
    !isStrings(tokens) ||
    !isStrings(reserved) ||
    own === null
  ) {
    return `orzui: ${file} is not an @orz/ui contract.json`;
  }
  return {
    names: nameContract(
      Object.entries(names as Record<string, string>),
      reserved,
    ),
    tokens: new Set([...tokens, ...own]),
  };
}

const VAR_RE = /var\(\s*(--[\w-]+)\s*([,)])/g;

/** Each `var(--x)` without a fallback whose `--x` neither the contract nor the skin declares. */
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

/** Runs `orzui skin lint` on its arguments, and gives the exit code. */
export function skinLint(args: readonly string[], io: Io = processIo): number {
  let contractPath: string | undefined;
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      io.out(SKIN_LINT_USAGE);
      return 0;
    }
    if (arg === "--contract") {
      contractPath = args[++i];
      if (contractPath === undefined) {
        io.err(`orzui: --contract needs a path\n\n${SKIN_LINT_USAGE}`);
        return 2;
      }
    } else if (arg.startsWith("--contract=")) {
      contractPath = arg.slice("--contract=".length);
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

  const contractFile = contractPath ?? fileURLToPath(DEFAULT_CONTRACT);
  if (contractPath === undefined && !existsSync(contractFile)) {
    io.err(
      `orzui: no contract at ${contractFile}; build @orz/ui first, or pass --contract <path>\n`,
    );
    return 2;
  }
  const contract = readContract(contractFile);
  if (typeof contract === "string") {
    io.err(`${contract}\n`);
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
        ...nameProblems(root, contract.names, true),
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
