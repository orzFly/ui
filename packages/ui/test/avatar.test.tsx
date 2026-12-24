import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
} from "../src/components/avatar.tsx";
import { SelectButton } from "../src/components/select.tsx";
import { drawnIconSize } from "./icon-size.ts";
import { drawn, partCascaded, partPx } from "./part-css.ts";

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

describe("An avatar's shape", () => {
  const avatar = () =>
    document.querySelector('[data-slot="avatar"]') as HTMLElement;

  // On its point: as wide as its size, 9/8 of that tall.
  it.each([
    ["sm", 24, 27],
    ["default", 32, 36],
    ["lg", 40, 45],
  ] as const)("stands a %s hexagon %ipx wide and %ipx tall", (size, w, h) => {
    render(<Avatar size={size} shape="hexagon" />);
    expect(partPx(avatar(), "width")).toBe(w);
    expect(partPx(avatar(), "height")).toBe(h);
    // A row of a person and one of an agent stand one height.
    const taken = (side: string) => partPx(avatar(), `margin-${side}`) ?? 0;
    expect(h + taken("top") + taken("bottom")).toBe(w);
  });

  // A field's value is one line of text tall, a person's row and an agent's alike.
  it("keeps a hexagon to the line in a field's value, and narrows it", () => {
    render(
      <SelectButton>
        <Avatar size="sm" shape="hexagon" />
      </SelectButton>,
    );
    expect(partPx(avatar(), "height")).toBe(18);
    expect(partPx(avatar(), "width")).toBe(16);
  });

  it("cuts the picture and the letters inside the hexagon's rim, never the avatar, whose badge stands out of it", () => {
    render(
      <Avatar shape="hexagon">
        <AvatarFallback>AG</AvatarFallback>
        <AvatarBadge />
      </Avatar>,
    );
    const mask = (el: Element, pseudo?: "::before") =>
      partCascaded(el, "mask", { pseudo });
    const fallback = document.querySelector(
      '[data-slot="avatar-fallback"]',
    ) as Element;
    expect(mask(avatar(), "::before")).toContain("--orz-avatar-hexagon");
    // The two are one size, so a browser that rounds each to the pixel keeps the rim even.
    expect(mask(fallback)).toBe(
      mask(avatar(), "::before")?.replace("hexagon", "hexagon-face"),
    );
    expect(mask(avatar())).toBeUndefined();
  });

  // A ring round the box would show at the corners the shape leaves.
  it("rings a circle in a group, and lays the shape itself in the ground's colour under a hexagon", () => {
    render(
      <AvatarGroup>
        <Avatar data-testid="person" />
        <Avatar data-testid="agent" shape="hexagon" />
      </AvatarGroup>,
    );
    const person = screen.getByTestId("person");
    const agent = screen.getByTestId("agent");
    const ring = "--tw-ring-shadow";
    expect(partCascaded(person, ring)).toBe(drawn("avatar", "ring-2", ring));
    expect(partCascaded(agent, ring)).toBeUndefined();
    const under = { pseudo: "::after" } as const;
    expect(partCascaded(agent, "mask", under)).toContain(
      "--orz-avatar-hexagon",
    );
    expect(partCascaded(agent, "background-color", under)).toBe(
      drawn("avatar", "bg-background", "background-color"),
    );
  });
});
