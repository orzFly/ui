import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  colourChanges,
  type DrawnSide,
  MAX_CHANGED,
  surplusLabels,
} from "../src/lib/mermaid-change.ts";
import { parseLoaded, renderDiagram } from "../src/render.ts";

describe("surplusLabels", () => {
  it("marks nothing when both sides hold the same labels", () => {
    expect(surplusLabels(["a", "b"], ["b", "a"])).toEqual({
      before: [false, false],
      after: [false, false],
    });
  });

  it("marks a renamed label on both sides", () => {
    expect(surplusLabels(["approve"], ["accept"])).toEqual({
      before: [true],
      after: [true],
    });
  });

  it("marks only the label the new side added", () => {
    expect(surplusLabels(["a"], ["a", "b"])).toEqual({
      before: [false],
      after: [false, true],
    });
  });

  it("pairs repeated labels one to one", () => {
    expect(surplusLabels(["A", "A"], ["A"])).toEqual({
      before: [false, true],
      after: [false],
    });
  });
});

/**
 * `source` as pele draws it. Under happy-dom pele measures text with its own width table, so a
 * source draws the same each time.
 */
async function drawn(source: string): Promise<DrawnSide> {
  const result = await renderDiagram(source, {
    fontFamily: "sans-serif",
    fontFamilyMono: "monospace",
  });
  if (!result.ok) throw new Error(result.error);
  return { source, svg: result.svg };
}

// happy-dom answers getBBox() with an empty box, so each case installs the
// box it needs, or a getBBox that throws as a browser does on a detached tree.
const proto = SVGGraphicsElement.prototype;
const original = Object.getOwnPropertyDescriptor(proto, "getBBox");

function stubBBox(value: () => unknown) {
  Object.defineProperty(proto, "getBBox", { configurable: true, value });
}

afterEach(() => {
  if (original) Object.defineProperty(proto, "getBBox", original);
});

function parse(markup: string): SVGSVGElement {
  const div = document.createElement("div");
  div.innerHTML = markup;
  const svg = div.querySelector("svg");
  if (svg === null) throw new Error("no svg");
  return svg;
}

const texts = (svg: Element, selector: string) =>
  [...svg.querySelectorAll(selector)].map((el) =>
    el.textContent?.replace(/\s+/g, " ").trim(),
  );
const ids = (svg: Element, selector: string) =>
  [...svg.querySelectorAll(selector)].map((el) => el.getAttribute("data-id"));

const ADDED_LINE = "var(--orz-diff-addition-ink)";
const ADDED_WORDS = "var(--orz-mermaid-added-words)";

const SEQ_OLD = `sequenceDiagram
  participant U as 作者
  participant G as Gerrit
  participant B as bump (ci 建)
  U->>G: patchset N
  G->>B: 触发
  B->>B: nix-check: 每个 profile unchanged
  B-->>G: Verified +1
  alt 通过
    G-->>U: 可以合并
  else 失败
    G-->>U: 修复
  end`;

// B renamed, its self-message rewritten, and a message added.
const SEQ_EDIT = `sequenceDiagram
  participant U as 作者
  participant G as Gerrit
  participant B as bump 作业
  U->>G: patchset N
  G->>B: 触发
  B->>B: nix-check: 每个 profile 都 unchanged?
  B-->>G: Verified +1
  B->>U: 回报 impact 结果
  alt 通过
    G-->>U: 可以合并
  else 失败
    G-->>U: 修复
  end`;

const SEQ_NEW = `sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: GET /cards
  S-->>C: 200
  C->>S: PATCH /cards/1
  S-->>C: 409 Conflict`;

describe("colourChanges: sequence diagrams", () => {
  beforeEach(() => stubBBox(() => ({ x: 10, y: 100, width: 30, height: 20 })));

  it("colours a renamed participant without its messages, and the rewritten and new messages", async () => {
    const out = colourChanges(await drawn(SEQ_OLD), await drawn(SEQ_EDIT));
    const before = parse(out.before);
    const after = parse(out.after);

    // Participant B, renamed: both its boxes and both its names.
    expect(ids(before, "g.pele-actor[data-change]")).toEqual(["B", "B"]);
    expect(texts(before, "g.pele-actor[data-change] text")).toEqual([
      "bump (ci 建)",
      "bump (ci 建)",
    ]);
    expect(texts(after, "g.pele-actor[data-change] text")).toEqual([
      "bump 作业",
      "bump 作业",
    ]);
    for (const el of before.querySelectorAll("[data-change]"))
      expect(el.getAttribute("data-change")).toBe("removed");

    expect(texts(before, "g.pele-edge-label[data-change]")).toEqual([
      "nix-check: 每个 profile unchanged",
    ]);
    expect(texts(after, "g.pele-edge-label[data-change]")).toEqual([
      "nix-check: 每个 profile 都 unchanged?",
      "回报 impact 结果",
    ]);
    // Every other message to or from B kept its text, so none is coloured.
    expect(before.querySelectorAll("g.pele-message[data-change]")).toHaveLength(
      1,
    );
    expect(after.querySelectorAll("g.pele-message[data-change]")).toHaveLength(
      2,
    );

    // A band under each coloured message, first in the translated group and
    // shifted back by its translation to span the whole drawing.
    expect(before.querySelectorAll("[data-band]")).toHaveLength(1);
    expect(after.querySelectorAll("[data-band]")).toHaveLength(2);
    const group = after.querySelector(":scope > g") as SVGGElement;
    const shift = Number(
      /translate\(([-\d.]+)/.exec(group.getAttribute("transform") ?? "")?.[1],
    );
    expect(shift).toBeGreaterThan(0);
    const [, , width] = (after.getAttribute("viewBox") ?? "")
      .split(" ")
      .map(Number);
    const band = group.firstElementChild;
    expect(band?.hasAttribute("data-band")).toBe(true);
    expect(band?.getAttribute("x")).toBe(String(-shift));
    expect(band?.getAttribute("width")).toBe(String(width));
    expect(band?.getAttribute("y")).toBe("95");
    expect(band?.getAttribute("height")).toBe("32");
  });

  it("keys a message's drawing by its model id", async () => {
    const out = colourChanges(await drawn(SEQ_OLD), await drawn(SEQ_EDIT));
    const added = parseLoaded(SEQ_EDIT);
    if (added?.type !== "sequence") throw new Error("not parsed");
    const id = added.messages.find((m) => m.message === "回报 impact 结果")?.id;
    expect(id).toBeDefined();
    expect(ids(parse(out.after), "g.pele-message[data-change]")).toContain(
      `i${id}`,
    );
  });

  it("draws what it marks in a diff's ink, its words semibold and its line heavier", async () => {
    const out = colourChanges(await drawn(SEQ_OLD), await drawn(SEQ_EDIT));
    const after = parse(out.after);
    const text = after.querySelector<SVGElement>(
      "g.pele-edge-label[data-change] text",
    );
    expect(text?.style.getPropertyValue("font-weight")).toBe("600");
    expect(text?.style.getPropertyValue("fill")).toBe(ADDED_WORDS);
    const message = after.querySelector("g.pele-message[data-change]");
    const path = message?.querySelector<SVGElement>(
      ":scope > path:not(.pele-marker)",
    );
    expect(path?.style.getPropertyValue("stroke")).toBe(ADDED_LINE);
    expect(path?.style.getPropertyValue("stroke-width")).toBe("2.5px");
    expect(
      message
        ?.querySelector<SVGElement>(".pele-marker")
        ?.style.getPropertyValue("fill"),
    ).toBe(ADDED_LINE);
    const box = after.querySelector<SVGElement>(
      "g.pele-actor[data-change] > rect",
    );
    expect(box?.style.getPropertyValue("stroke-width")).toBe("2px");
    expect(box?.style.getPropertyValue("stroke")).toBe(ADDED_LINE);
  });

  it("draws a message on a ground the source colours in that ground's own ink", async () => {
    const on = (text: string) =>
      `sequenceDiagram\n  participant A\n  participant B\n  A->>B: same\n  rect rgb(200,220,255)\n    A->>B: ${text}\n  end`;
    const after = parse(
      colourChanges(await drawn(on("ask")), await drawn(on("ask again"))).after,
    );
    const own =
      "color-mix(in oklab, var(--orz-diff-addition) 35%, var(--pele-fg-on-light,#1f1f1f))";
    const paint = (selector: string, name: string) =>
      after.querySelector<SVGElement>(selector)?.style.getPropertyValue(name);
    expect(paint("g.pele-edge-label[data-change] text", "fill")).toBe(own);
    expect(paint("g.pele-message[data-change] > path", "stroke")).toBe(own);
    expect(paint("g.pele-message[data-change] > .pele-marker", "fill")).toBe(
      own,
    );
  });

  it("colours a message whose text stayed but whose receiver changed", async () => {
    const moved = SEQ_EDIT.replace("U->>G: patchset N", "U->>B: patchset N");
    const after = parse(
      colourChanges(await drawn(SEQ_OLD), await drawn(moved)).after,
    );
    expect(texts(after, "g.pele-edge-label[data-change]")).toContain(
      "patchset N",
    );
  });

  it("pairs a message a participant sends itself by both its ends", async () => {
    const self = `sequenceDiagram
  participant A
  participant B
  A->>B: ask
  B->>B: retry
  B-->>A: done`;
    const unchanged = parse(
      colourChanges(await drawn(self), await drawn(`${self}\n  A->>B: thanks`))
        .after,
    );
    expect(texts(unchanged, "g.pele-edge-label[data-change]")).toEqual([
      "thanks",
    ]);
    // Same text, now to A.
    const turned = parse(
      colourChanges(
        await drawn(self),
        await drawn(self.replace("B->>B: retry", "B->>A: retry")),
      ).after,
    );
    expect(texts(turned, "g.pele-edge-label[data-change]")).toEqual(["retry"]);
  });

  it("colours a changed condition", async () => {
    const out = colourChanges(
      await drawn(SEQ_OLD),
      await drawn(SEQ_OLD.replace("alt 通过", "alt 全部通过")),
    );
    expect(
      texts(parse(out.after), "text.pele-frame-label[data-change]"),
    ).toEqual(["[全部通过]"]);
  });

  it("falls back to boxes when the drawing no longer holds a message the model names", async () => {
    const edit = await drawn(SEQ_EDIT);
    const missing = {
      ...edit,
      svg: edit.svg.replace(
        /<g class="pele-edge pele-message" data-id="i0">[\s\S]*?<\/g>/,
        "",
      ),
    };
    expect(missing.svg).not.toBe(edit.svg);
    const after = parse(colourChanges(await drawn(SEQ_OLD), missing).after);
    expect(after.querySelectorAll("[data-band]")).toHaveLength(0);
    expect(after.querySelectorAll("rect[data-change]").length).toBeGreaterThan(
      0,
    );
    expect(after.querySelectorAll("text[data-change]")).toHaveLength(0);
  });

  it("draws a rewrite past the threshold plain", async () => {
    const before = await drawn(SEQ_OLD);
    const after = await drawn(SEQ_NEW);
    expect(colourChanges(before, after)).toEqual({
      before: before.svg,
      after: after.svg,
    });
  });
});

/** A sequence diagram of messages A → B, one per text. */
const sequence = (messages: readonly string[]) =>
  `sequenceDiagram\n  participant A\n  participant B\n${messages
    .map((text) => `  A->>B: ${text}`)
    .join("\n")}`;

describe("colourChanges: the threshold", () => {
  beforeEach(() => stubBBox(() => ({ x: 0, y: 0, width: 1, height: 1 })));

  it("colours exactly half changed, and nothing past it", async () => {
    expect(MAX_CHANGED).toBe(0.5);
    // 12 units, the two participants and four messages a side; 6 unpaired.
    const half = colourChanges(
      await drawn(sequence(["x", "y", "z", "w"])),
      await drawn(sequence(["x", "p", "q", "r"])),
    );
    expect(parse(half.before).querySelectorAll("[data-band]")).toHaveLength(3);
    expect(parse(half.after).querySelectorAll("[data-band]")).toHaveLength(3);
    // 13 units, 7 unpaired.
    const before = await drawn(sequence(["x", "y", "z", "w"]));
    const after = await drawn(sequence(["x", "p", "q", "r", "s"]));
    expect(colourChanges(before, after)).toEqual({
      before: before.svg,
      after: after.svg,
    });
  });

  it("holds for diagrams that fall back to boxes, by label", async () => {
    const klass = (names: readonly string[]) =>
      `classDiagram\n${names.map((n) => `  class ${n}`).join("\n")}`;
    const half = colourChanges(
      await drawn(klass(["Alpha", "Beta"])),
      await drawn(klass(["Alpha", "Gamma"])),
    );
    expect(
      parse(half.before).querySelectorAll("rect[data-change]"),
    ).toHaveLength(1);
    expect(
      parse(half.after).querySelectorAll("rect[data-change]"),
    ).toHaveLength(1);
    const before = await drawn(klass(["Alpha"]));
    const after = await drawn(klass(["Beta", "Gamma"]));
    expect(colourChanges(before, after)).toEqual({
      before: before.svg,
      after: after.svg,
    });
  });

  it("boxes both sides when only one is a type it reads", async () => {
    const before = await drawn(SEQ_OLD);
    const flow = await drawn(FLOW_NEW);
    // Past the threshold either way: the two share no label.
    expect(colourChanges(before, flow)).toEqual({
      before: before.svg,
      after: flow.svg,
    });
    const mixed = colourChanges(
      await drawn(sequence(["Alpha", "Beta"])),
      await drawn(
        "classDiagram\n  class A\n  class B\n  class Alpha\n  class Gamma",
      ),
    );
    const sequenceSide = parse(mixed.before);
    expect(sequenceSide.querySelectorAll("[data-band]")).toHaveLength(0);
    expect(
      sequenceSide.querySelectorAll("rect[data-change]").length,
    ).toBeGreaterThan(0);
  });
});

const FLOW_OLD = `flowchart LR
  pending[待审] -->|approve| ok[通过]
  pending --> cr[改动请求]
  cr --> push[再推]`;

// A node added, with an unlabelled edge in and a labelled edge out.
const FLOW_NEW = `${FLOW_OLD}
  pending --> wd[撤回]
  wd -->|again| push`;

describe("colourChanges: flowcharts", () => {
  beforeEach(() => stubBBox(() => ({ x: 0, y: 0, width: 1, height: 1 })));

  it("colours the added node and both its unlabelled and labelled edges", async () => {
    const out = colourChanges(await drawn(FLOW_OLD), await drawn(FLOW_NEW));
    expect(parse(out.before).querySelectorAll("[data-change]")).toHaveLength(0);
    const after = parse(out.after);
    expect(ids(after, "g.pele-node[data-change]")).toEqual(["wd"]);
    expect(ids(after, "g.pele-edge[data-change]")).toEqual([
      "L_pending_wd_0",
      "L_wd_push_0",
    ]);
    expect(texts(after, "g.pele-edge-label[data-change]")).toEqual(["again"]);
    for (const el of after.querySelectorAll("[data-change]"))
      expect(el.getAttribute("data-change")).toBe("added");

    const shape = after.querySelector<SVGElement>(
      "g.pele-node[data-change] > rect",
    );
    expect(shape?.style.getPropertyValue("stroke")).toBe(ADDED_LINE);
    expect(shape?.style.getPropertyValue("stroke-width")).toBe("2px");
    const label = after.querySelector<SVGElement>(
      "g.pele-node[data-change] text",
    );
    expect(label?.style.getPropertyValue("font-weight")).toBe("600");
    expect(label?.style.getPropertyValue("fill")).toBe(ADDED_WORDS);
    const edge = after.querySelector<SVGElement>(
      'g.pele-edge[data-id="L_pending_wd_0"] > path:not(.pele-marker)',
    );
    expect(edge?.style.getPropertyValue("stroke-width")).toBe("2.5px");
  });

  it("pairs edges by the ends the model names, ids with underscores and all", async () => {
    const rename = (source: string) => source.replaceAll("cr", "c_r");
    const out = colourChanges(
      await drawn(rename(FLOW_OLD)),
      await drawn(rename(FLOW_NEW)),
    );
    const after = parse(out.after);
    expect(ids(after, "g.pele-edge[data-change]")).toEqual([
      "L_pending_wd_0",
      "L_wd_push_0",
    ]);
  });

  it("colours only the edge whose label changed", async () => {
    const out = colourChanges(
      await drawn(FLOW_OLD),
      await drawn(FLOW_OLD.replace("|approve|", "|accept|")),
    );
    const after = parse(out.after);
    expect(ids(after, "g.pele-edge[data-change]")).toEqual(["L_pending_ok_0"]);
    expect(texts(after, "g.pele-edge-label[data-change]")).toEqual(["accept"]);
    expect(after.querySelectorAll("g.pele-node[data-change]")).toHaveLength(0);
  });

  it("falls back to boxes when two edges share an id", async () => {
    // L_a_b_c_0 both: a_b → c, and a → b_c.
    const clash = `flowchart LR
  a_b[AB] --> c[C]
  a[A] --> b_c[BC]
  c --> d[D]`;
    const out = colourChanges(
      await drawn(clash),
      await drawn(clash.replace("[D]", "[E]")),
    );
    const after = parse(out.after);
    expect(after.querySelectorAll("g.pele-edge[data-change]")).toHaveLength(0);
    expect(after.querySelectorAll("rect[data-change]")).toHaveLength(1);
  });
});

describe("colourChanges: boxes", () => {
  it("boxes only the unpaired labels, a node's label on its node", async () => {
    stubBBox(() => ({ x: 10, y: 20, width: 30, height: 40 }));
    const state = (to: string, edge: string) =>
      `stateDiagram-v2\n  Idle --> ${to}: ${edge}\n  Idle --> Done: same`;
    const out = colourChanges(
      await drawn(state("Old", "go")),
      await drawn(state("New", "went")),
    );
    const before = parse(out.before);
    const after = parse(out.after);

    // Between a node's shape and its words, which the tint would dull.
    const node = before.querySelector('g.pele-node[data-id="Old"]');
    expect([...(node?.children ?? [])].map((el) => el.localName)).toEqual([
      "rect",
      "rect",
      "text",
    ]);
    const box = node?.querySelector(":scope > rect[data-change]");
    expect(box?.getAttribute("data-change")).toBe("removed");
    expect(box?.nextElementSibling?.textContent).toBe("Old");
    expect(box?.getAttribute("x")).toBe("8");
    expect(
      after
        .querySelector('g.pele-node[data-id="New"] > rect[data-change]')
        ?.getAttribute("data-change"),
    ).toBe("added");

    // The edge's label boxed over its backdrop, outside any node.
    const edge = [
      ...after.querySelectorAll<SVGElement>("rect[data-change]"),
    ].find((rect) => rect.closest("g.pele-node") === null);
    expect(edge?.nextElementSibling?.textContent).toBe("went");
    expect(edge?.getAttribute("x")).toBe("7");
    expect(edge?.style.getPropertyValue("stroke")).toBe(ADDED_LINE);
    const words = edge?.nextElementSibling as SVGElement | undefined;
    expect(words?.style.getPropertyValue("fill")).toBe(ADDED_WORDS);

    expect(before.querySelectorAll("[data-change]")).toHaveLength(2);
    expect(after.querySelectorAll("[data-change]")).toHaveLength(2);
  });

  it("lays a plate under words cut out of a chart's colour, and an event's", async () => {
    stubBBox(() => ({ x: 0, y: 0, width: 1, height: 1 }));
    const timeline = (year: string, event: string) =>
      `timeline\n  2025 : Tokens\n  ${year} : Skins : ${event}`;
    const out = colourChanges(
      await drawn(timeline("2026", "Charts")),
      await drawn(timeline("2027", "Mail")),
    );
    const after = parse(out.after);
    const boxes = [...after.querySelectorAll<SVGElement>("rect[data-change]")];
    expect(boxes.map((box) => box.nextElementSibling?.textContent)).toEqual([
      "2027",
      "Mail",
    ]);
    for (const box of boxes) {
      expect(box.style.getPropertyValue("fill")).toBe(
        "color-mix(in oklab, var(--orz-diff-addition) 18%, var(--orz-background))",
      );
      const words = box.nextElementSibling as SVGElement;
      expect(words.style.getPropertyValue("fill")).toBe(ADDED_WORDS);
    }
  });

  const PLATE =
    "color-mix(in oklab, var(--orz-diff-addition) 18%, var(--orz-background))";
  const boxesOf = async (before: string, after: string) => {
    const out = colourChanges(await drawn(before), await drawn(after));
    return [
      ...parse(out.after).querySelectorAll<SVGElement>("rect[data-change]"),
    ];
  };

  // On a tint alone the colours behind came through it, and the words fell to 2.4:1 (UI-693).
  it.each([
    [
      "a sankey's links",
      (name: string) => `sankey-beta\n\nAds,${name},9\nAds,Mail,5\nMail,Free,4`,
      "Paid 9",
    ],
    [
      "a venn diagram's sets",
      (name: string) =>
        `venn-beta\n set A["Code"]\n set B["Docs"]\n union A,B["${name}"]`,
      "Paid",
    ],
    [
      "a gantt's task under way",
      (name: string) =>
        `gantt\n dateFormat YYYY-MM-DD\n ${name} :active, 2026-01-01, 9d\n Same :2026-01-02, 9d`,
      "Paid",
    ],
  ])("lays a plate under words on %s", async (_, source, says) => {
    stubBBox(() => ({ x: 0, y: 0, width: 1, height: 1 }));
    const boxes = await boxesOf(source("Free2"), source("Paid"));
    expect(boxes.map((box) => box.nextElementSibling?.textContent)).toEqual([
      says,
    ]);
    const [box] = boxes as [SVGElement];
    expect(box.style.getPropertyValue("fill")).toBe(PLATE);
    const words = box.nextElementSibling as SVGElement;
    // A sankey's number has a colour of its own, which was left grey.
    for (const el of [words, ...words.querySelectorAll<SVGElement>("[fill]")])
      expect(el.style.getPropertyValue("fill")).toBe(ADDED_WORDS);
  });

  it("leaves the diagram's colours to come through the box elsewhere", async () => {
    stubBBox(() => ({ x: 0, y: 0, width: 1, height: 1 }));
    const quadrant = (name: string) =>
      `quadrantChart\n quadrant-1 ${name}\n quadrant-2 Later\n Point: [0.3, 0.6]`;
    const [box] = await boxesOf(quadrant("Now"), quadrant("Soon"));
    expect(box?.style.getPropertyValue("fill")).toContain("transparent");
  });

  // The two lines of a leaf are closer than a box is tall: one round the number hid half the name.
  it("puts one box round both lines of a treemap's leaf", async () => {
    stubBBox(function (this: Element) {
      return this.classList.contains("pele-value")
        ? { x: 12, y: 30, width: 6, height: 10 }
        : { x: 5, y: 10, width: 20, height: 18 };
    });
    const treemap = (name: string, size: number) =>
      `treemap-beta\n"Code"\n  "${name}": ${size}\n  "Docs": 9\n"Mail"\n  "Inbox": 5`;
    for (const after of [treemap("Repos", 24), treemap("Forks", 14)]) {
      const boxes = (await boxesOf(treemap("Repos", 14), after)).filter(
        (box) => box.closest(".pele-leaf") !== null,
      );
      expect(boxes).toHaveLength(1);
      const [box] = boxes as [SVGElement];
      expect(
        ["x", "y", "width", "height"].map((name) => box.getAttribute(name)),
      ).toEqual(["2", "7", "26", "36"]);
      expect(box.style.getPropertyValue("fill")).toBe(PLATE);
      const words = [
        ...(box.parentElement?.querySelectorAll<SVGElement>("text") ?? []),
      ];
      expect(words).toHaveLength(2);
      for (const each of words) {
        expect(each.style.getPropertyValue("fill")).toBe(ADDED_WORDS);
        expect(
          box.compareDocumentPosition(each) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      }
    }
  });

  // They were picked for the ground the source gives them, which a plate would hide.
  it("lays no plate under words the source coloured", async () => {
    stubBBox(() => ({ x: 0, y: 0, width: 1, height: 1 }));
    const venn = (name: string) =>
      `venn-beta\n set A["Code"]\n set B["Docs"]\n union A,B["${name}"]\n style A,B fill:#ffee00,color:#111111`;
    const [box] = await boxesOf(venn("Demos"), venn("Samples"));
    expect(box?.style.getPropertyValue("fill")).toContain("transparent");
    const words = box?.nextElementSibling as SVGElement;
    expect(words.style.getPropertyValue("fill")).toBe("#111111");
  });

  it("leaves words the source coloured as they are", async () => {
    stubBBox(() => ({ x: 0, y: 0, width: 1, height: 1 }));
    const styled = (name: string) =>
      `stateDiagram-v2\n  classDef hot fill:#123,color:#fff\n  Idle --> ${name}\n  class ${name} hot`;
    const out = colourChanges(
      await drawn(`${styled("Old")}\n  Idle --> Done`),
      await drawn(`${styled("New")}\n  Idle --> Done`),
    );
    const text = parse(out.after).querySelector<SVGElement>(
      'g.pele-node[data-id="New"] text',
    );
    expect(text?.style.getPropertyValue("fill")).toBe("#fff");
  });

  it("leaves both renders alone when nothing can be measured", async () => {
    stubBBox(() => {
      throw new TypeError("getBBox is not a function");
    });
    for (const [before, after] of [
      [
        await drawn("stateDiagram-v2\n  A --> B\n  A --> C"),
        await drawn("stateDiagram-v2\n  A --> B\n  A --> D"),
      ],
      [await drawn(SEQ_OLD), await drawn(SEQ_EDIT)],
    ] as const)
      expect(colourChanges(before, after)).toEqual({
        before: before.svg,
        after: after.svg,
      });
  });

  it("takes its measuring host down again", async () => {
    stubBBox(() => ({ x: 0, y: 0, width: 1, height: 1 }));
    const before = await drawn(SEQ_OLD);
    const after = await drawn(SEQ_EDIT);
    const childCount = document.body.childElementCount;
    colourChanges(before, after);
    expect(document.body.childElementCount).toBe(childCount);
  });
});
