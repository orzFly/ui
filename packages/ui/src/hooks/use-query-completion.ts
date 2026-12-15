import {
  argumentRows,
  type CommandRegistry,
  type CompiledQuerySchema,
  type CompletionRow,
  commandCompletionSlot,
  commandRows,
  commandsForWord,
  filterArgumentOptions,
  filterOptions,
  keyRows,
  mergeOptions,
  parseQuery,
  providerOf,
  type QueryPart,
  queryCompletionSlot,
  type RecognizedLine,
  recognizeCommandLine,
  type SourceResult,
  slotValues,
  type ValueOption,
  type ValueProvider,
  type ValueProviders,
  valueRows,
  type WordCommand,
} from "@orz/query";
import { useEffect, useMemo, useRef, useState } from "react";

/** Quiet time before a `search` provider is asked, so typing is not a request per key. */
const FETCH_DELAY = 150;

/** What to ask a `search` provider for, when the slot needs one. */
type Wanted = { cacheKey: string; source: string; typed: string } | null;

/** The word the caret stands in or at the end of; none after a space. */
function wordAt(value: string, caret: number): string {
  const before = /\S*$/.exec(value.slice(0, caret))?.[0] ?? "";
  if (before === "") return "";
  return before + (/^\S*/.exec(value.slice(caret))?.[0] ?? "");
}

/**
 * The completions for the caret in a query: keys while a word is typed,
 * values after a known key's colon.
 *
 * Snapshot providers answer at once. A `search` provider is asked for the
 * typed prefix after 150 ms of quiet; a newer prefix aborts the request in
 * flight, and answers are kept per source and prefix for the life of the
 * component, so backspacing over a prefix asks nothing again. A rejected
 * search leaves only the values the schema itself knows: the box has to keep
 * working without completions, and nothing about it is the reader's to fix.
 *
 * Given `commands`, a value that starts with a slash is a command line: its
 * completions are the commands' names, then an argument's values, fetched
 * as a qualifier's are, and never the schema's keys; `command` is the line's
 * verdict. Below the names, `wordCommands` are the commands the word after
 * the slash finds by a value (`/drac` → `/theme dracula`). Any other value
 * is a query, and `wordCommands` are the commands the word at the caret
 * names (`commandsForWord`). Neither is compiled yet.
 *
 * With `enabled: false` nothing is offered and nothing is fetched; `parts`
 * are still parsed, since the highlighting needs them either way, and so is
 * `command`, which Enter reads with the panel closed.
 */
export function useQueryCompletion<C = never>({
  schema,
  value,
  caret,
  providers,
  enabled = true,
  commands,
}: {
  schema: CompiledQuerySchema;
  value: string;
  caret: number;
  providers: ValueProviders;
  enabled?: boolean;
  /** Reads a value that starts with a slash as a command line. */
  commands?: CommandRegistry<C>;
}): {
  parts: QueryPart[];
  completions: SourceResult<CompletionRow>[];
  /** The value as a command line, or null where it is none. */
  command: RecognizedLine<C> | null;
  /**
   * The commands the word at the caret names (`commandsForWord`), not yet
   * compiled: outside a command line, all it finds; after the slash, all but
   * the names, which the command rows already offer.
   */
  wordCommands: WordCommand<C>[];
  loading: boolean;
} {
  const parts = useMemo(() => parseQuery(schema, value), [schema, value]);
  const registry = value.startsWith("/") ? commands : undefined;
  const slot = useMemo(() => {
    if (!enabled) return null;
    if (registry !== undefined) {
      return commandCompletionSlot(registry, value.slice(0, caret));
    }
    return queryCompletionSlot(schema, parts, value, caret);
  }, [enabled, registry, schema, parts, value, caret]);

  const cache = useRef(new Map<string, readonly ValueOption[]>());
  const [failed, setFailed] = useState<string | null>(null);
  const [, setAnswered] = useState(0);

  let provider: ValueProvider | undefined;
  let wanted: Wanted = null;
  if (slot?.kind === "value" || slot?.kind === "argument") {
    provider = providerOf(slot.spec, providers);
    const source = slot.spec.kind === "enum" ? undefined : slot.spec.source;
    if (
      provider !== undefined &&
      "search" in provider &&
      source !== undefined
    ) {
      wanted = {
        cacheKey: `${source}\u0000${slot.typed}`,
        source,
        typed: slot.typed,
      };
    }
  }

  // The effect reads the provider through a ref: an app that rebuilds its
  // providers object on every render would otherwise restart the quiet
  // period on every render and never get to ask.
  const latest = useRef(providers);
  latest.current = providers;
  const cacheKey = wanted?.cacheKey;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `cacheKey` stands for `wanted`, which is rebuilt every render
  useEffect(() => {
    if (wanted === null || cache.current.has(wanted.cacheKey)) return;
    const { cacheKey: key, source, typed } = wanted;
    // Asking again, so the old failure no longer speaks for this prefix.
    setFailed((f) => (f === key ? null : f));
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const current = latest.current[source];
      if (current === undefined || !("search" in current)) return;
      current.search(typed, controller.signal).then(
        (answer) => {
          if (controller.signal.aborted) return;
          cache.current.set(key, answer);
          setAnswered((n) => n + 1);
        },
        () => {
          if (controller.signal.aborted) return;
          setFailed(key);
        },
      );
    }, FETCH_DELAY);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cacheKey]);

  const completions: SourceResult<CompletionRow>[] = [];
  let loading = false;
  if (slot?.kind === "command" && registry !== undefined) {
    completions.push(commandRows(registry, value, slot));
  } else if (slot?.kind === "key") {
    completions.push(keyRows(schema, value, slot));
  } else if (slot?.kind === "value" || slot?.kind === "argument") {
    // A qualifier's value and a command's argument differ only in how the
    // options are narrowed and how a value is spelled into the line.
    const narrow =
      slot.kind === "value" ? filterOptions : filterArgumentOptions;
    const rowsOf = (options: readonly ValueOption[]) =>
      slot.kind === "value"
        ? valueRows(schema, value, slot, options)
        : argumentRows(value, slot, options);
    const options = slotValues(slot, provider);
    if (options !== "fetch") {
      completions.push(rowsOf(narrow(options, slot.typed)));
    } else {
      // The schema's own values (an enum's set, the specials) need no
      // request, so they are offered first and at once; the provider's
      // answer follows as it was given, already matched to the prefix,
      // and takes the place of a value of the schema's it restates.
      const builtins = slotValues(slot);
      const known = builtins === "fetch" ? [] : builtins;
      const fetched =
        wanted === null ? undefined : cache.current.get(wanted.cacheKey);
      loading = fetched === undefined && failed !== wanted?.cacheKey;
      completions.push(
        rowsOf(mergeOptions(narrow(known, slot.typed), fetched ?? [])),
      );
    }
  }

  const command =
    registry === undefined
      ? null
      : recognizeCommandLine(value, registry, providers);
  const word =
    !enabled || commands === undefined
      ? ""
      : registry === undefined
        ? wordAt(value, caret)
        : slot?.kind === "command"
          ? slot.typed
          : "";
  const found =
    word === "" || commands === undefined
      ? []
      : commandsForWord(commands, word, providers);
  const wordCommands =
    registry === undefined ? found : found.filter((c) => c.found !== "name");
  return { parts, completions, command, wordCommands, loading };
}
