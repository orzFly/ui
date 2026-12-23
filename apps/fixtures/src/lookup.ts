import type { ContentSource } from "@orz/ui-content";
import type { FileResolver } from "@orz/ui-markdown";
import { useEffect, useState } from "react";
import appendixText from "./attachment/appendix.md?raw";
import { FILES, hydratedResolver } from "./files.ts";

/**
 * How long the lookup takes: past the half second a placeholder waits before it fades in, so the
 * wait is there to see.
 */
export const LOOKUP_MS = 1200;

/** What an address says before the lookup answers: which file and which kind, nothing more. */
type Address = { name: string; as: "file" | "deleted" | "missing" };

function addressOf(href: string): Address | null {
  const match = /^files\/(?:(deleted|missing)\/)?([^/]+)$/.exec(href);
  if (match === null) return null;
  const [, as = "file", name = ""] = match;
  return { name, as: as as Address["as"] };
}

/**
 * `files/<name>`, `files/deleted/<name>` and `files/missing/<name>` to a file known by its name
 * and address alone, with no size; anything else to null.
 */
export function resolveAddress(href: string): ContentSource | null {
  const address = addressOf(href);
  if (address === null) return null;
  return { kind: "file", name: address.name, url: `#${address.name}` };
}

/**
 * A lookup that answers `LOOKUP_MS` after the component asking mounts: the file under
 * `files/<name>`, the same file deleted under `files/deleted/<name>`, and no file under
 * `files/missing/<name>` or for a name it does not hold. A hook, as an app's query is.
 */
export function useSlowLookup(
  href: string,
  source: ContentSource,
): ContentSource | null | undefined {
  const [answered, setAnswered] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setAnswered(true), LOOKUP_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!answered) return undefined;
  return answerTo(href, source, FILES[addressOf(href)?.name ?? ""]);
}

/** What the lookup says of an address whose name is `file`'s, or no file's. */
function answerTo(
  href: string,
  source: ContentSource,
  file: ContentSource | undefined,
): ContentSource | null {
  const address = addressOf(href);
  if (address === null) return source;
  if (file?.kind !== "file" || address.as === "missing") return null;
  return address.as === "deleted" ? { ...file, deleted: true } : file;
}

const served = hydratedResolver(
  {
    ...FILES,
    "appendix.md": { ...FILES["appendix.md"], text: appendixText },
  } as typeof FILES,
  (href) => addressOf(href)?.name,
);

/** The same answers with no wait, for a page that opens on them, one rendered on a server too. */
function useKnownLookup(
  href: string,
  source: ContentSource,
): ContentSource | null {
  const known = served.resolve(href) ?? undefined;
  const file = served.useSource?.(href, known ?? source);
  return answerTo(href, source, known && (file ?? undefined));
}

/** `SLOW_LOOKUP`'s resolver, its answers there from the first frame. */
export const KNOWN_LOOKUP: FileResolver = {
  resolve: resolveAddress,
  useSource: useKnownLookup,
};

/** One resolver for the three file plugins, its lookup slow enough to watch. */
export const SLOW_LOOKUP: FileResolver = {
  resolve: resolveAddress,
  useSource: useSlowLookup,
};

/** The same, for an app whose addresses say how large a picture is, so its place is held at once. */
export const SIZED_LOOKUP: FileResolver = {
  resolve: (href) => {
    const source = resolveAddress(href);
    return source?.kind === "file"
      ? { ...source, dimensions: FILES[source.name]?.dimensions }
      : source;
  },
  useSource: useSlowLookup,
};
