import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createContext, type ReactNode, useCallback, useContext } from "react";
import { describe, expect, it } from "vitest";
import {
  AttachmentViewerProvider,
  type AttachmentViewerProviderProps,
  AttachmentViewerScope,
  type AttachmentViewerState,
  useAttachmentViewer,
  type ViewerSource,
} from "../../src/attachment/index.ts";
import { type ContentRenderer, ContentRenderers } from "../../src/index.ts";
import { file } from "./fixtures.tsx";

const Tint = createContext("none");

/** A provider of an app's, as it carries itself into the viewer. */
function Tinted({ tint, children }: { tint: string; children?: ReactNode }) {
  const wrap = useCallback(
    (opened: ReactNode) => <Tint.Provider value={tint}>{opened}</Tint.Provider>,
    [tint],
  );
  return (
    <Tint.Provider value={tint}>
      <AttachmentViewerScope wrap={wrap}>{children}</AttachmentViewerScope>
    </Tint.Provider>
  );
}

const tintReader: ContentRenderer = {
  name: "tint",
  accepts: () => true,
  Component: function TintReader({ source }) {
    const name = source.kind === "file" ? source.name : source.text;
    return <span data-testid="tint">{`${name}: ${useContext(Tint)}`}</span>;
  },
};
const RENDERERS = [tintReader];
const A = file("a.txt", { size: 1 });
const B = file("b.txt", { size: 1 });

function Openers() {
  const viewer = useAttachmentViewer();
  const items: ViewerSource[] = [
    { kind: "inline", text: "one" },
    { kind: "inline", text: "two" },
  ];
  return (
    <>
      <button type="button" onClick={() => viewer?.show(A)}>
        show
      </button>
      <button type="button" onClick={() => viewer?.open(items, 0)}>
        open
      </button>
    </>
  );
}

const page = (below: ReactNode, props: AttachmentViewerProviderProps = {}) => (
  <ContentRenderers renderers={RENDERERS}>
    <Tint.Provider value="outside">
      <AttachmentViewerProvider {...props}>{below}</AttachmentViewerProvider>
    </Tint.Provider>
  </ContentRenderers>
);

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const drawn = () =>
  within(screen.getByRole("dialog")).getByTestId("tint").textContent;

describe("AttachmentViewerScope", () => {
  it("draws what is opened from below it in its provider", () => {
    render(
      page(
        <Tinted tint="green">
          <Openers />
        </Tinted>,
      ),
    );
    press("show");
    expect(drawn()).toBe("a.txt: green");
  });

  it("draws what is opened elsewhere where the viewer stands", () => {
    render(
      page(
        <>
          <Tinted tint="green" />
          <Openers />
        </>,
      ),
    );
    press("show");
    expect(drawn()).toBe("a.txt: outside");
  });

  it("draws in the nearest of several", () => {
    render(
      page(
        <Tinted tint="green">
          <Tinted tint="blue">
            <Openers />
          </Tinted>
        </Tinted>,
      ),
    );
    press("show");
    expect(drawn()).toBe("a.txt: blue");
  });

  it("covers the file shown and not the rest of its group, back to it included", () => {
    render(
      page(
        <Tinted tint="green">
          <Openers />
        </Tinted>,
        // The app's own copies, as a list it fetched would be.
        { group: () => ({ items: [{ ...A }, { ...B }], index: 0 }) },
      ),
    );
    press("show");
    expect(drawn()).toBe("a.txt: green");
    press("Next attachment");
    expect(drawn()).toBe("b.txt: outside");
    press("Previous attachment");
    expect(drawn()).toBe("a.txt: green");
  });

  it("covers every item an opener hands over", () => {
    render(
      page(
        <Tinted tint="green">
          <Openers />
        </Tinted>,
      ),
    );
    press("open");
    expect(drawn()).toBe("one: green");
    press("Next attachment");
    expect(drawn()).toBe("two: green");
  });

  it("is forgotten when the app that holds the state closes the viewer itself", () => {
    let state: AttachmentViewerState | null = null;
    const at = () =>
      page(
        <Tinted tint="green">
          <Openers />
        </Tinted>,
        {
          state,
          onStateChange: (next) => {
            state = next;
          },
        },
      );
    const { rerender } = render(at());
    press("show");
    rerender(at());
    expect(drawn()).toBe("a.txt: green");
    const shown = state;
    state = null;
    rerender(at());
    state = shown;
    rerender(at());
    expect(drawn()).toBe("a.txt: outside");
  });

  it("follows its provider while the viewer is open, and is forgotten once it closes", () => {
    const at = (tint: string) =>
      page(
        <>
          <Tinted tint={tint}>
            <Openers />
          </Tinted>
          <Reopen />
        </>,
      );
    const { rerender } = render(at("green"));
    press("show");
    rerender(at("red"));
    expect(drawn()).toBe("a.txt: red");
    act(() => {
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    press("reopen");
    expect(drawn()).toBe("a.txt: outside");
  });
});

/** Opens the same file from no scope. */
function Reopen() {
  const viewer = useAttachmentViewer();
  return (
    <button type="button" onClick={() => viewer?.show(A)}>
      reopen
    </button>
  );
}
