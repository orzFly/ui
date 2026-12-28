import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { partCascaded } from "../../../ui/test/part-css.ts";
import {
  type AttachmentItem,
  AttachmentList,
} from "../../src/attachment/index.ts";
import { ContentRenderers } from "../../src/index.ts";

// A name or a size read by itself, whichever way the page does (UI-721).

const item = (name: string): AttachmentItem => ({
  kind: "file",
  key: name,
  name,
  url: `/${name}`,
  size: 10_240,
});

const show = (names: string[], closed = false) =>
  render(
    <ContentRenderers renderers={[]}>
      <AttachmentList
        items={names.map(item)}
        {...(closed ? { variant: "card", open: false } : {})}
      />
    </ContentRenderers>,
  );

const line = () =>
  document.querySelector('[data-slot="toolbar-item-text"]') as HTMLElement;

describe("AttachmentList", () => {
  it("lets a name and a size read by themselves", () => {
    show([".gitignore", "صورة!.png"]);
    for (const name of [".gitignore", "صورة!.png"])
      expect(screen.getByText(name).getAttribute("dir")).toBe("auto");
    const [size] = screen.getAllByText("10 KB");
    expect(partCascaded(size as Element, "unicode-bidi")).toBe("plaintext");
  });

  it("lets the size under a picture do so too", () => {
    render(
      <ContentRenderers renderers={[]}>
        <AttachmentList
          thumbnails
          items={[{ ...item("shot.png"), mime: "image/png" }]}
        />
      </ContentRenderers>,
    );
    expect(partCascaded(screen.getByText("10 KB"), "unicode-bidi")).toBe(
      "plaintext",
    );
  });

  it("adds no element to a closed card's names read from the left", () => {
    show([".gitignore", "文件.md"], true);
    expect(line().children).toHaveLength(0);
    expect(line().dir).toBe("auto");
    expect(line().textContent).toBe(".gitignore, 文件.md");
  });

  it("keeps the commas round one read from the right, its words the same", () => {
    show(["plan.md", "صورة!", "תוכנית."], true);
    expect(line().textContent).toBe("plan.md, صورة!, תוכנית.");
    expect(
      [...line().querySelectorAll("bdi")].map((el) => el.textContent),
    ).toEqual(["صورة!", "תוכנית."]);
    // `auto` reads past what is in a `<bdi>`, and the first name leads the line.
    expect(line().dir).toBe("auto");
  });

  it("reads from the right where the first name does", () => {
    show(["صورة!", "plan.md"], true);
    expect(line().dir).toBe("rtl");
  });
});
