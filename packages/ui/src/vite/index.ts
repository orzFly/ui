// @orz/ui's side of an app's Vite build. It runs in Node from the app's config, so it reads the
// contract and the hash directly, never `#names`, whose conditions are the app's to set.
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import {
  defaultClientConditions,
  defaultServerConditions,
  type EnvironmentOptions,
  type Plugin,
  type ResolvedConfig,
  type Rolldown,
} from "vite";
import { LOOKS, type LookName, NAMES, RESERVED_PREFIXES } from "../contract.ts";
import { shortName } from "../names/hash.ts";
import { nameContract } from "./check.ts";
import { cssPass } from "./css-pass.ts";

export interface OrzOptions {
  /** Looks whose default is off, by component module (`"dialog"`); `true` for all. Their base files stay. */
  unstyled?: boolean | LookName[];
  /** Short names in `vite build`. The dev server and tests always keep readable names. */
  hash?: boolean; // default true
  /** The page's layer order, `orz` standing for orz's four layers; `false` injects nothing. */
  layers?: string | false; // default "properties, theme, base, orz, components, utilities"
}

const DEFAULT_LAYERS = "properties, theme, base, orz, components, utilities";
const ORZ_LAYERS = ["orz.tokens", "orz.base", "orz.default", "orz.context"];

/** The statement `layers` injects: `@layer properties, theme, base, orz.tokens, orz.base, orz.default, orz.context, components, utilities;` */
export function layerStatement(layers: string = DEFAULT_LAYERS): string {
  const names = layers
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "")
    .flatMap((name) => (name === "orz" ? ORZ_LAYERS : [name]));
  return `@layer ${names.join(", ")};`;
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

export function orz(options: OrzOptions = {}): Plugin[] {
  const { unstyled = false, hash = true, layers = DEFAULT_LAYERS } = options;
  const contract = nameContract(
    NAMES.map((name) => [name, shortName(name)]),
    RESERVED_PREFIXES,
  );
  const looksOff =
    unstyled === true
      ? ["orz-unstyled"]
      : unstyled === false
        ? []
        : unstyled.map((look) => `orz-unstyled-${look}`);
  const hashes = (command: "build" | "serve") =>
    hash !== false && command === "build";
  let resolved: ResolvedConfig | undefined;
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
      config() {
        if (!Array.isArray(unstyled)) return;
        const looks: readonly string[] = LOOKS;
        for (const look of unstyled) {
          if (!looks.includes(look)) {
            this.error(
              `orz: unknown look "${look}" in unstyled (looks: ${[...looks].sort().join(", ")})`,
            );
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
          // Left external, @orz/* would load in Node under Node's own conditions, without
          // `orz-hashed`.
          if (consumer === "server" && hashed)
            out.resolve.noExternal = [/^@orz\//];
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
          [...contract.names].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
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
        handler(code) {
          const pass = cssPass(
            code,
            contract,
            hashes(this.environment.config.command),
          );
          if (pass.problems.length > 0) this.error(pass.problems.join("\n"));
          return pass.code === null ? null : { code: pass.code, map: null };
        },
      },
    },
  ];
}
