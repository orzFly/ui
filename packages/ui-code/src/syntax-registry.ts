import {
  type SyntaxInk,
  settledSyntax,
  type TextMateTheme,
} from "@orz/ui/theme";

type Pierre = typeof import("@pierre/diffs");
type Loader = () => Promise<TextMateTheme>;

// pierre logs an error on a second registration of one name, so a theme is
// registered once per page; and it is only ever imported through
// loadPierre(), so no value import of it enters the app chunk (T-24).
const registered = new Set<string>();
const pending = new Map<string, (module: Pierre) => Loader>();
let pierre: Pierre | undefined;
let loading: Promise<void> | undefined;

function register(
  module: Pierre,
  name: string,
  loader: (module: Pierre) => Loader,
) {
  registered.add(name);
  module.registerCustomTheme(name, loader(module));
}

function ensure(name: string, loader: (module: Pierre) => Loader): string {
  if (registered.has(name)) return name;
  if (pierre) register(pierre, name, loader);
  else pending.set(name, loader);
  return name;
}

/**
 * Makes a palette's own syntax theme known to pierre under its name, now when
 * pierre is loaded, or else as soon as `loadPierre` loads it.
 */
export function ensureSyntaxTheme(theme: TextMateTheme): string {
  return ensure(theme.name, () => () => Promise.resolve(theme));
}

/**
 * The same for a theme of pierre's collection, its colours stepped to read on
 * a palette's blocks: registered under a name of its own, one per theme and
 * grounds, and fetched only when pierre asks for it.
 */
export function ensureHeldTheme(name: string, ink: SyntaxInk): string {
  if (ink.grounds === "") return name;
  const held = `orz-${name}-on-${ink.grounds}`;
  return ensure(held, (module) => async () => {
    const theme = await module.resolveTheme(name, "shiki-wasm");
    if (!("textmate" in theme) || theme.textmate === undefined)
      throw new Error(`"${name}" is no TextMate theme`);
    // As shiki has read it, which it reads again as it is.
    return settledSyntax(theme.textmate, ink, held) as unknown as TextMateTheme;
  });
}

/** Whether `loadPierre` has finished, so a theme picked now is registered at once. */
export function pierreLoaded(): boolean {
  return pierre !== undefined;
}

/** Loads pierre once and registers every theme picked before it arrived. */
export function loadPierre(): Promise<void> {
  loading ??= import("@pierre/diffs").then((module) => {
    pierre = module;
    for (const [name, loader] of pending) register(module, name, loader);
    pending.clear();
  });
  return loading;
}
