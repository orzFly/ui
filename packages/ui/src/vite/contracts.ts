// The contracts an app has, for the Vite plugin and `orzui skin lint` alike: @orz/ui's, and one
// from each other `@orz/*` package its package.json reaches, read from the `dist/contract.json`
// that package ships, so an app names a sibling's part or look with nothing to configure.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { CONTRACT, LOOK_OF, LOOKS } from "../contract.ts";
import { shortName } from "../names/hash.ts";
import { type ContractModule, namesIn } from "../names/shape.ts";
import { type NameContract, nameContract } from "./check.ts";

/** A contract as its module exports it, and the package it is of. */
export interface ContractInput extends ContractModule {
  readonly package: string;
}

/** What is read of one package's contract, from its module or from its contract.json. */
export interface PackageContract {
  readonly package: string;
  /** Every name the contract holds, readable, to its short name, in contract order. */
  readonly names: ReadonlyMap<string, string>;
  readonly looks: readonly string[];
  /** The tokens a skin may read, each look's own among them. A module gives none: theme.css and the base files hold them. */
  readonly tokens: readonly string[];
}

/** Several packages' contracts as one. */
export interface MergedContract extends NameContract {
  readonly looks: readonly string[];
  readonly tokens: ReadonlySet<string>;
}

const UI = "@orz/ui";

function fromModule(contract: ContractInput): PackageContract {
  return {
    package: contract.package,
    names: new Map(
      namesIn(contract.CONTRACT).map((name) => [name, shortName(name)]),
    ),
    looks: contract.LOOKS,
    tokens: [],
  };
}

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((each) => typeof each === "string");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The tokens each look declares as its own, or null when `looks` is not contract.json's. */
function lookTokens(looks: Record<string, unknown>): string[] | null {
  const found: string[] = [];
  for (const look of Object.values(looks)) {
    if (!isRecord(look) || !isRecord(look.tokens)) return null;
    found.push(...Object.keys(look.tokens));
  }
  return found;
}

function fromJson(data: unknown): PackageContract | null {
  if (!isRecord(data)) return null;
  const { package: name, names, looks, tokens } = data;
  if (
    typeof name !== "string" ||
    !isRecord(names) ||
    !isStrings(Object.values(names)) ||
    !isRecord(looks) ||
    !isStrings(tokens)
  ) {
    return null;
  }
  const own = lookTokens(looks);
  if (own === null) return null;
  return {
    package: name,
    names: new Map(Object.entries(names as Record<string, string>)),
    looks: Object.keys(looks),
    tokens: [...tokens, ...own],
  };
}

/** Reads a contract.json; throws, naming the file, on one it cannot read or that is something else. */
export function readContract(file: string): PackageContract {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(
      `orz: cannot read the contract ${file}: ${(error as Error).message}`,
    );
  }
  const contract = fromJson(data);
  if (contract === null)
    throw new Error(
      `orz: ${file} is not a contract.json (one has a package, names, looks and tokens)`,
    );
  return contract;
}

interface Package {
  /** Its real directory: pnpm links a package in from a store, where what it depends on sits beside it. */
  dir: string;
  manifest: Record<string, unknown>;
}

function packageAt(dir: string): Package | null {
  try {
    const manifest: unknown = JSON.parse(
      readFileSync(join(dir, "package.json"), "utf8"),
    );
    return isRecord(manifest) ? { dir: realpathSync(dir), manifest } : null;
  } catch {
    return null;
  }
}

/** The package at `at(dir)`, for the nearest `dir` at or above `from` that has one there. */
function nearest(from: string, at: (dir: string) => string): Package | null {
  for (let dir = from; ; dir = dirname(dir)) {
    const found = packageAt(at(dir));
    if (found !== null || dirname(dir) === dir) return found;
  }
}

/**
 * The package `name` as the package in `from` would import it. By hand, as Node's own resolver
 * gives out only what a package's `exports` lists, which package.json seldom is.
 */
const installed = (name: string, from: string) =>
  nearest(from, (dir) => join(dir, "node_modules", name));

const SHIPPED = ["dependencies", "optionalDependencies", "peerDependencies"];
// An app may keep all it bundles in devDependencies; a package's are only its author's.
const APP = [...SHIPPED, "devDependencies"];

const orzNames = (manifest: Package["manifest"], fields: readonly string[]) =>
  fields
    .flatMap((field) => Object.keys(manifest[field] ?? {}))
    .filter((name) => name.startsWith("@orz/"));

/**
 * The contracts of the `@orz/*` packages, @orz/ui aside, that the package.json at or above `from`
 * reaches, itself or through one of those packages, in the order found. A package in `given` is
 * passed through and not read. One that is not installed is an optional peer the app does without.
 */
export function findContracts(
  from: string,
  given: ReadonlySet<string> = new Set(),
): PackageContract[] {
  const app = nearest(resolve(from), (dir) => dir);
  if (app === null) return [];
  const found: PackageContract[] = [];
  const seen = new Set([UI]);
  const queue = [{ ...app, fields: APP }];
  for (const { dir, manifest, fields } of queue) {
    for (const name of orzNames(manifest, fields)) {
      if (seen.has(name)) continue;
      const dependency = installed(name, dir);
      if (dependency === null) continue;
      seen.add(name);
      if (!given.has(name)) {
        const { exports } = dependency.manifest;
        if (!isRecord(exports) || !("./contract.json" in exports)) continue;
        const file = join(dependency.dir, "dist/contract.json");
        if (!existsSync(file))
          throw new Error(
            `orz: ${name} is installed without its contract (dist/contract.json); build it, or give its contract in orz({ contracts })`,
          );
        found.push(readContract(file));
      }
      queue.push({ ...dependency, fields: SHIPPED });
    }
  }
  return found;
}

/**
 * Every contract the app at `root` has: @orz/ui's, those found, then those `given`, each standing
 * in for the contract of the package it names. Without a `root`, nothing is looked for.
 */
export function appContracts(
  root: string | undefined,
  given: readonly ContractInput[],
): PackageContract[] {
  const contracts = new Map([
    [UI, fromModule({ package: UI, CONTRACT, LOOKS, LOOK_OF })],
  ]);
  const names = new Set(given.map((contract) => contract.package));
  if (root !== undefined)
    for (const contract of findContracts(root, names))
      contracts.set(contract.package, contract);
  for (const contract of given)
    contracts.set(contract.package, fromModule(contract));
  return [...contracts.values()];
}

/**
 * One contract of several. Throws where two name one part, whose looks would both draw it, where
 * two have a look of one name, which `unstyled` would turn off together, or where two names have
 * one short name, which a production build could not tell apart.
 */
export function mergeContracts(
  contracts: readonly PackageContract[],
): MergedContract {
  const names = new Map<string, string>();
  const owners = new Map<string, string>();
  const shorts = new Map<string, string>();
  const drawers = new Map<string, string>();
  for (const contract of contracts) {
    for (const [name, short] of contract.names) {
      const owner = owners.get(name);
      if (owner !== undefined)
        throw new Error(
          `orz: ${owner} and ${contract.package} both name ${name}`,
        );
      const other = shorts.get(short);
      if (other !== undefined)
        throw new Error(
          `orz: ${other} (${owners.get(other)}) and ${name} (${contract.package}) have one short name, ${short}; rename one`,
        );
      names.set(name, short);
      owners.set(name, contract.package);
      shorts.set(short, name);
    }
    for (const look of contract.looks) {
      const owner = drawers.get(look);
      if (owner !== undefined)
        throw new Error(
          `orz: ${owner} and ${contract.package} both have a look ${look}`,
        );
      drawers.set(look, contract.package);
    }
  }
  return {
    ...nameContract(
      names,
      contracts.map((contract) => contract.package),
    ),
    looks: [...drawers.keys()],
    tokens: new Set(contracts.flatMap((contract) => contract.tokens)),
  };
}
