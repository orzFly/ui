import { fileTypeIcon } from "@orz/ui/lib/file-tree";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  type ComparePair,
  fileIcon,
  iconFor,
  iconForLang,
} from "../../src/attachment/index.ts";

/**
 * Name, declared type, and the icon the table owes it. The audio and video
 * glyphs are `file-headphone` and `file-play` in lucide's current naming;
 * `FileAudio` and `FileVideo` are aliases of them.
 */
const FILES = [
  ["shot.png", "image/png", "lucide-image"],
  ["logo.svg", "", "lucide-image"],
  ["demo.html", "text/html", "lucide-app-window"],
  ["notes.txt", "text/plain", "lucide-file-text"],
  ["README", "text/plain", "lucide-file-text"],
  ["runbook.md", "text/markdown", "lucide-file-text"],
  ["runbook.md", "", "lucide-file-text"],
  ["sales.csv", "text/csv", "lucide-file-text"],
  ["sales.tsv", "", "lucide-file-text"],
  // TypeScript source, not MPEG transport stream. `FileCode2` is lucide's
  // `file-code-corner` under its old name.
  ["index.ts", "application/octet-stream", "lucide-file-code-corner"],
  ["ci.yaml", "application/yaml", "lucide-file-code-corner"],
  ["main.py", "text/plain", "lucide-file-code-corner"],
  ["fix.patch", "text/x-patch", "lucide-file-diff"],
  ["fix.diff", "application/octet-stream", "lucide-file-diff"],
  ["flow.mmd", "", "lucide-workflow"],
  ["flow.mermaid", "text/plain", "lucide-workflow"],
  ["build.log", "text/plain", "lucide-file-terminal"],
  ["build.log", "", "lucide-file-terminal"],
  ["capture", "text/x-ansi", "lucide-file-terminal"],
  ["session.ansi", "", "lucide-file-terminal"],
  ["flags.json", "application/json", "lucide-file-braces"],
  ["schema", "application/ld+json", "lucide-file-braces"],
  ["config.jsonc", "", "lucide-file-braces"],
  ["events.ndjson", "application/x-ndjson", "lucide-file-braces"],
  ["bundle.zip", "application/zip", "lucide-file-archive"],
  ["take.mp3", "audio/mpeg", "lucide-file-headphone"],
  ["clip.mp4", "video/mp4", "lucide-file-play"],
  ["session.cast", "application/x-asciicast", "lucide-file-play"],
  ["demo.cast", "", "lucide-file-play"],
  ["series.eml", "application/octet-stream", "lucide-mail"],
  ["forwarded", "message/rfc822", "lucide-mail"],
  ["paper.pdf", "application/pdf", "lucide-file"],
  ["blob.bin", "application/octet-stream", "lucide-file"],
] as const;

/**
 * lucide writes the icon's identity into a class of its own. Read it off
 * `classList` rather than the joined string: `lucide-file-archive` contains
 * `lucide-file`, so a substring test would accept the fallback icon.
 */
const identityOf = (icon: Element | null) =>
  [...(icon?.classList ?? [])].find(
    (c) => c.startsWith("lucide-") && c !== "lucide-icon",
  ) ?? null;

const drawn = (Icon: ReturnType<typeof fileIcon>) => {
  const { container, unmount } = render(<Icon />);
  const identity = identityOf(container.querySelector("svg"));
  unmount();
  return identity;
};

describe("fileIcon", () => {
  it.each(FILES)("draws %s (%s) as %s", (name, mime, identity) => {
    expect(drawn(fileIcon({ name, mime }))).toBe(identity);
  });

  it("lets a declared type outrank the name", () => {
    expect(
      drawn(fileIcon({ name: "notes.json", mime: "application/pdf" })),
    ).toBe("lucide-file");
    expect(drawn(fileIcon({ name: "build.log", mime: "text/x-python" }))).toBe(
      "lucide-file-code-corner",
    );
  });
});

/** A fence's tag, and the icon the table owes the text it holds. */
const TAGS = [
  ["ts", "lucide-file-code-corner"],
  ["yaml", "lucide-file-code-corner"],
  // A tag no extension spells is code too.
  ["typescript", "lucide-file-code-corner"],
  // An image's tag shows its source.
  ["svg", "lucide-file-code-corner"],
  ["diff", "lucide-file-diff"],
  ["patch", "lucide-file-diff"],
  ["mermaid", "lucide-workflow"],
  ["log", "lucide-file-terminal"],
  ["ansi", "lucide-file-terminal"],
  ["json", "lucide-file-braces"],
  ["JSONC", "lucide-file-braces"],
  ["md", "lucide-file-text"],
  ["markdown", "lucide-file-text"],
  ["text", "lucide-file-text"],
  ["csv", "lucide-file-text"],
  ["html", "lucide-app-window"],
] as const;

describe("iconForLang", () => {
  it.each(TAGS)("draws text tagged %s as %s", (lang, identity) => {
    expect(drawn(iconForLang(lang))).toBe(identity);
  });

  it("draws untagged text as plain text, which its header names it", () => {
    expect(drawn(iconForLang(undefined))).toBe("lucide-file-text");
    expect(drawn(iconForLang(""))).toBe("lucide-file-text");
  });

  it("agrees with fileIcon on a file of the tag's extension", () => {
    // No file is named `.typescript` or `.text`, and an `.svg` file is an image.
    const own = new Set(["typescript", "svg", "text"]);
    for (const [lang] of TAGS) {
      if (own.has(lang)) continue;
      expect(iconForLang(lang)).toBe(fileIcon({ name: `x.${lang}` }));
    }
  });
});

const side = (over: Partial<ComparePair["after"]>): ComparePair["after"] => ({
  label: "v",
  size: { width: 1, height: 1 },
  ...over,
});

describe("iconFor", () => {
  it("draws a file by its kind", () => {
    expect(drawn(iconFor({ file: { name: "fix.patch", mime: "" } }))).toBe(
      "lucide-file-diff",
    );
  });

  it("draws text by its tag, never as an image", () => {
    expect(drawn(iconFor({ inline: { lang: "diff" } }))).toBe(
      "lucide-file-diff",
    );
    expect(drawn(iconFor({ inline: { lang: "mermaid" } }))).toBe(
      "lucide-workflow",
    );
    expect(drawn(iconFor({ inline: {} }))).toBe("lucide-file-text");
  });

  it("draws untagged text by its title's extension", () => {
    expect(drawn(iconFor({ inline: { title: "runbook.md" } }))).toBe(
      "lucide-file-text",
    );
    expect(drawn(iconFor({ inline: { lang: "ts", title: "x.md" } }))).toBe(
      "lucide-file-code-corner",
    );
  });

  it("draws a comparison by its newer side's file, or its source's tag", () => {
    const files: ComparePair = {
      before: side({ file: { kind: "file", name: "a.png" } }),
      after: side({ file: { kind: "file", name: "b.png" } }),
    };
    expect(drawn(iconFor({ pair: files }))).toBe("lucide-image");
    const drawings: ComparePair = {
      before: side({ source: { kind: "inline", text: "a", lang: "mermaid" } }),
      after: side({ source: { kind: "inline", text: "b", lang: "mermaid" } }),
    };
    expect(drawn(iconFor({ pair: drawings }))).toBe("lucide-workflow");
    expect(
      drawn(iconFor({ pair: { before: side({}), after: side({}) } })),
    ).toBe("lucide-image");
  });
});

/**
 * `@orz/ui`'s file tree keeps its own copy of these kinds' names, since it
 * cannot import this package; on the kinds both tables know, a file wears one
 * icon in a tree and in an attachment list.
 */
const SHARED = [
  "shot.png",
  "photo.JPEG",
  "logo.svg",
  "demo.html",
  "page.htm",
  "fix.patch",
  "fix.diff",
  "bundle.zip",
  "backup.tar.gz",
  "take.mp3",
  "tone.ogg",
  "clip.webm",
  "clip.mp4",
  "series.eml",
  "flags.json",
  "events.ndjson",
] as const;

describe("fileIcon and the file tree's fileTypeIcon", () => {
  it.each(SHARED)("agree on %s", (name) => {
    expect(fileTypeIcon(name)).toBe(fileIcon({ name, mime: "" }));
  });
});
