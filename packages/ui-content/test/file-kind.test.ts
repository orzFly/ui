import { describe, expect, it } from "vitest";
import {
  formatSize,
  isArchiveFile,
  isAudioFile,
  isHtmlFile,
  isImageFile,
  isJsonFile,
  isLogFile,
  isMailFile,
  isMarkdownFile,
  isMermaidFile,
  isPatchFile,
  isPdfFile,
  isProseFile,
  isTextEmbed,
  isTextFile,
  isTomlFile,
  isVideoFile,
  isYamlFile,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  TEXT_PREVIEW_MAX_BYTES,
  textPreviewGate,
} from "../src/index.ts";

const file = (name: string, mime: string) => ({ name, mime });

describe("isImageFile", () => {
  it("trusts an image/* content type", () => {
    expect(isImageFile(file("shot.png", "image/png"))).toBe(true);
    expect(isImageFile(file("weird.bin", "image/webp"))).toBe(true);
  });

  it("falls back to the filename for typeless uploads", () => {
    expect(isImageFile(file("shot.png", "application/octet-stream"))).toBe(
      true,
    );
    expect(isImageFile(file("shot.JPG", ""))).toBe(true);
    expect(isImageFile({ name: "shot.png" })).toBe(true);
  });

  it("never previews non-images", () => {
    expect(isImageFile(file("notes.txt", "text/plain"))).toBe(false);
    expect(isImageFile(file("archive.zip", "application/octet-stream"))).toBe(
      false,
    );
    // a real (non-generic) content type wins over the extension
    expect(isImageFile(file("fake.png", "text/plain"))).toBe(false);
  });
});

describe("isTextFile", () => {
  it("trusts text/* and text-shaped application types", () => {
    expect(isTextFile(file("notes.txt", "text/plain"))).toBe(true);
    expect(isTextFile(file("report.md", "text/markdown"))).toBe(true);
    expect(isTextFile(file("data.json", "application/json"))).toBe(true);
  });

  it("falls back to the filename for generic types (CLI code uploads)", () => {
    expect(isTextFile(file("main.rs", "application/octet-stream"))).toBe(true);
    expect(isTextFile(file("build.log", ""))).toBe(true);
    expect(isTextFile(file("archive.zip", "application/octet-stream"))).toBe(
      false,
    );
  });

  it("does not let the extension override a real binary type", () => {
    expect(isTextFile(file("fake.txt", "application/zip"))).toBe(false);
  });
});

describe("isTextEmbed", () => {
  it("embeds text files, and leaves images to the image renderer", () => {
    expect(isTextEmbed({ name: "notes.md" })).toBe(true);
    // An svg is both; the image wins.
    expect(isTextEmbed({ name: "logo.svg" })).toBe(false);
    expect(isTextEmbed({ name: "shot.png" })).toBe(false);
  });
});

describe("isMarkdownFile", () => {
  it("matches by content type or extension", () => {
    expect(isMarkdownFile(file("report.md", ""))).toBe(true);
    expect(isMarkdownFile(file("REPORT.MARKDOWN", "text/plain"))).toBe(true);
    expect(isMarkdownFile(file("notes", "text/markdown"))).toBe(true);
    expect(isMarkdownFile(file("notes", "text/x-markdown"))).toBe(true);
    expect(isMarkdownFile(file("notes.txt", "text/plain"))).toBe(false);
  });

  it("does not let the extension override any other declared type (UI-298)", () => {
    expect(isMarkdownFile(file("notes.md", "application/pdf"))).toBe(false);
    expect(isMarkdownFile(file("page.md", "text/html"))).toBe(false);
    expect(isMarkdownFile(file("notes.md", "application/octet-stream"))).toBe(
      true,
    );
  });
});

describe("isPatchFile", () => {
  it("trusts the declared diff types, whatever the name", () => {
    expect(isPatchFile(file("fix", "text/x-patch"))).toBe(true);
    expect(isPatchFile(file("fix.txt", "text/x-diff"))).toBe(true);
  });

  it("falls back to .patch/.diff only for generic types", () => {
    expect(isPatchFile(file("fix.patch", "application/octet-stream"))).toBe(
      true,
    );
    expect(isPatchFile(file("FIX.DIFF", ""))).toBe(true);
    // A declared type outranks the name, as it does for every other kind.
    expect(isPatchFile(file("fix.patch", "text/plain"))).toBe(false);
    expect(isPatchFile(file("diff.txt", ""))).toBe(false);
  });
});

describe("isHtmlFile", () => {
  it("matches by content type or extension", () => {
    expect(isHtmlFile(file("demo.html", "text/html"))).toBe(true);
    expect(isHtmlFile(file("page", "application/xhtml+xml"))).toBe(true);
    expect(isHtmlFile(file("demo.htm", "application/octet-stream"))).toBe(true);
    // A real non-HTML type wins over the extension.
    expect(isHtmlFile(file("fake.html", "application/zip"))).toBe(false);
  });
});

describe("isPdfFile", () => {
  it("trusts a declared application/pdf", () => {
    expect(isPdfFile(file("paper.pdf", "application/pdf"))).toBe(true);
    expect(isPdfFile(file("paper", "application/pdf"))).toBe(true);
  });

  it("falls back to the filename for generic types", () => {
    expect(isPdfFile(file("paper.pdf", "application/octet-stream"))).toBe(true);
    expect(isPdfFile(file("PAPER.PDF", ""))).toBe(true);
  });

  it("does not let the extension override a declared type", () => {
    expect(isPdfFile(file("paper.pdf", "text/plain"))).toBe(false);
  });
});

describe("isMailFile", () => {
  it("trusts message/rfc822", () => {
    expect(isMailFile(file("forwarded", "message/rfc822"))).toBe(true);
  });

  it("falls back to the filename for generic types", () => {
    expect(isMailFile(file("series.eml", "application/octet-stream"))).toBe(
      true,
    );
    expect(isMailFile(file("SERIES.EML", ""))).toBe(true);
  });

  it("does not let the extension override a declared type", () => {
    expect(isMailFile(file("series.eml", "text/plain"))).toBe(false);
  });

  it("is neither text nor an image", () => {
    const eml = file("series.eml", "application/octet-stream");
    expect(isTextFile(eml)).toBe(false);
    expect(isImageFile(eml)).toBe(false);
    expect(isTextFile(file("forwarded", "message/rfc822"))).toBe(false);
  });
});

describe("isArchiveFile / isAudioFile / isVideoFile (T-401)", () => {
  it("trusts a declared archive, audio or video type", () => {
    expect(isArchiveFile(file("bundle.zip", "application/zip"))).toBe(true);
    expect(isArchiveFile(file("src.tgz", "application/gzip"))).toBe(true);
    expect(isArchiveFile(file("old.rar", "application/vnd.rar"))).toBe(true);
    expect(isAudioFile(file("take.m4a", "audio/mp4"))).toBe(true);
    expect(isVideoFile(file("clip.mp4", "video/mp4"))).toBe(true);
  });

  it("falls back to the filename for generic types (CLI uploads)", () => {
    expect(isArchiveFile(file("bundle.zip", "application/octet-stream"))).toBe(
      true,
    );
    expect(isArchiveFile(file("dump.7z", ""))).toBe(true);
    expect(isAudioFile(file("take.flac", "application/octet-stream"))).toBe(
      true,
    );
    expect(isVideoFile(file("clip.mp4", "application/octet-stream"))).toBe(
      true,
    );
    expect(isVideoFile(file("CLIP.MOV", ""))).toBe(true);
  });

  it("does not let the extension override a declared type", () => {
    // Same file, mislabelled: every predicate defers, and the declared
    // type is what decides — the gate the extension tables sit behind.
    const mislabelled = file("clip.mp4", "text/plain");
    expect(isVideoFile(mislabelled)).toBe(false);
    expect(isAudioFile(mislabelled)).toBe(false);
    expect(isArchiveFile(mislabelled)).toBe(false);
    expect(isTextFile(mislabelled)).toBe(true);
    expect(isArchiveFile(file("fake.zip", "text/plain"))).toBe(false);
  });

  it("leaves the files the older tiers already claimed alone", () => {
    for (const f of [
      file("shot.png", "image/png"),
      file("demo.html", "text/html"),
      file("main.rs", "application/octet-stream"),
      file("notes.md", ""),
      // TypeScript source, not MPEG transport stream.
      file("index.ts", "application/octet-stream"),
    ]) {
      expect(isArchiveFile(f)).toBe(false);
      expect(isAudioFile(f)).toBe(false);
      expect(isVideoFile(f)).toBe(false);
    }
    expect(isImageFile(file("shot.png", "image/png"))).toBe(true);
    expect(isHtmlFile(file("demo.html", "text/html"))).toBe(true);
    expect(isTextFile(file("index.ts", "application/octet-stream"))).toBe(true);
  });
});

describe("isLogFile", () => {
  it("trusts a log's or captured output's declared type", () => {
    expect(isLogFile(file("run", "text/x-log"))).toBe(true);
    expect(isLogFile(file("capture", "text/x-ansi"))).toBe(true);
  });

  it("reads the name when the type is generic or plain text", () => {
    expect(isLogFile(file("build.log", ""))).toBe(true);
    expect(isLogFile(file("build.LOG", "text/plain"))).toBe(true);
    expect(isLogFile(file("session.ansi", "application/octet-stream"))).toBe(
      true,
    );
    expect(isLogFile(file("build.log", "application/pdf"))).toBe(false);
    expect(isLogFile(file("notes.txt", "text/plain"))).toBe(false);
  });
});

describe("isMermaidFile", () => {
  it("reads the name when the type is generic or plain text", () => {
    expect(isMermaidFile(file("flow.mmd", ""))).toBe(true);
    expect(isMermaidFile(file("flow.mermaid", "text/plain"))).toBe(true);
    expect(isMermaidFile(file("flow.mmd", "image/png"))).toBe(false);
    expect(isMermaidFile(file("flow.md", ""))).toBe(false);
  });
});

describe("isJsonFile", () => {
  it("trusts JSON's declared types, a +json one included", () => {
    expect(isJsonFile(file("data", "application/json"))).toBe(true);
    expect(isJsonFile(file("doc", "application/ld+json"))).toBe(true);
    expect(isJsonFile(file("feed", "application/x-ndjson"))).toBe(true);
    expect(isJsonFile(file("app", "application/manifest+json"))).toBe(true);
  });

  it("reads the name, any dialect, when the type is generic or plain text", () => {
    for (const name of ["a.json", "a.jsonc", "a.json5", "a.jsonl", "a.ndjson"])
      expect(isJsonFile(file(name, ""))).toBe(true);
    expect(isJsonFile(file("a.json", "text/plain"))).toBe(true);
    expect(isJsonFile(file("a.json", "application/pdf"))).toBe(false);
  });
});

describe("isJsonFile and its dialects", () => {
  it("trusts JSON5's declared type", () => {
    expect(isJsonFile(file("request", "application/json5"))).toBe(true);
  });
});

describe("isYamlFile", () => {
  it("trusts YAML's declared types, a +yaml one included", () => {
    for (const mime of [
      "application/yaml",
      "application/x-yaml",
      "text/yaml",
      "text/x-yaml",
      "application/vnd.oai.openapi+yaml",
    ])
      expect(isYamlFile(file("spec", mime))).toBe(true);
  });

  it("reads the name when the type is generic or plain text", () => {
    for (const name of ["ci.yaml", "CI.YML"])
      expect(isYamlFile(file(name, ""))).toBe(true);
    expect(isYamlFile(file("ci.yml", "text/plain"))).toBe(true);
    expect(isYamlFile(file("ci.yaml", "application/pdf"))).toBe(false);
    expect(isYamlFile(file("ci.yamlx", ""))).toBe(false);
  });
});

describe("isTomlFile", () => {
  it("trusts TOML's declared types", () => {
    for (const mime of [
      "application/toml",
      "application/x-toml",
      "text/x-toml",
    ])
      expect(isTomlFile(file("config", mime))).toBe(true);
  });

  it("reads the name, and the lock files written in TOML, when the type is generic or plain text", () => {
    for (const name of [
      "a.toml",
      "B.TOML",
      "Cargo.lock",
      "crates/x/Cargo.lock",
      "poetry.lock",
      "uv.lock",
      "Pipfile",
    ])
      expect(isTomlFile(file(name, ""))).toBe(true);
    expect(isTomlFile(file("Cargo.lock", "text/plain"))).toBe(true);
    for (const name of ["yarn.lock", "Pipfile.lock", "a.tomlx"])
      expect(isTomlFile(file(name, ""))).toBe(false);
    expect(isTomlFile(file("a.toml", "application/pdf"))).toBe(false);
  });
});

describe("structured text", () => {
  // What uploaders and servers declare for data written as text.
  const TYPES = [
    "application/json",
    "application/json5",
    "application/jsonl",
    "application/x-ndjson",
    "application/ld+json",
    "application/vnd.api+json",
    "application/geo+json",
    "application/manifest+json",
    "application/yaml",
    "application/x-yaml",
    "text/yaml",
    "application/vnd.oai.openapi+yaml",
    "application/toml",
    "application/x-toml",
    "text/x-toml",
    "application/xml",
    "text/xml",
    "application/atom+xml",
    "application/rss+xml",
    "application/xhtml+xml",
    "text/html",
    "text/markdown",
    "text/x-patch",
    "text/x-log",
  ];

  it.each(TYPES)("is text when declared %s", (mime) => {
    expect(isTextFile(file("payload", mime))).toBe(true);
    expect(isTextEmbed(file("payload", mime))).toBe(true);
  });

  it("is text wherever a kind takes the type, so no kind is drawn that a card or the code view refuses", () => {
    const kinds = {
      isJsonFile,
      isYamlFile,
      isTomlFile,
      isHtmlFile,
      isMarkdownFile,
      isPatchFile,
      isLogFile,
    };
    const strays = TYPES.flatMap((mime) =>
      Object.entries(kinds)
        .filter(([, is]) => is(file("", mime)) && !isTextFile(file("", mime)))
        .map(([name]) => `${name} ${mime}`),
    );
    expect(strays).toEqual([]);
  });

  it("is text for a lock file named in TOML with no type", () => {
    expect(isTextFile(file("Pipfile", ""))).toBe(true);
    expect(isTextFile(file("Makefile.bin", ""))).toBe(false);
  });

  it("leaves a +xml image an image, and suffixes outside application/ alone", () => {
    expect(isImageFile(file("logo", "image/svg+xml"))).toBe(true);
    expect(isTextEmbed(file("logo", "image/svg+xml"))).toBe(false);
    expect(isTextFile(file("logo", "image/svg+xml"))).toBe(false);
    expect(isTextFile(file("book", "application/epub+zip"))).toBe(false);
  });
});

describe("isProseFile", () => {
  it("trusts prose's and tables' declared types", () => {
    expect(isProseFile(file("report", "text/markdown"))).toBe(true);
    expect(isProseFile(file("sales", "text/csv"))).toBe(true);
    expect(isProseFile(file("sales", "text/tab-separated-values"))).toBe(true);
  });

  it("reads the name when the type is generic or plain text", () => {
    for (const name of ["a.txt", "a.md", "a.markdown", "a.csv", "a.tsv"])
      expect(isProseFile(file(name, ""))).toBe(true);
    expect(isProseFile(file("a.md", "application/pdf"))).toBe(false);
  });

  it("takes plain text as prose unless its name says otherwise", () => {
    expect(isProseFile(file("README", "text/plain"))).toBe(true);
    expect(isProseFile(file("main.py", "text/plain"))).toBe(false);
    expect(isProseFile(file("build.log", "text/plain"))).toBe(false);
    // With no type, a name no table knows says nothing.
    expect(isProseFile(file("README", ""))).toBe(false);
  });

  it("leaves code alone", () => {
    expect(isProseFile(file("index.ts", ""))).toBe(false);
    expect(isProseFile(file("ci.yaml", "application/yaml"))).toBe(false);
  });
});

describe("formatSize", () => {
  it("prints bytes, then one decimal below ten units, then whole units", () => {
    expect(formatSize(512)).toBe("512 B");
    expect(formatSize(1536)).toBe("1.5 KB");
    expect(formatSize(20 * 1024)).toBe("20 KB");
    expect(formatSize(3 * 1024 * 1024)).toBe("3.0 MB");
    expect(formatSize(5 * 1024 ** 4)).toBe("5120 GB");
  });
});

describe("declared types", () => {
  it("are read without parameters and case", () => {
    expect(isHtmlFile(file("page", "Text/HTML; charset=utf-8"))).toBe(true);
    expect(isMarkdownFile(file("notes", "text/markdown; charset=utf-8"))).toBe(
      true,
    );
    expect(isImageFile(file("shot", "IMAGE/PNG"))).toBe(true);
    expect(isTextFile(file("data", "application/json; charset=utf-8"))).toBe(
      true,
    );
    // Still generic once its parameters are gone.
    expect(isImageFile(file("shot.png", "application/octet-stream; x=1"))).toBe(
      true,
    );
  });
});

describe("textPreviewGate", () => {
  const gate = (name: string, mime: string, size: number) =>
    textPreviewGate({ name, mime, size });

  it("previews up to the limit, asks past it", () => {
    expect(gate("edge.log", "text/plain", TEXT_PREVIEW_MAX_BYTES)).toBe("auto");
    expect(gate("huge.log", "text/plain", TEXT_PREVIEW_MAX_BYTES + 1)).toBe(
      "ask",
    );
    expect(gate("notes.md", "text/markdown", TEXT_PREVIEW_MAX_BYTES + 1)).toBe(
      "ask",
    );
  });

  it("never previews past the hard limit", () => {
    expect(gate("edge.log", "text/plain", TEXT_PREVIEW_HARD_MAX_BYTES)).toBe(
      "ask",
    );
    expect(
      gate("huge.log", "text/plain", TEXT_PREVIEW_HARD_MAX_BYTES + 1),
    ).toBe("refuse");
    expect(
      gate("huge.patch", "text/x-patch", TEXT_PREVIEW_HARD_MAX_BYTES + 1),
    ).toBe("refuse");
  });

  it("lets a patch through without asking, up to the hard limit", () => {
    expect(gate("big.patch", "text/x-patch", TEXT_PREVIEW_HARD_MAX_BYTES)).toBe(
      "auto",
    );
    expect(
      gate("big.diff", "application/octet-stream", TEXT_PREVIEW_MAX_BYTES + 1),
    ).toBe("auto");
  });

  // patchContent refuses such a file, so it is drawn as plain text, which asks.
  it("asks for a .patch declared as plain text past the limit", () => {
    expect(gate("fix.patch", "text/plain", TEXT_PREVIEW_MAX_BYTES + 1)).toBe(
      "ask",
    );
  });

  it("takes its limits from the caller", () => {
    const limits = { max: 10, hardMax: 20 };
    expect(textPreviewGate({ name: "a.txt", size: 10 }, limits)).toBe("auto");
    expect(textPreviewGate({ name: "a.txt", size: 11 }, limits)).toBe("ask");
    expect(textPreviewGate({ name: "a.txt", size: 21 }, limits)).toBe("refuse");
  });
});
