import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  type ContentSource,
  ContentTitleBar,
  type ContentTitleBarSlot,
  type ContentView,
  useContentTitleBarSlot,
  useContentView,
} from "../src/index.ts";

const SOURCE: ContentSource = { kind: "file", name: "a.md" };
const NESTED: ContentSource = { kind: "inline", text: "fence" };

/** Shows the view it reads, whether it switches, and a button that picks the other view. */
function Probe({
  of = SOURCE,
  initial = "rendered",
  rendered = true,
  label = "probe",
}: {
  of?: ContentSource;
  initial?: ContentView;
  rendered?: boolean;
  label?: string;
}) {
  const { view, setView, switchable } = useContentView(of, {
    initial,
    rendered,
  });
  return (
    <button
      type="button"
      data-testid={label}
      data-switchable={switchable ? "" : undefined}
      onClick={() => setView(view === "source" ? "rendered" : "source")}
    >
      {view}
    </button>
  );
}

/** A surface lending its title bar for `SOURCE`, starting its renderer in `view`. */
function Surface({
  view,
  onSlot,
  children,
}: {
  view?: ContentView;
  onSlot?: (slot: ContentTitleBarSlot) => void;
  children: ReactNode;
}) {
  const slot = useContentTitleBarSlot();
  onSlot?.(slot);
  return (
    <ContentTitleBar source={SOURCE} slot={slot} view={view}>
      {children}
    </ContentTitleBar>
  );
}

const shown = (label = "probe") => screen.getByTestId(label).textContent;

describe("useContentView", () => {
  it("starts in `initial` with no surface around", () => {
    const { unmount } = render(<Probe initial="rendered" />);
    expect(shown()).toBe("rendered");
    unmount();
    render(<Probe initial="source" />);
    expect(shown()).toBe("source");
    expect(screen.getByTestId("probe").dataset.switchable).toBe("");
  });

  it("starts in the view the surface lends over `initial`", () => {
    render(
      <Surface view="source">
        <Probe initial="rendered" />
      </Surface>,
    );
    expect(shown()).toBe("source");
  });

  it("starts in `initial` when the surface lends no view", () => {
    render(
      <Surface>
        <Probe initial="source" />
      </Surface>,
    );
    expect(shown()).toBe("source");
  });

  it("shows the source and offers no switch while the rendered view cannot be drawn, then goes back to the one chosen", () => {
    const { rerender } = render(<Probe rendered={false} />);
    expect(shown()).toBe("source");
    expect(screen.getByTestId("probe").dataset.switchable).toBeUndefined();
    rerender(<Probe rendered />);
    expect(shown()).toBe("rendered");
    expect(screen.getByTestId("probe").dataset.switchable).toBe("");
  });

  it("switches with setView", () => {
    render(<Probe />);
    fireEvent.click(screen.getByTestId("probe"));
    expect(shown()).toBe("source");
    fireEvent.click(screen.getByTestId("probe"));
    expect(shown()).toBe("rendered");
  });

  it("reports what it shows to the slot it is lent, and takes it back when it goes", () => {
    let slot: ContentTitleBarSlot | undefined;
    const tree = (probe: boolean, rendered = true) => (
      <Surface
        onSlot={(s) => {
          slot = s;
        }}
      >
        {probe && <Probe rendered={rendered} />}
      </Surface>
    );
    const { rerender } = render(tree(true));
    expect(slot?.viewSnapshot()).toBe("rendered");
    fireEvent.click(screen.getByTestId("probe"));
    expect(slot?.viewSnapshot()).toBe("source");
    fireEvent.click(screen.getByTestId("probe"));
    expect(slot?.viewSnapshot()).toBe("rendered");
    // Shown as source while the rendered view cannot be drawn.
    rerender(tree(true, false));
    expect(slot?.viewSnapshot()).toBe("source");
    rerender(tree(false));
    expect(slot?.viewSnapshot()).toBeUndefined();
  });

  it("reports the view of the one mounted last that reports", async () => {
    let slot: ContentTitleBarSlot | undefined;
    function Two({ second }: { second: boolean }) {
      return (
        <Surface
          onSlot={(s) => {
            slot = s;
          }}
        >
          <Probe label="first" initial="rendered" />
          {second && <Probe label="second" initial="source" />}
        </Surface>
      );
    }
    const { rerender } = render(<Two second={false} />);
    expect(slot?.viewSnapshot()).toBe("rendered");
    rerender(<Two second />);
    await act(async () => {});
    expect(slot?.viewSnapshot()).toBe("source");
    rerender(<Two second={false} />);
    expect(slot?.viewSnapshot()).toBe("rendered");
  });

  it("lends neither the view nor the slot to a source nested inside", () => {
    let slot: ContentTitleBarSlot | undefined;
    render(
      <Surface
        view="source"
        onSlot={(s) => {
          slot = s;
        }}
      >
        <Probe of={NESTED} initial="rendered" />
      </Surface>,
    );
    expect(shown()).toBe("rendered");
    expect(slot?.viewSnapshot()).toBeUndefined();
  });

  it("reads the lent view once, when it mounts", () => {
    const { rerender } = render(
      <Surface view="source">
        <Probe />
      </Surface>,
    );
    fireEvent.click(screen.getByTestId("probe"));
    expect(shown()).toBe("rendered");
    rerender(
      <Surface view="rendered">
        <Probe />
      </Surface>,
    );
    expect(shown()).toBe("rendered");
    rerender(
      <Surface view="source">
        <Probe />
      </Surface>,
    );
    expect(shown()).toBe("rendered");
  });
});
