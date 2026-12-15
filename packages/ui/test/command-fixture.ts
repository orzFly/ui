import {
  type CommandDef,
  createCommandRegistry,
  type ValueProviders,
} from "@orz/query";

/** What the fixture's commands compile to: a change to the page's look. */
export type LookCommand =
  | { kind: "theme"; theme: string }
  | { kind: "mode"; mode: string }
  | { kind: "note"; text: string };

/**
 * A page's look as commands: two that take an argument, a named one and an
 * enum, both found by a value, a third that takes free text, and two that
 * take none. `/theme current` compiles to nothing, as a command that would
 * change nothing does.
 */
export const LOOK_COMMANDS: readonly CommandDef<LookCommand>[] = [
  {
    name: "theme",
    detail: "Current",
    args: [{ name: "theme", value: { kind: "named", source: "theme" } }],
    foundByValue: true,
    summarize: ([theme]) => `theme ${theme}`,
    compile: ([theme]) =>
      theme === "current" ? null : { kind: "theme", theme: String(theme) },
    invalidReason: ([theme]) => `Theme is already ${theme}.`,
  },
  {
    name: "mode",
    detail: "Auto",
    args: [
      {
        name: "mode",
        value: { kind: "enum", values: ["auto", "light", "dark"] },
      },
    ],
    foundByValue: true,
    summarize: ([mode]) => `mode ${mode}`,
    compile: ([mode]) => ({ kind: "mode", mode: String(mode) }),
  },
  {
    name: "note",
    detail: "",
    args: [
      { name: "text", value: { kind: "free", source: "note" }, rest: true },
    ],
    summarize: () => "note",
    compile: ([text]) => ({ kind: "note", text: String(text) }),
  },
  {
    name: "dark",
    detail: "Dark mode",
    args: [],
    summarize: () => "dark",
    compile: () => ({ kind: "mode", mode: "dark" }),
  },
  {
    name: "light",
    detail: "Light mode",
    args: [],
    summarize: () => "light",
    compile: () => ({ kind: "mode", mode: "light" }),
  },
];

export const LOOK = createCommandRegistry(LOOK_COMMANDS);

export const LOOK_PROVIDERS: ValueProviders = {
  theme: {
    options: [
      { value: "current", hint: "Current" },
      { value: "dracula", hint: "Dracula" },
      { value: "nord", hint: "Nord" },
      { value: "tokyo-night", hint: "Tokyo Night" },
    ],
  },
};
