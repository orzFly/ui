// @orz/ui's side of an app's Vite build, for every `@orz/*` package the app has. It runs in Node
// from the app's config, so it reads the contracts and the hash directly, never `#names`, whose
// conditions are the app's to set.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import {
  defaultClientConditions,
  defaultServerConditions,
  type EnvironmentOptions,
  normalizePath,
  type Plugin,
  type ResolvedConfig,
  type Rolldown,
} from "vite";
import type { LookName } from "../contract.ts";
import type { SlotRead } from "./check.ts";
import {
  appContracts,
  type ContractInput,
  type MergedContract,
  mergeContracts,
  unknownLook,
} from "./contracts.ts";
import { cssPass } from "./css-pass.ts";
import { OWN_SLOT_RE, ownSlots } from "./own-slots.ts";
import {
  gateLook,
  holdsLooks,
  lookFile,
  SKIN_NAME_RE,
  scopeSkin,
} from "./skins.ts";

export type { ContractInput } from "./contracts.ts";

export interface OrzOptions {
  /** Looks whose default is off, by name (`"dialog"`, `"json-view"`), of any contract the app has; `true` for all. Their base files stay. */
  unstyled?: boolean | readonly (LookName | (string & {}))[];
  /** Looks of an app's own that a theme brings (`skin` in its data), by name: which default looks each turns off while it shows, and its stylesheet. */
  skins?: Readonly<Record<string, OrzSkin>>;
  /** Short names in `vite build`. The dev server and tests always keep readable names. */
  hash?: boolean; // default true
  /** The page's layer order, `orz` standing for orz's four layers, with `orz-over` put last; `false` injects nothing. */
  layers?: string | false; // default "properties, theme, base, orz, components, utilities"
  /** Contracts given outright, besides those of the `@orz/*` packages the app's package.json reaches. One of an installed package stands in for the package's own. */
  contracts?: readonly ContractInput[];
}

export interface OrzSkin {
  /** As `unstyled` beside it, for as long as the skin shows. */
  unstyled: boolean | readonly (LookName | (string & {}))[];
  /** Its stylesheet, from Vite's root. A module of its own: imported from a script, never by `@import`. */
  css: string;
}

/** What `orzui skin lint --config` reads off the plugin named `orz`: the options it was given. */
export interface OrzApi {
  orz: OrzOptions;
}

const DEFAULT_LAYERS = "properties, theme, base, orz, components, utilities";
const ORZ_LAYERS = ["orz.tokens", "orz.base", "orz.default", "orz.context"];
/**
 * The layer for the few rules of a look that colour what a caller put inside a part over the
 * caller's own colour there: after the app's utilities, so outside `orz`, which comes before them. A
 * name of the library's own, as `utilities` on someone else's page is the host's.
 */
export const OVER_LAYER = "orz-over";

/** The statement `layers` injects: `@layer properties, theme, base, orz.tokens, orz.base, orz.default, orz.context, components, utilities, orz-over;` */
export function layerStatement(layers: string = DEFAULT_LAYERS): string {
  const names = layers
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "" && name !== OVER_LAYER)
    .flatMap((name) => (name === "orz" ? ORZ_LAYERS : [name]));
  return `@layer ${[...names, OVER_LAYER].join(", ")};`;
}

// Vite's own CSS plugin's filter, so the pass sees each stylesheet that plugin compiles, `?inline`
// included, and no `?raw` or `?url` text it leaves alone.
const CSS_LANGS_RE =
  /\.(css|less|sass|scss|styl|stylus|pcss|postcss|sss)(?:$|\?)/;
const SPECIAL_QUERY_RE = /[?&](?:worker|sharedworker|raw|url)\b/;
const COMMONJS_PROXY_RE = /[?&]commonjs-proxy/;

const CLASS_MAP = ".vite/orz-class-map.json";

/** The target a package's `imports` entry gives under `conditions`, picked as Node picks it. */
function pick(target: unknown, conditions: ReadonlySet<string>): string | null {
  if (typeof target === "string") return target;
  if (Array.isArray(target)) {
    for (const each of target) {
      const found = pick(each, conditions);
      if (found !== null) return found;
    }
    return null;
  }
  if (target !== null && typeof target === "object") {
    for (const [condition, value] of Object.entries(target)) {
      if (condition !== "default" && !conditions.has(condition)) continue;
      const found = pick(value, conditions);
      if (found !== null) return found;
    }
  }
  return null;
}

interface Scope {
  dir: string;
  imports: Record<string, unknown> | undefined;
}

/**
 * Resolves `#look/<part>.css` and `#base/<part>.css` in the dev server's dependency optimizer. Vite's
 * resolver there takes only specifiers that start with a word character or `@`, so a `#` import
 * falls through to rolldown's, which reads none of the environment's conditions (an unstyled
 * part would keep its look in dev and lose it in the build) and hands the stylesheet it finds to
 * the bundle as JavaScript, which fails to parse. Here the stylesheet stays an import, as Vite
 * leaves `import "./x.css"` in a dependency.
 */
function optimizerResolve(
  conditions: () => ReadonlySet<string>,
): Rolldown.Plugin {
  const scopes = new Map<string, Scope | null>();
  const scopeOf = (dir: string): Scope | null => {
    const cached = scopes.get(dir);
    if (cached !== undefined) return cached;
    const file = join(dir, "package.json");
    const parent = dirname(dir);
    const scope = existsSync(file)
      ? { dir, imports: JSON.parse(readFileSync(file, "utf8")).imports }
      : parent === dir
        ? null
        : scopeOf(parent);
    scopes.set(dir, scope);
    return scope;
  };
  return {
    name: "orz:optimize-deps",
    resolveId: {
      filter: { id: /^#(?:look|base)\// },
      handler(id, importer) {
        if (importer === undefined || !isAbsolute(importer)) return null;
        const scope = scopeOf(dirname(importer));
        const target = scope && pick(scope.imports?.[id], conditions());
        if (!scope || !target) return null;
        const file = resolve(scope.dir, target);
        return CSS_LANGS_RE.test(file)
          ? { id: file, external: "absolute" }
          : { id: file };
      },
    },
  };
}

/** The names of the skins that turn a look off while they show. */
const skinsWithout = (
  look: string,
  skins: readonly (readonly [string, OrzSkin])[],
) =>
  skins
    .filter(
      ([, { unstyled }]) =>
        unstyled === true || (unstyled !== false && unstyled.includes(look)),
    )
    .map(([name]) => name);

const inOneFile = (file: string) =>
  `orz: ${file} holds the default looks in one file, so a skin cannot turn any off; take styles.css and all.css out and let each component bring its own`;

const notLoaded = (name: string, css: string) =>
  `orz: skins.${name}.css (${css}) was loaded by no script; import it from one, not with @import, or its rules draw on every theme`;

export function orz(options: OrzOptions = {}): Plugin[] {
  const {
    unstyled = false,
    hash = true,
    layers = DEFAULT_LAYERS,
    contracts = [],
  } = options;
  const looks = typeof unstyled === "boolean" ? [] : unstyled;
  const looksOff =
    unstyled === true
      ? ["orz-unstyled"]
      : looks.map((look) => `orz-unstyled-${look}`);
  let merged: MergedContract | undefined;
  // The packages are looked for from the root, which `config` is the first to know; a hook called
  // on its own, as a test calls one, has @orz/ui's contract and those given.
  const contract = () =>
    merged ?? mergeContracts(appContracts(undefined, contracts));
  const hashes = (command: "build" | "serve") =>
    hash !== false && command === "build";
  const skins = Object.entries(options.skins ?? {});
  /** Each skin's stylesheet, by its path as Vite may spell it, and the skins it is of. */
  const skinFiles = new Map<string, string[]>();
  // Kept from one build to the next, as `slotsRead` is.
  const skinsLoaded = new Set<string>();
  let resolved: ResolvedConfig | undefined;
  // Kept from one build to the next: a watching build transforms only the modules that changed.
  const slotsRead = new Map<string, SlotRead[]>();
  const slotsWritten = new Set<string>();
  const conditionsOf = (environment: string) => () => {
    const mode = resolved?.isProduction ? "production" : "development";
    const own = resolved?.environments[environment]?.resolve.conditions ?? [];
    return new Set([
      ...own.map((c) => (c === "development|production" ? mode : c)),
      "import",
    ]);
  };

  return [
    {
      name: "orz",
      api: { orz: options } satisfies OrzApi,
      config({ root = process.cwd() }) {
        merged = mergeContracts(appContracts(root, contracts));
        for (const look of looks) {
          if (!merged.looks.has(look)) this.error(unknownLook(look, merged));
        }
        skinFiles.clear();
        for (const [name, { unstyled, css }] of skins) {
          if (!SKIN_NAME_RE.test(name))
            this.error(
              `orz: skins has a skin named "${name}"; use letters, digits, - and _`,
            );
          for (const look of typeof unstyled === "boolean" ? [] : unstyled)
            if (!merged.looks.has(look))
              this.error(unknownLook(look, merged, `skins.${name}.unstyled`));
          const file = resolve(root, css);
          if (!existsSync(file))
            this.error(`orz: skins.${name}.css: no file at ${css}`);
          for (const path of new Set([file, realpathSync(file)])) {
            const id = normalizePath(path);
            skinFiles.set(id, [...(skinFiles.get(id) ?? []), name]);
          }
        }
      },
      // Client and server take the same conditions, or the server renders the readable names
      // that hydration finds short.
      configEnvironment(name, config, env) {
        const consumer =
          config.consumer ?? (name === "client" ? "client" : "server");
        const hashed = hashes(env.command);
        const extra = [...looksOff, ...(hashed ? ["orz-hashed"] : [])];
        const out: EnvironmentOptions = {};
        if (extra.length > 0) {
          const defaults =
            consumer === "client" || env.isSsrTargetWebworker
              ? defaultClientConditions
              : defaultServerConditions;
          out.resolve = {
            // Vite appends a returned array to the environment's own; where it has none, the
            // array would stand in for the defaults instead, so they come first.
            conditions: config.resolve?.conditions
              ? extra
              : [...defaults, ...extra],
          };
          // Left external, a package with parts would load in Node under Node's own conditions,
          // without `orz-hashed`.
          if (consumer === "server" && hashed)
            out.resolve.noExternal = [
              /^@orz\//,
              ...contracts.map((each) => each.package),
            ];
        }
        if (env.command === "serve") {
          out.optimizeDeps = {
            rolldownOptions: {
              plugins: [optimizerResolve(conditionsOf(name))],
            },
          };
        }
        return out;
      },
      configResolved(config) {
        resolved = config;
      },
      transformIndexHtml() {
        if (layers === false) return;
        return [
          {
            tag: "style",
            children: layerStatement(layers),
            injectTo: "head-prepend",
          },
        ];
      },
      generateBundle() {
        const { command, consumer } = this.environment.config;
        if (!hashes(command) || consumer !== "client") return;
        const map = Object.fromEntries(
          [...contract().names].sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0,
          ),
        );
        this.emitFile({
          type: "asset",
          fileName: CLASS_MAP,
          source: `${JSON.stringify(map, null, 1)}\n`,
        });
      },
    },
    {
      // No `enforce`: after Tailwind (`pre`) and vite:css have made plain CSS, before
      // vite:css-post names the file by its content, so a hashed stylesheet gets a name of its own.
      name: "orz:css",
      transform: {
        filter: {
          id: {
            include: CSS_LANGS_RE,
            exclude: [COMMONJS_PROXY_RE, SPECIAL_QUERY_RE],
          },
        },
        handler(code, id) {
          const { command, consumer, root } = this.environment.config;
          const pass = cssPass(code, contract(), hashes(command));
          if (pass.problems.length > 0) this.error(pass.problems.join("\n"));
          if (consumer === "client") slotsRead.set(id, pass.slots);
          let out = pass.code;
          if (skins.length > 0) {
            const file = normalizePath(id.split("?")[0] ?? id);
            const look = lookFile(file, contract().lookOwners);
            if (look === null && holdsLooks(code))
              this.error(inOneFile(relative(root, file)));
            const own = skinFiles.get(file);
            const off =
              look === null || look.base ? [] : skinsWithout(look.look, skins);
            if (own !== undefined) {
              if (consumer === "client") skinsLoaded.add(file);
              out = scopeSkin(
                out ?? code,
                own,
                layers === false ? null : layerStatement(layers),
              );
            } else if (off.length > 0) {
              out = gateLook(out ?? code, off);
            }
          }
          return out === null ? null : { code: out, map: null };
        },
      },
    },
    {
      // Whether finding a `card` slot is a mistake turns on whether the app writes that slot itself,
      // which is known once every module is in: so in a build, and not on the dev server, where
      // modules come as a page asks for them.
      name: "orz:slots",
      apply: "build",
      transform: {
        filter: { id: { exclude: CSS_LANGS_RE }, code: OWN_SLOT_RE },
        handler(code) {
          for (const slot of ownSlots(code)) slotsWritten.add(slot);
        },
      },
      buildEnd(error) {
        const { consumer, root } = this.environment.config;
        if (error !== undefined || consumer !== "client") return;
        const problems = new Set<string>();
        for (const [id, reads] of slotsRead)
          for (const { message, selector, finds } of reads)
            if (![...slotsWritten].some(finds))
              problems.add(`${relative(root, id)}: ${selector}\n  ${message}`);
        if (problems.size > 0) this.error([...problems].join("\n"));
      },
    },
    {
      // Inlined into another stylesheet by `@import`, a skin's file is no module, and nothing above
      // sees which of the rules there are its own.
      name: "orz:skins",
      apply: "build",
      buildEnd(error) {
        if (
          error !== undefined ||
          this.environment.config.consumer !== "client"
        )
          return;
        const loaded = new Set(
          [...skinsLoaded].flatMap((file) => skinFiles.get(file) ?? []),
        );
        const problems = skins
          .filter(([name]) => !loaded.has(name))
          .map(([name, { css }]) => notLoaded(name, css));
        if (problems.length > 0) this.error(problems.join("\n"));
      },
    },
  ];
}
