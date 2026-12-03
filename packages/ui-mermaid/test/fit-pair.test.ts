import { describe, expect, it } from "vitest";
import { fitPair } from "../src/lib/fit-pair.ts";
import { type DiagramResult, renderDiagram } from "../src/render.ts";

const FONTS = { fontFamily: "sans-serif", fontFamilyMono: "monospace" };

const FLOW_BEFORE = `flowchart LR
  open[Open] --> review{Review}
  review -- approve --> merged[Merged]
  review -- request changes --> open`;

// A node longer: pele's own width table makes it 754px across to the
// other's 576.
const FLOW_AFTER = `flowchart LR
  open[Open] --> review{Review}
  review -- approve --> queue[Merge queue]
  queue --> merged[Merged]
  review -- request changes --> open`;

const across = (result: DiagramResult | undefined) =>
  result?.ok === true && result.width > result.height;
const down = (result: DiagramResult | undefined) =>
  result?.ok === true && result.height > result.width;

describe("fitPair", () => {
  // Runs first: nothing in this file has loaded the engine yet.
  it("answers nothing until the engine is in", () => {
    expect(fitPair(FLOW_BEFORE, FLOW_AFTER, { ...FONTS, maxWidth: 480 })).toBe(
      null,
    );
  });

  it("turns both top to bottom where pele turns both", async () => {
    await renderDiagram(FLOW_BEFORE, FONTS);
    const pair = fitPair(FLOW_BEFORE, FLOW_AFTER, { ...FONTS, maxWidth: 480 });
    expect(down(pair?.before)).toBe(true);
    expect(down(pair?.after)).toBe(true);
  });

  it("turns the version that fits across along with the one that does not", async () => {
    await renderDiagram(FLOW_BEFORE, FONTS);
    // The older one fits 600 across; pele turns only the newer.
    const before = await renderDiagram(FLOW_BEFORE, {
      ...FONTS,
      maxWidth: 600,
    });
    const after = await renderDiagram(FLOW_AFTER, { ...FONTS, maxWidth: 600 });
    expect(across(before)).toBe(true);
    expect(down(after)).toBe(true);

    const pair = fitPair(FLOW_BEFORE, FLOW_AFTER, { ...FONTS, maxWidth: 600 });
    expect(down(pair?.before)).toBe(true);
    expect(down(pair?.after)).toBe(true);
    // The other way round too.
    const reversed = fitPair(FLOW_AFTER, FLOW_BEFORE, {
      ...FONTS,
      maxWidth: 600,
    });
    expect(down(reversed?.before)).toBe(true);
    expect(down(reversed?.after)).toBe(true);
  });

  it("keeps both across where the width is wide enough not to turn either", async () => {
    await renderDiagram(FLOW_BEFORE, FONTS);
    const pair = fitPair(FLOW_BEFORE, FLOW_AFTER, { ...FONTS, maxWidth: 680 });
    expect(across(pair?.before)).toBe(true);
    expect(across(pair?.after)).toBe(true);
  });

  it("keeps both as written where the other's direction cannot be set", async () => {
    // A state diagram holds its direction read-only.
    const state = (extra: string) =>
      `stateDiagram-v2\n  direction LR\n  [*] --> Open\n  Open --> Review\n  Review --> Merged${extra}\n  Merged --> [*]`;
    const short = state("");
    const long = state(
      "\n  Review --> Waiting\n  Waiting --> Rebased\n  Rebased --> Merged",
    );
    await renderDiagram(short, FONTS);
    const width = 520;
    const shortAlone = await renderDiagram(short, {
      ...FONTS,
      maxWidth: width,
    });
    const longAlone = await renderDiagram(long, { ...FONTS, maxWidth: width });
    // The premise: pele turns the longer and leaves the shorter.
    expect(across(shortAlone)).toBe(true);
    expect(down(longAlone)).toBe(true);
    const pair = fitPair(short, long, { ...FONTS, maxWidth: width });
    expect(across(pair?.before)).toBe(true);
    expect(across(pair?.after)).toBe(true);
  });

  it("wraps a sequence diagram, which has no direction to turn, within the width", async () => {
    const sequence = (last: string) =>
      `sequenceDiagram\n  participant browser as Browser\n  participant api as API server\n  participant queue as Job queue\n  browser->>api: POST /builds with the session\n  api->>queue: enqueue the build\n  queue-->>browser: ${last}`;
    await renderDiagram(sequence("queued"), FONTS);
    const pair = fitPair(sequence("queued"), sequence("queued as 42"), {
      ...FONTS,
      maxWidth: 320,
    });
    for (const side of [pair?.before, pair?.after]) {
      expect(side?.ok).toBe(true);
      if (side?.ok) expect(side.width).toBeLessThanOrEqual(320);
    }
  });
});
