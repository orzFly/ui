import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DeletedAttachmentMark,
  MissingAttachmentMark,
  PendingAttachmentMark,
} from "../../src/attachment/index.ts";
import { file } from "./fixtures.tsx";

/** The classes that hold the chip back until the wait is long enough to notice. */
const FADE_IN = ["animate-in", "fade-in", "fill-mode-backwards", "delay-500"];

describe("DeletedAttachmentMark", () => {
  it("is the name struck through, then 'deleted', under a crossed-out file", () => {
    const { container } = render(
      <DeletedAttachmentMark name="logo.svg" className="marked" />,
    );
    const mark = container.firstElementChild as HTMLElement;
    expect(mark.dataset.attachmentDeleted).toBe("");
    expect(mark.classList).toContain("marked");
    expect(mark.textContent).toBe("logo.svgdeleted");
    expect(screen.getByText("logo.svg").className).toBe("line-through");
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
    expect(screen.getByText("logo.svg").className).toBe("");
    expect(mark.querySelector("svg")?.classList).toContain(
      "lucide-file-question-mark",
    );
    expect(screen.queryByRole("link")).toBeNull();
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
    expect(link.classList).toContain("text-muted-foreground");
    expect(link.classList).toContain("marked");
    for (const name of FADE_IN) expect(link.classList).toContain(name);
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
    for (const name of FADE_IN) expect(chip.classList).toContain(name);
  });
});
