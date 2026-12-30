// The contracts an app has, for the Vite plugin and `orzui skin lint` alike: @orz/ui's, and one
// from each other `@orz/*` package its package.json reaches, read from the `dist/contract.json`
// that package ships, so an app names a sibling's part or look with nothing to configure.
import { existsSync, readFileSync, realpathSync } from "node:fs";
// Whole: Yarn adds `findPnpApi` to it, and importing that by name fails in a plain Node.
import Module from "node:module";
import { dirname, join, resolve } from "node:path";
import { CONTRACT, LOOK_OF, LOOKS } from "../contract.ts";
import { shortName } from "../names/hash.ts";
import { type ContractModule, namesIn, partsIn } from "../names/shape.ts";
import { type NameContract, nameContract } from "./check.ts";
import type { HandsDown } from "./grounds.ts";
import type { BasePseudo, PartPseudos } from "./pseudos.ts";

/** A contract as its module exports it, and the package it is of. */
export interface ContractInput extends ContractModule {
  readonly package: string;
}

/** What is read of one package's contract, from its module or from its contract.json. */
export interface PackageContract {
  readonly package: string;
  /** Every name the contract holds, readable, to its short name, in contract order. */
  readonly names: ReadonlyMap<string, string>;
  /** Each look, with the parts it draws. */
  readonly looks: ReadonlyMap<string, readonly string[]>;
  /** The parts whose look draws nothing on them; none from a module, whose stylesheets are not read. */
  readonly undrawn: readonly string[];
  /** The tokens a skin may read, each look's own among them. A module gives none: theme.css and the base files hold them. */
  readonly tokens: readonly string[];
  /** What the base files draw on the parts' pseudo-elements, by part; none from a module, or from a contract.json written before it listed them. */
  readonly pseudos: ReadonlyMap<string, PartPseudos>;
  /** What the looks hand down to what their parts hold; none from a module, or from a contract.json written before it listed them. */
  readonly handsDown: readonly HandsDown[];
}

/** Several packages' contracts as one. */
export interface MergedContract extends NameContract {
  readonly looks: ReadonlyMap<string, readonly string[]>;
  /** The package each look is of. */
  readonly lookOwners: ReadonlyMap<string, string>;
  readonly undrawn: ReadonlySet<string>;
  readonly tokens: ReadonlySet<string>;
  readonly pseudos: ReadonlyMap<string, PartPseudos>;
  readonly handsDown: readonly HandsDown[];
}

const UI = "@orz/ui";

// Worked out here for a contract.json too, not read from its `names`: the components work theirs
// out as they run, and a file written by another version of the hash would part from them in silence.
const shortNames = (names: readonly string[]) =>
  new Map(names.map((name) => [name, shortName(name)]));

/** What is read of a contract given as its module: its names and its looks, no stylesheet of the package's. */
export function fromModule(contract: ContractInput): PackageContract {
  return {
    package: contract.package,
    names: shortNames(namesIn(contract.CONTRACT)),
    looks: new Map(
      contract.LOOKS.map((look) => [look, partsIn(contract, look)]),
    ),
    undrawn: [],
    tokens: [],
    pseudos: new Map(),
    handsDown: [],
  };
}

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((each) => typeof each === "string");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isHandsDown = (value: unknown): value is HandsDown =>
  isRecord(value) && isStrings(value.on) && isStrings(value.tokens);

/** The looks, each with its parts, the tokens they declare as their own, and what they hand down; null when `looks` is not contract.json's. */
function readLooks(looks: Record<string, unknown>): {
  parts: Map<string, string[]>;
  tokens: string[];
  handsDown: HandsDown[];
} | null {
  const parts = new Map<string, string[]>();
  const tokens: string[] = [];
  const handsDown: HandsDown[] = [];
  for (const [name, look] of Object.entries(looks)) {
    if (!isRecord(look) || !isRecord(look.tokens) || !isStrings(look.parts))
      return null;
    const rows = look.handsDown ?? [];
    if (!Array.isArray(rows) || !rows.every(isHandsDown)) return null;
    parts.set(name, look.parts);
    tokens.push(...Object.keys(look.tokens));
    handsDown.push(...rows);
  }
  return { parts, tokens, handsDown };
}

const isBasePseudo = (value: unknown): value is BasePseudo =>
  isRecord(value) &&
  ["hit-area", "text", "ground"].includes(value.use as string) &&
  (value.pointer === "any" || value.pointer === "coarse") &&
  (value.when === undefined || typeof value.when === "string");

/** Each part's `pseudos`, or null when one is not contract.json's. */
function partPseudos(parts: unknown): Map<string, PartPseudos> | null {
  const found = new Map<string, PartPseudos>();
  if (!isRecord(parts)) return found;
  for (const [part, value] of Object.entries(parts)) {
    if (!isRecord(value) || value.pseudos === undefined) continue;
    const { pseudos } = value;
    if (!isRecord(pseudos) || !Object.values(pseudos).every(isBasePseudo))
      return null;
    found.set(part, pseudos);
  }
  return found;
}

function fromJson(data: unknown): PackageContract | null {
  if (!isRecord(data)) return null;
  const { package: name, names, looks, tokens, parts } = data;
  if (
    typeof name !== "string" ||
    !isRecord(names) ||
    !isStrings(Object.values(names)) ||
    !isRecord(looks) ||
    !isStrings(tokens)
  ) {
    return null;
  }
  const read = readLooks(looks);
  const pseudos = partPseudos(parts);
  if (read === null || pseudos === null) return null;
  return {
    package: name,
    names: shortNames(Object.keys(names)),
    looks: read.parts,
    undrawn: Object.entries(isRecord(parts) ? parts : {}).flatMap(
      ([part, value]) =>
        isRecord(value) && value.undrawn === true ? part : [],
    ),
    tokens: [...tokens, ...read.tokens],
    pseudos,
    handsDown: read.handsDown,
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

/** `from` and each directory above it, the nearest first. */
function upward(from: string): string[] {
  const parent = dirname(from);
  return parent === from ? [from] : [from, ...upward(parent)];
}

interface PnpApi {
  resolveToUnqualified(name: string, issuer: string): string | null;
}

/** Yarn Plug'n'Play's own resolver, where it installed the package `issuer` is in. */
function pnpApi(issuer: string): PnpApi | null {
  if (process.versions.pnp === undefined) return null;
  const { findPnpApi } = Module as {
    findPnpApi?: (issuer: string) => PnpApi | null;
  };
  return findPnpApi?.(issuer) ?? null;
}

/**
 * The package `name` as the package in `from` would import it. By hand, as Node's own resolver
 * gives out only what a package's `exports` lists, which package.json seldom is.
 */
function installed(name: string, from: string): Package | null {
  // The slash tells Plug'n'Play the package's directory from a file beside it.
  const issuer = `${from}/`;
  const pnp = pnpApi(issuer);
  if (pnp !== null) {
    try {
      const dir = pnp.resolveToUnqualified(name, issuer);
      return dir === null ? null : packageAt(dir);
    } catch {
      return null; // It throws on a package that is not installed.
    }
  }
  for (const dir of upward(from)) {
    const found = packageAt(join(dir, "node_modules", name));
    if (found !== null) return found;
  }
  return null;
}

const SHIPPED = ["dependencies", "optionalDependencies", "peerDependencies"];
// An app may keep all it bundles in devDependencies; a package's are only its author's.
const APP = [...SHIPPED, "devDependencies"];

const listed = (manifest: Package["manifest"], fields: readonly string[]) =>
  fields.flatMap((field) => Object.keys(manifest[field] ?? {}));

const isOrz = (name: string) => name.startsWith("@orz/");

/**
 * Whether a package may lead to an `@orz/*` one: it is one, it lists one, or it is of the app's own
 * workspace, where a kit may stand on another kit. Of the registry's packages the rest are left,
 * or the search would read all that is installed.
 */
const leadsOn = (name: string, { dir, manifest }: Package) =>
  isOrz(name) ||
  listed(manifest, SHIPPED).some(isOrz) ||
  !dir.split(/[\\/]/).includes("node_modules");

/**
 * The contracts of the `@orz/*` packages, @orz/ui aside, that an app in `from` reaches, in the
 * order found: from every package.json at or above it, as a monorepo may list what its apps share
 * at its root, through the packages that lead on. A package in `given` is passed through and not
 * read. One that is not installed is an optional peer the app does without. Throws on one that
 * lacks the contract it ships, `advice` ending the message with what the caller's user can do.
 */
export function findContracts(
  from: string,
  advice: string,
  given: ReadonlySet<string> = new Set(),
): PackageContract[] {
  const found: PackageContract[] = [];
  const seen = new Set([UI]);
  const queue = upward(resolve(from))
    .map(packageAt)
    .filter((each) => each !== null)
    .map((each) => ({ ...each, fields: APP }));
  for (const { dir, manifest, fields } of queue) {
    for (const name of listed(manifest, fields)) {
      if (seen.has(name)) continue;
      const dependency = installed(name, dir);
      if (dependency === null) continue;
      seen.add(name);
      if (!leadsOn(name, dependency)) continue;
      queue.push({ ...dependency, fields: SHIPPED });
      const { exports } = dependency.manifest;
      if (
        !isOrz(name) ||
        given.has(name) ||
        !isRecord(exports) ||
        !("./contract.json" in exports)
      ) {
        continue;
      }
      const file = join(dependency.dir, "dist/contract.json");
      if (!existsSync(file))
        throw new Error(
          `orz: ${name} is installed without its contract (dist/contract.json); ${advice}`,
        );
      found.push(readContract(file));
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
    for (const contract of findContracts(
      root,
      "build it, or give its contract in orz({ contracts })",
      names,
    ))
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
  const lookOwners = new Map<string, string>();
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
    for (const look of contract.looks.keys()) {
      const owner = lookOwners.get(look);
      if (owner !== undefined)
        throw new Error(
          `orz: ${owner} and ${contract.package} both have a look ${look}`,
        );
      lookOwners.set(look, contract.package);
    }
  }
  return {
    ...nameContract(
      names,
      contracts.map((contract) => contract.package),
    ),
    looks: new Map(contracts.flatMap((contract) => [...contract.looks])),
    lookOwners,
    undrawn: new Set(contracts.flatMap((contract) => contract.undrawn)),
    tokens: new Set(contracts.flatMap((contract) => contract.tokens)),
    pseudos: new Map(contracts.flatMap((contract) => [...contract.pseudos])),
    handsDown: contracts.flatMap((contract) => contract.handsDown),
  };
}

/** What to say of a look in `unstyled`, or a skin's, that none of the contracts has. */
export const unknownLook = (
  look: string,
  { looks }: MergedContract,
  where = "unstyled",
): string =>
  `orz: unknown look "${look}" in ${where} (looks: ${[...looks.keys()].sort().join(", ")})`;
