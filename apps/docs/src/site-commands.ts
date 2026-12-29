import {
  type ArgValue,
  type CommandDef,
  type CommandRegistry,
  createCommandRegistry,
  type ValueOption,
  type ValueProviders,
} from "@orz/query";
import type { Theme, ThemeMode, ThemePref } from "@orz/ui/theme";
import type { Sizes } from "./site-sizes.ts";

/** What a command the header's box runs changes: one of the site's looks. */
export type SiteCommand =
  | { kind: "theme"; theme: string }
  | { kind: "mode"; mode: Mode }
  | { kind: "sizes"; sizes: Sizes };

/** A mode as the theme menu names it: Auto is the store's `system`. */
type Mode = "auto" | "light" | "dark";

/**
 * How the site looks now, and the ways to change it: the theme store's, as
 * `useTheme` gives them, and the site's sizes.
 */
export interface SiteState {
  pref: ThemePref;
  /** Every UI theme offered, custom ones first. */
  themes: readonly Theme[];
  sizes: Sizes;
  setPref(next: ThemePref): void;
  setSizes(sizes: Sizes): void;
}

const MODES: readonly Mode[] = ["auto", "light", "dark"];
const MODE_NAME: Record<Mode, string> = {
  auto: "Auto",
  light: "Light",
  dark: "Dark",
};
const SIZES: readonly Sizes[] = ["auto", "pointer", "touch"];
const SIZES_NAME: Record<Sizes, string> = {
  auto: "Auto",
  pointer: "Pointer",
  touch: "Touch",
};

const modeOf = (mode: ThemeMode | undefined): Mode =>
  mode === undefined || mode === "system" ? "auto" : mode;

const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const themeOf = (state: SiteState, id: string): Theme | undefined =>
  state.themes.find((theme) => sameId(theme.id, id));

/** The theme the committed pick shows. */
const currentTheme = (state: SiteState): Theme | undefined =>
  state.pref.ui === undefined ? undefined : themeOf(state, state.pref.ui.theme);

/** The mode the site shows: a theme with one side shows that side, whatever mode was asked for. */
function shownMode(state: SiteState): Mode {
  const theme = currentTheme(state);
  if (theme !== undefined && !theme.dark) return "light";
  if (theme !== undefined && !theme.light) return "dark";
  return modeOf(state.pref.ui?.mode);
}

/**
 * Why `command` would change nothing, or would draw nothing, said as a
 * sentence; null when it changes something.
 */
function refusal(command: SiteCommand, state: SiteState): string | null {
  switch (command.kind) {
    case "theme": {
      const theme = themeOf(state, command.theme);
      if (theme === undefined) return null;
      return sameId(state.pref.ui?.theme ?? "", theme.id)
        ? `Theme is already ${theme.label}.`
        : null;
    }
    case "mode": {
      const theme = currentTheme(state);
      const lacking =
        command.mode === "auto"
          ? theme?.dark === undefined
            ? "dark"
            : theme?.light === undefined
              ? "light"
              : null
          : theme?.[command.mode] === undefined
            ? command.mode
            : null;
      if (theme !== undefined && lacking !== null) {
        return `${theme.label} has no ${lacking} palette.`;
      }
      return shownMode(state) === command.mode
        ? `Mode is already ${MODE_NAME[command.mode]}.`
        : null;
    }
    case "sizes":
      return command.sizes === state.sizes
        ? `Sizes are already ${SIZES_NAME[command.sizes]}.`
        : null;
  }
}

/** A command that takes one value: compiled, refused when it would change nothing. */
function oneValue(
  state: SiteState,
  def: Omit<CommandDef<SiteCommand>, "compile" | "invalidReason">,
  build: (value: string) => SiteCommand,
): CommandDef<SiteCommand> {
  const of = (args: readonly ArgValue[]) => build(String(args[0] ?? ""));
  return {
    ...def,
    compile: (args) => {
      const command = of(args);
      return refusal(command, state) === null ? command : null;
    },
    invalidReason: (args) =>
      refusal(of(args), state) ?? `/${def.name} changes nothing here.`,
  };
}

/** A command that takes nothing, standing for one value of another. */
function shorthand(
  state: SiteState,
  name: string,
  detail: string,
  command: SiteCommand,
): CommandDef<SiteCommand> {
  return {
    name,
    detail,
    args: [],
    summarize: () => detail,
    compile: () => (refusal(command, state) === null ? command : null),
    invalidReason: () =>
      refusal(command, state) ?? `/${name} changes nothing here.`,
  };
}

/** What a command does, in a few words: the row a typed word finds, and the toast's subject. */
function nameOf(command: SiteCommand, state: SiteState): string {
  switch (command.kind) {
    case "theme":
      return themeOf(state, command.theme)?.label ?? command.theme;
    case "mode":
      return MODE_NAME[command.mode];
    case "sizes":
      return SIZES_NAME[command.sizes];
  }
}

const NOUN: Record<SiteCommand["kind"], string> = {
  theme: "theme",
  mode: "mode",
  sizes: "sizes",
};

/**
 * The commands the header's box runs, against how the site looks now: each
 * says its current value, and one that would change nothing compiles to
 * nothing, saying why. The three that take a value come first.
 */
export function siteCommands(state: SiteState): CommandRegistry<SiteCommand> {
  const summary = (command: SiteCommand) =>
    `${nameOf(command, state)} ${NOUN[command.kind]}`;
  const theme = (value: string): SiteCommand => ({
    kind: "theme",
    theme: themeOf(state, value)?.id ?? value,
  });
  const mode = (value: string): SiteCommand => ({
    kind: "mode",
    mode: value.toLowerCase() as Mode,
  });
  const sizes = (value: string): SiteCommand => ({
    kind: "sizes",
    sizes: value.toLowerCase() as Sizes,
  });
  const commands: CommandDef<SiteCommand>[] = [
    oneValue(
      state,
      {
        name: "theme",
        detail: currentTheme(state)?.label ?? "",
        args: [{ name: "theme", value: { kind: "named", source: "theme" } }],
        foundByValue: true,
        summarize: ([value]) => summary(theme(String(value))),
      },
      theme,
    ),
    oneValue(
      state,
      {
        name: "mode",
        detail: MODE_NAME[shownMode(state)],
        args: [{ name: "mode", value: { kind: "enum", values: MODES } }],
        foundByValue: true,
        summarize: ([value]) => summary(mode(String(value))),
      },
      mode,
    ),
    oneValue(
      state,
      {
        name: "sizes",
        detail: SIZES_NAME[state.sizes],
        args: [{ name: "sizes", value: { kind: "enum", values: SIZES } }],
        foundByValue: true,
        summarize: ([value]) => summary(sizes(String(value))),
      },
      sizes,
    ),
    shorthand(state, "light", "Light mode", { kind: "mode", mode: "light" }),
    shorthand(state, "dark", "Dark mode", { kind: "mode", mode: "dark" }),
    shorthand(state, "touch", "Touch sizes", { kind: "sizes", sizes: "touch" }),
    shorthand(state, "pointer", "Pointer sizes", {
      kind: "sizes",
      sizes: "pointer",
    }),
  ];
  return createCommandRegistry(commands);
}

/** A name worth showing beside its id: not the id again in other letters. */
const hintFor = (id: string, label: string): string | undefined =>
  sameId(id, label) ? undefined : label;

/** The values `/theme` takes. */
export function siteProviders(state: SiteState): ValueProviders {
  const options: ValueOption[] = state.themes.map((theme) => {
    const name = hintFor(theme.id, theme.label);
    return { value: theme.id, ...(name === undefined ? {} : { hint: name }) };
  });
  return { theme: { options } };
}

/**
 * Whether `option`, a value of `command`'s argument, is what the site has
 * now: the value row that ends in a check.
 */
export function isCurrent(
  command: string,
  value: string,
  state: SiteState,
): boolean {
  switch (command) {
    case "theme": {
      const theme = themeOf(state, value);
      return (
        theme !== undefined && sameId(state.pref.ui?.theme ?? "", theme.id)
      );
    }
    case "mode":
      return value === shownMode(state);
    case "sizes":
      return value === state.sizes;
    default:
      return false;
  }
}

/**
 * Runs `command` and returns its undo, which writes back what it changed,
 * whatever has changed since: the theme store's pref, or the sizes.
 */
export function runSiteCommand(
  command: SiteCommand,
  state: SiteState,
): () => void {
  if (command.kind === "sizes") {
    const before = state.sizes;
    state.setSizes(command.sizes);
    return () => state.setSizes(before);
  }
  const before = state.pref;
  const undo = () => state.setPref(before);
  const pick = state.pref.ui ?? { theme: "", mode: "system" as ThemeMode };
  switch (command.kind) {
    case "mode":
      state.setPref({
        ...state.pref,
        ui: {
          ...pick,
          mode: command.mode === "auto" ? "system" : command.mode,
        },
      });
      return undo;
    case "theme": {
      const theme = themeOf(state, command.theme);
      if (theme === undefined) return () => {};
      // A theme with one side shows that side; the mode stays for the next theme.
      state.setPref({
        ...state.pref,
        ui: {
          theme: theme.id,
          mode: pick.mode,
          ...(pick.amoled ? { amoled: true } : {}),
        },
      });
      return undo;
    }
  }
}

/** The toast's words for a command that ran: `Theme: Dracula`. */
export function summaryOf(command: SiteCommand, state: SiteState): string {
  const noun = NOUN[command.kind];
  return `${noun[0]?.toUpperCase()}${noun.slice(1)}: ${nameOf(command, state)}`;
}

/**
 * The examples an empty box offers, each turned to the one that would
 * change something now. A theme already worn turns to the default; touch
 * sizes already
 * forced turn back to Auto, and on a device whose pointer is coarse
 * already (`coarse`), `/touch` would change nothing and is left out. The
 * last finds a demo, which shows `in:`.
 */
export function siteExamples(
  state: SiteState,
  coarse: boolean,
): { line: string; hint: string }[] {
  const examples: { line: string; hint: string }[] = [];
  const dracula = themeOf(state, "dracula");
  const wearing = dracula !== undefined && isCurrent("theme", "dracula", state);
  const theme = wearing ? themeOf(state, "default") : dracula;
  if (theme !== undefined) {
    examples.push({ line: `/theme ${theme.id}`, hint: `${theme.label} theme` });
  }
  if (state.sizes === "touch") {
    examples.push({ line: "/sizes auto", hint: "Auto sizes" });
  } else if (!(state.sizes === "auto" && coarse)) {
    examples.push({ line: "/touch", hint: "Touch sizes" });
  }
  examples.push({ line: "in:demos mail", hint: "Mail demo" });
  return examples;
}
