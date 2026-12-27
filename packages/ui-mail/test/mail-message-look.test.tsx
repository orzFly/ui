// What MailMessage's look draws, read from its CSS (part-css.ts), on its own and as a card in a
// markdown document stands it in one, whose rules reach every tag that leaves something to them.
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  partCascaded,
  partDeclaration,
  partDeclarations,
  partPx,
  readLooks,
} from "../../ui/test/part-css.ts";
import { MailMessage } from "../src/index.ts";
import { type cls, sel } from "../src/names.ts";

readLooks(["@orz/ui-markdown"]);

type Part = Parameters<typeof cls>[0];

afterEach(() => document.body.replaceChildren());

const mail = (...lines: string[]) => lines.join("\r\n");
const FULL = mail(
  "From: alice <noreply@example.com>",
  "To: newcomer@example.com",
  "Subject: Retry once",
  "Date: Tue, 20 Oct 2026 16:04:00 +0000",
  "Message-ID: <cover.1@example.com>",
  "Content-Type: text/plain; charset=utf-8",
  "",
  "See https://example.com/series.",
  "> quoted",
);
const HTML = mail(
  "From: noreply@example.com",
  "Content-Type: text/html; charset=utf-8",
  "",
  '<p>x<img src="https://example.com/pixel.gif"></p>',
);
const FLOWED = mail(
  "From: noreply@example.com",
  "Content-Type: text/plain; charset=utf-8; format=flowed",
  "",
  "A line of words.",
);
const EMPTY = mail("From: noreply@example.com", "", "");
const NONE = "not a message at all";

/** The part a message draws, once it has, where `document` stands it in a markdown document. */
async function drawn(raw: string, part: Part, document = false) {
  const { container } = render(
    <div className={document ? "orz-markdown" : undefined}>
      <MailMessage raw={raw} />
    </div>,
  );
  await expect.poll(() => container.querySelector(sel(part))).not.toBeNull();
  return container.querySelector(sel(part)) as Element;
}

/** What a document's rules set for a paragraph, a heading and a link. */
const REACHED = [
  ...["top", "right", "bottom", "left"].flatMap((side) => [
    `margin-${side}`,
    `padding-${side}`,
  ]),
  "border-bottom-width",
  "font-size",
  "font-weight",
  "line-height",
  "color",
  "text-decoration-line",
  "text-underline-offset",
];

describe("in a markdown document", () => {
  it.each([
    [FULL, "orz-mail-message-subject"],
    [FULL, "orz-mail-message-link"],
    [HTML, "orz-mail-message-remote-note"],
    [EMPTY, "orz-mail-message-no-text"],
    [NONE, "orz-mail-message-error-title"],
    [NONE, "orz-mail-message-error-detail"],
  ] as const)("draws as it does out of one: %#, %s", async (raw, part) => {
    const values = (el: Element) =>
      Object.fromEntries(
        [...partDeclarations(el, REACHED)].map(([property, { value }]) => [
          property,
          value,
        ]),
      );
    const out = values(await drawn(raw, part));
    expect(Object.keys(out).length).toBeGreaterThan(2);
    expect(values(await drawn(raw, part, true))).toEqual(out);
  });

  // Read apart from the rest: the document sets it as a shorthand, `border-bottom`.
  it("draws no rule under the subject", async () => {
    const subject = await drawn(FULL, "orz-mail-message-subject", true);
    expect(partCascaded(subject, "border-bottom-width")).toBe("0");
  });

  it("draws no arrow after a link in a body, which would part its columns", async () => {
    const link = await drawn(FULL, "orz-mail-message-link", true);
    link.setAttribute("target", "_blank");
    expect(partCascaded(link, "content", { pseudo: "::after" })).toBe("none");
  });
});

describe("a message", () => {
  // By the byline's own width: a reading pane may be a phone's on a wide screen.
  it("puts its date at the end of the sender's line, and under them where the byline is narrow", async () => {
    const date = await drawn(FULL, "orz-mail-message-date");
    const line = date.parentElement as Element;
    const narrow = { container: { "mail-byline": 20 } };
    expect(partCascaded(date, "margin-left")).toBe("auto");
    expect(partCascaded(date, "flex-basis")).toBe("auto");
    expect(partCascaded(line, "flex-wrap")).toBeUndefined();
    expect(partCascaded(date, "flex-basis", narrow)).toBe("100%");
    expect(partCascaded(date, "margin-left", narrow)).toBe("0");
    expect(partCascaded(line, "flex-wrap", narrow)).toBe("wrap");
  });

  it("sets a flowed body as prose in the text's own face, and one as sent in monospace", async () => {
    const flowed = await drawn(FLOWED, "orz-mail-message-flowed");
    expect(partCascaded(flowed, "font-family")).toBeUndefined();
    const sent = await drawn(FULL, "orz-mail-message-plain-text");
    expect(partCascaded(sent, "font-family")).toContain("--orz-font-mono");
  });

  // Counted, the longest line made an auto column of a grid as wide as itself, and the message ran
  // off a phone's screen (UI-630).
  it("asks for no width for the longest line of a body kept as sent", async () => {
    const block = await drawn(FULL, "orz-mail-message-plain");
    expect(partCascaded(block, "display")).toBe("grid");
    expect(partCascaded(block, "grid-template-columns")).toBe(
      "minmax(0, auto)",
    );
  });

  it("cuts a sender and the recipients at the end of their line, its look on or off", async () => {
    for (const part of [
      "orz-mail-message-sender",
      "orz-mail-message-recipients",
    ] as const)
      for (const [property, value] of [
        ["display", "block"],
        ["overflow", "hidden"],
        ["white-space", "nowrap"],
      ] as const)
        expect(
          partDeclaration(await drawn(FULL, part), property),
          `${part} ${property}`,
        ).toMatchObject({ value, layer: "orz.base" });
  });

  it("breaks an id anywhere and an address between its words", async () => {
    await drawn(FULL, "orz-mail-message-header");
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    const id = screen.getByText("<cover.1@example.com>");
    expect(partCascaded(id, "word-break")).toBe("break-all");
    expect(partCascaded(id, "font-family")).toContain("--orz-font-mono");
    const to = screen.getByText("newcomer@example.com", { selector: "dd" });
    expect(partCascaded(to, "overflow-wrap")).toBe("break-word");
    expect(partCascaded(to, "word-break")).toBeUndefined();
  });

  it("lights Details under the pointer and while they are open", async () => {
    await drawn(FULL, "orz-mail-message-header");
    const details = screen.getByRole("button", { name: "Details" });
    expect(partCascaded(details, "color")).toBe("var(--orz-muted-foreground)");
    expect(partCascaded(details, "color", { hover: true })).toBe(
      "var(--orz-foreground)",
    );
    fireEvent.click(details);
    expect(partCascaded(details, "color")).toBe("var(--orz-foreground)");
  });

  it("holds Details off the recipients by more than its focus ring reaches", async () => {
    await drawn(FULL, "orz-mail-message-header");
    const details = screen.getByRole("button", { name: "Details" });
    expect(partCascaded(details, "margin-left")).toBeUndefined();
    const reach =
      partPx(details, "outline-width", { focusVisible: true }) +
      partPx(details, "outline-offset", { focusVisible: true });
    const line = details.parentElement as Element;
    expect(partPx(line, "gap")).toBeGreaterThan(reach);
    // With no one to stand after, it starts the line.
    details.previousElementSibling?.remove();
    expect(partCascaded(details, "margin-left")).not.toBeUndefined();
  });

  it("keeps a body's lines, its scroll and the icon's size with its look off", async () => {
    const text = await drawn(FULL, "orz-mail-message-plain-text");
    expect(partDeclaration(text, "white-space")).toMatchObject({
      value: "pre",
      layer: "orz.base",
    });
    // Its columns too: a diffstat in any other face comes apart.
    for (const property of ["overflow-x", "font-family"])
      expect(partDeclaration(text, property)?.layer, property).toBe("orz.base");
    const icon = await drawn(HTML, "orz-mail-message-remote-icon");
    expect(partDeclaration(icon, "width")).toMatchObject({
      value: ".875rem",
      layer: "orz.context",
    });
  });
});
