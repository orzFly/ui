// Keeps the narrative in .impeccable/design.json, impeccable's sidecar to DESIGN.md, in
// DESIGN.md's own words: its north star, overview, key characteristics, every named rule, and its
// do's and don'ts, which impeccable's live panel shows beside the tokens. The rest of the sidecar
// (colour and type metadata, shadows, motion, component snippets) is written by hand or by
// impeccable's document run, and DESIGN.md's numbers are held to the code by
// packages/ui/test/design-md.test.ts.
//
//   node scripts/design.ts          rewrite the narrative when stale
//   node scripts/design.ts --check  fail if it is stale
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DESIGN = fileURLToPath(new URL("../DESIGN.md", import.meta.url));
const SIDECAR = fileURLToPath(
  new URL("../.impeccable/design.json", import.meta.url),
);

// The sections that hold named rules, by the section the sidecar files each rule under.
const RULE_SECTIONS: Record<string, string> = {
  Colors: "colors",
  Typography: "typography",
  "Elevation & Depth": "elevation",
};

/** A `## ` section of DESIGN.md's body, up to the next. */
function section(body: string, heading: string): string {
  const start = body.indexOf(`\n## ${heading}\n`);
  if (start < 0) throw new Error(`DESIGN.md has no "## ${heading}"`);
  const from = start + heading.length + 5;
  const end = body.indexOf("\n## ", from);
  return body.slice(from, end < 0 ? undefined : end);
}

const bullets = (text: string) =>
  [...text.matchAll(/^- (.*)$/gm)].map(([, line = ""]) => line);

export interface Narrative {
  northStar: string;
  overview: string;
  keyCharacteristics: string[];
  rules: { name: string; body: string; section: string }[];
  dos: string[];
  donts: string[];
}

/** The sidecar's narrative, as impeccable's document run takes it from DESIGN.md: verbatim. */
export function narrativeOf(design: string): Narrative {
  const body = design.replace(/^---\n[\s\S]*?\n---\n/, "");
  const overview = section(body, "Overview");
  const northStar = /\*\*Creative North Star: "([^"]+)"\*\*/.exec(
    overview,
  )?.[1];
  const [lead = "", characteristics] = overview.split(
    "**Key Characteristics:**",
  );
  if (northStar === undefined || characteristics === undefined) {
    throw new Error(
      "DESIGN.md's Overview needs its Creative North Star and its Key Characteristics",
    );
  }
  const [dos = "", donts] = section(body, "Do's and Don'ts").split(
    "### Don't:",
  );
  if (donts === undefined) {
    throw new Error("DESIGN.md's Do's and Don'ts needs a ### Don't:");
  }
  return {
    northStar,
    overview: lead
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(
        (paragraph) =>
          paragraph !== "" && !paragraph.startsWith("**Creative North Star"),
      )
      .join("\n\n"),
    keyCharacteristics: bullets(characteristics),
    rules: Object.entries(RULE_SECTIONS).flatMap(([heading, tag]) =>
      [
        ...section(body, heading).matchAll(
          /^\*\*(The [^*]+ Rule)\.\*\* (.*)$/gm,
        ),
      ].map(([, name = "", text = ""]) => ({
        name,
        body: text,
        section: tag,
      })),
    ),
    dos: bullets(dos),
    donts: bullets(donts),
  };
}

/** The sidecar with its narrative taken afresh from DESIGN.md, as written to disk. */
export function sidecarText(): string {
  const sidecar = JSON.parse(readFileSync(SIDECAR, "utf8"));
  sidecar.narrative = narrativeOf(readFileSync(DESIGN, "utf8"));
  return `${JSON.stringify(sidecar, null, 2)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const want = sidecarText();
  if (readFileSync(SIDECAR, "utf8") !== want) {
    if (process.argv.includes("--check")) {
      console.error(
        ".impeccable/design.json: its narrative is not DESIGN.md's; run `pnpm fmt`",
      );
      process.exit(1);
    }
    writeFileSync(SIDECAR, want);
  }
}
