import { Button } from "@orz/ui/components/button";
import { NavList, NavListLink } from "@orz/ui/components/nav-list";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { drawnIconSize } from "../../../ui/test/icon-size.ts";
import { drawn, partCascaded } from "../../../ui/test/part-css.ts";
import {
  DeletedAttachmentMark,
  MissingAttachmentMark,
  PendingAttachmentMark,
} from "../../src/attachment/index.ts";
import { file } from "./fixtures.tsx";

/** The classes that hold the chip back until the wait is long enough to notice. */
const FADE_IN = "animate-in fade-in fill-mode-backwards delay-500";

/** Holds the chip to them, and to the muted colour. */
function expectPending(chip: Element) {
  for (const property of [
    "animation",
    "animation-delay",
    "animation-fill-mode",
  ])
    expect(partCascaded(chip, property), property).toBe(
      drawn("link-chip", FADE_IN, property),
    );
  expect(partCascaded(chip, "color")).toBe(
    drawn("link-chip", "text-muted-foreground", "color"),
  );
}

/** The line through a mark's name, if any. */
const strike = (name: string) =>
  partCascaded(screen.getByText(name), "text-decoration-line");

describe("DeletedAttachmentMark", () => {
  it("is the name struck through, then 'deleted', under a crossed-out file", () => {
    const { container } = render(
      <DeletedAttachmentMark name="logo.svg" className="marked" />,
    );
    const mark = container.firstElementChild as HTMLElement;
    expect(mark.dataset.attachmentDeleted).toBe("");
    expect(mark.classList).toContain("marked");
    expect(mark.textContent).toBe("logo.svgdeleted");
    expect(strike("logo.svg")).toBe("line-through");
    expect(mark.querySelector("svg")?.classList).toContain("lucide-file-x");
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("MissingAttachmentMark", () => {
  it("is the name as written, then 'not found', under a questioned file", () => {
    const { container } = render(
      <MissingAttachmentMark name="logo.svg" className="marked" />,
    );
    const mark = container.firstElementChild as HTMLElement;
    expect(mark.dataset.attachmentMissing).toBe("");
    expect(mark.dataset.attachmentDeleted).toBeUndefined();
    expect(mark.classList).toContain("marked");
    expect(mark.textContent).toBe("logo.svgnot found");
    expect(strike("logo.svg")).toBeUndefined();
    expect(mark.querySelector("svg")?.classList).toContain(
      "lucide-file-question-mark",
    );
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("the icon of a mark that cannot be opened", () => {
  // Each sizes any icon in it, at 16px.
  const holders: [string, (mark: ReactNode) => ReactNode][] = [
    ["a line of text", (mark) => <p>{mark}</p>],
    ["a Button", (mark) => <Button>{mark}</Button>],
    [
      "a NavListLink",
      (mark) => (
        <NavList aria-label="Files">
          <NavListLink href="#old">{mark}</NavListLink>
        </NavList>
      ),
    ],
  ];
  it.each(holders)("is 14px in %s", (_, hold) => {
    const { container } = render(
      hold(
        <>
          <DeletedAttachmentMark name="old.svg" />
          <MissingAttachmentMark name="lost.svg" />
        </>,
      ),
    );
    const icons = [...container.querySelectorAll("svg")];
    expect(icons.map((icon) => drawnIconSize(icon))).toEqual([
      "size-3.5",
      "size-3.5",
    ]);
  });
});

describe("PendingAttachmentMark", () => {
  it("is a muted link to the file's url, fading in late", () => {
    render(
      <PendingAttachmentMark file={file("shot.png")} className="marked" />,
    );
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe(
      "https://app.example/files/shot.png",
    );
    expect(link.getAttribute("title")).toBe("shot.png");
    expect(link.textContent).toBe("shot.png");
    expect(link.dataset.attachmentPending).toBe("");
    expect(link.classList).toContain("marked");
    expectPending(link);
    expect(link.querySelector("svg")?.classList).toContain("lucide-image");
  });

  it("is the same chip as a span with link={false}", () => {
    const { container } = render(
      <PendingAttachmentMark file={file("shot.png")} link={false} />,
    );
    expect(container.querySelector("a")).toBeNull();
    const chip = container.firstElementChild as HTMLElement;
    expect(chip.tagName).toBe("SPAN");
    expect(chip.dataset.attachmentPending).toBe("");
    expect(chip.dataset.slot).toBe("link-chip");
    expect(chip.getAttribute("title")).toBe("shot.png");
    expect(chip.textContent).toBe("shot.png");
    expectPending(chip);
  });
});
