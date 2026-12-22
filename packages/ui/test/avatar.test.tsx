import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
} from "../src/components/avatar.tsx";
import { drawnIconSize } from "./icon-size.ts";
import { partCascaded } from "./part-css.ts";

/** Reports the widths a test names, as the first callback of a real one would. */
class ReportingResizeObserver {
  static last: ReportingResizeObserver | undefined;
  readonly targets: Element[] = [];
  private readonly callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    ReportingResizeObserver.last = this;
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {}
  report(widths: [Element, number][]) {
    this.callback(
      widths.map(([target, width]) => ({
        target,
        contentRect: { width } as DOMRectReadOnly,
      })) as unknown as ResizeObserverEntry[],
      this as unknown as ResizeObserver,
    );
  }
}

function renderFallback(text: string) {
  vi.stubGlobal("ResizeObserver", ReportingResizeObserver);
  const { container } = render(
    <Avatar>
      <AvatarFallback>{text}</AvatarFallback>
    </Avatar>,
  );
  const box = container.querySelector<HTMLElement>(
    '[data-slot="avatar-fallback"]',
  );
  const glyph = container.querySelector<HTMLElement>(
    '[data-slot="avatar-fallback-glyph"]',
  );
  const observer = ReportingResizeObserver.last;
  if (!box || !glyph || !observer) throw new Error("no fallback measured");
  return { box, glyph, observer };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Avatar", () => {
  it("is an image of the name it is given", () => {
    render(
      <Avatar aria-label="alice">
        <AvatarFallback>AL</AvatarFallback>
      </Avatar>,
    );
    expect(screen.getByRole("img", { name: "alice" })).toBeTruthy();
  });

  it("is an image of the name another element gives it", () => {
    render(
      <>
        <span id="who">alice</span>
        <Avatar aria-labelledby="who">
          <AvatarFallback>AL</AvatarFallback>
        </Avatar>
      </>,
    );
    expect(screen.getByRole("img", { name: "alice" })).toBeTruthy();
  });

  it("takes no role without a name, hidden or not", () => {
    const { container } = render(
      <>
        <Avatar>
          <AvatarFallback>AL</AvatarFallback>
        </Avatar>
        <Avatar aria-hidden>
          <AvatarFallback>BO</AvatarFallback>
        </Avatar>
      </>,
    );
    const avatars = container.querySelectorAll('[data-slot="avatar"]');
    expect(avatars).toHaveLength(2);
    for (const avatar of avatars) {
      expect(avatar.hasAttribute("role")).toBe(false);
    }
  });

  it("keeps a role the caller gives", () => {
    const { container } = render(
      <Avatar role="presentation" aria-label="alice">
        <AvatarFallback>AL</AvatarFallback>
      </Avatar>,
    );
    expect(
      container.querySelector('[data-slot="avatar"]')?.getAttribute("role"),
    ).toBe("presentation");
  });

  it("stays the link it is drawn as", () => {
    render(
      <Avatar asChild aria-label="alice">
        <a href="#a">
          <AvatarFallback>AL</AvatarFallback>
        </a>
      </Avatar>,
    );
    expect(screen.getByRole("link", { name: "alice" })).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("AvatarFallback", () => {
  it("scales letters wider than the box down to fit it", () => {
    const { box, glyph, observer } = renderFallback("WWW");
    expect(observer.targets).toEqual([glyph, box]);
    observer.report([
      [glyph, 40],
      [box, 32],
    ]);
    expect(Number(glyph.style.scale)).toBeCloseTo((32 * 0.84) / 40);
  });

  it("leaves letters that fit at their size", () => {
    const { box, glyph, observer } = renderFallback("AL");
    observer.report([
      [glyph, 18],
      [box, 32],
    ]);
    expect(glyph.style.scale).toBe("");
  });

  it("measures again when the letters change width, as a web font lands", () => {
    const { box, glyph, observer } = renderFallback("KGM");
    observer.report([
      [glyph, 30],
      [box, 32],
    ]);
    expect(glyph.style.scale).not.toBe("");
    observer.report([[glyph, 26]]);
    expect(glyph.style.scale).toBe("");
  });

  it("keeps the letters out of flow, so a selection across them copies no line break", () => {
    const { box, glyph } = renderFallback("AL");
    expect(partCascaded(box, "position")).toBe("absolute");
    expect(partCascaded(glyph, "position")).toBe("absolute");
    expect(glyph.textContent).toBe("AL");
  });
});

describe("AvatarBadge", () => {
  // Over what holds the avatar too: row-icon-size.test.tsx.
  it("draws its icon at 8px, and at the small size, which has no room for one, none", () => {
    render(
      (["sm", "default", "lg"] as const).map((size) => (
        <Avatar key={size} size={size}>
          <AvatarFallback>AL</AvatarFallback>
          <AvatarBadge>
            <svg data-testid={size} />
          </AvatarBadge>
        </Avatar>
      )),
    );
    for (const size of ["default", "lg"]) {
      const icon = screen.getByTestId(size);
      expect(drawnIconSize(icon), size).toBe("size-2");
      expect(partCascaded(icon, "display"), size).toBeUndefined();
    }
    expect(partCascaded(screen.getByTestId("sm"), "display")).toBe("none");
  });
});
