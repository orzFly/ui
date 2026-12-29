import { Dialog, DialogContent, DialogTitle } from "@orz/ui/components/dialog";
import { act, render, screen, waitFor } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { type FileSource, pdfContent } from "../../src/attachment/index.ts";
import {
  Content,
  ContentRenderers,
  preloadRenderers,
} from "../../src/index.ts";
import { file } from "./fixtures.tsx";

// Safari on an iPhone draws only the first page of a PDF in an <iframe>, and every page in an <embed>
// (UI-744). An <embed> runs what the server calls a page, whatever its own `type` says, so what goes
// into one is read first, and typed here.

const REAL = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF";
const DISGUISED = "<!doctype html><script>parent.postMessage('ran')</script>";

const RENDERERS = [pdfContent()];
beforeAll(() => preloadRenderers(RENDERERS));

/** What `URL.createObjectURL` was given, by the address it gave back. */
let made: Map<string, Blob>;
let revoked: string[];

function onAnIPhone(yes = true) {
  vi.stubGlobal("CSS", {
    supports: (property: string, value: string) =>
      yes && property === "-webkit-touch-callout" && value === "none",
  });
}

const served = (body: string, type: string, status = 200) => {
  const fetched = vi.fn(async (_url: string) => ({
    ok: status === 200,
    blob: async () => new Blob([body], { type }),
  }));
  vi.stubGlobal("fetch", fetched);
  return fetched;
};

beforeEach(() => {
  made = new Map();
  revoked = [];
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    const url = `blob:https://app.example/${made.size + 1}`;
    made.set(url, blob as Blob);
    return url;
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => {
    revoked.push(url);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const draw = (source: FileSource = file("paper.pdf")) =>
  render(
    <ContentRenderers renderers={RENDERERS}>
      <Content source={source} placement="viewer" />
    </ContentRenderers>,
  );

const embed = () => document.querySelector("embed");
const frame = () => document.querySelector("iframe");

describe("a PDF on an iPhone", () => {
  it("is an embed of its bytes, with every page", async () => {
    onAnIPhone();
    const fetched = served(REAL, "application/pdf");
    draw(file("paper.pdf", { rawUrl: "https://app.example/raw/paper.pdf" }));
    await waitFor(() => expect(embed()).not.toBeNull());
    expect(fetched.mock.calls[0]?.[0]).toBe(
      "https://app.example/raw/paper.pdf",
    );
    expect(embed()?.type).toBe("application/pdf");
    expect(screen.getByTitle("paper.pdf")).toBe(embed());
    expect(made.get(embed()?.getAttribute("src") ?? "")?.type).toBe(
      "application/pdf",
    );
    expect(frame()).toBeNull();
  });

  it("types the bytes itself, whatever the server called them", async () => {
    onAnIPhone();
    served(REAL, "text/html");
    draw();
    await waitFor(() => expect(embed()).not.toBeNull());
    expect([...made.values()].map((blob) => blob.type)).toEqual([
      "application/pdf",
    ]);
  });

  it.each([
    ["HTML the server calls a PDF", DISGUISED, "application/pdf"],
    ["HTML the server calls HTML", DISGUISED, "text/html"],
    ["HTML of no type", DISGUISED, "application/octet-stream"],
    ["an empty file", "", "application/pdf"],
  ])(
    "never gives an embed %s, only the frame of before",
    async (_name, body, type) => {
      onAnIPhone();
      served(body, type);
      draw(file("a.pdf", { mime: "application/octet-stream" }));
      await waitFor(() => expect(frame()).not.toBeNull());
      expect(frame()?.getAttribute("src")).toBe(file("a.pdf").url);
      expect(embed()).toBeNull();
      expect(made.size).toBe(0);
    },
  );

  it("draws the frame where the file cannot be read", async () => {
    onAnIPhone();
    served("", "text/plain", 404);
    const { unmount } = draw();
    await waitFor(() => expect(frame()).not.toBeNull());
    unmount();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("CORS")));
    draw();
    await waitFor(() => expect(frame()).not.toBeNull());
    expect(embed()).toBeNull();
  });

  it("draws the frame where the page's policy keeps an embed out", async () => {
    onAnIPhone();
    served(REAL, "application/pdf");
    draw();
    await waitFor(() => expect(embed()).not.toBeNull());
    const say = (init: Partial<SecurityPolicyViolationEvent>) =>
      act(() => {
        document.dispatchEvent(
          Object.assign(new Event("securitypolicyviolation"), {
            disposition: "enforce",
            effectiveDirective: "object-src",
            blockedURI: "blob",
            ...init,
          }),
        );
      });
    // Of something else on the page, or only reported.
    say({ effectiveDirective: "img-src" });
    say({ blockedURI: "https://ads.example" });
    say({ disposition: "report" });
    expect(embed()).not.toBeNull();
    say({});
    expect(embed()).toBeNull();
    expect(frame()).not.toBeNull();
  });

  it("takes the address `src` gives as it is, which the app answers for", async () => {
    onAnIPhone();
    const fetched = served(REAL, "application/pdf");
    const renderers = [pdfContent({ src: (f) => `/view/${f.name}` })];
    await preloadRenderers(renderers);
    render(
      <ContentRenderers renderers={renderers}>
        <Content source={file("paper.pdf")} placement="viewer" />
      </ContentRenderers>,
    );
    expect(embed()?.getAttribute("src")).toBe("/view/paper.pdf");
    expect(embed()?.type).toBe("application/pdf");
    expect(fetched).not.toHaveBeenCalled();
    act(() => {
      document.dispatchEvent(
        Object.assign(new Event("securitypolicyviolation"), {
          disposition: "enforce",
          effectiveDirective: "object-src",
          blockedURI: new URL("/view/paper.pdf", document.baseURI).href,
        }),
      );
    });
    expect(embed()).toBeNull();
    expect(frame()?.getAttribute("src")).toBe("/view/paper.pdf");
  });

  // A frame there draws an object URL as a blank, not even the first page.
  it("says a PDF at an object URL can't be shown, where no embed may be", async () => {
    onAnIPhone();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("policy")));
    const url = "blob:https://app.example/unsent";
    const { unmount } = draw(file("unsent.pdf", { url }));
    await screen.findByText("This PDF can't be shown here.");
    expect(screen.getByText("unsent.pdf")).toBeTruthy();
    expect(frame()).toBeNull();
    unmount();

    // Given by `src`, and kept out by the page's policy.
    const renderers = [pdfContent({ src: () => url })];
    await preloadRenderers(renderers);
    render(
      <ContentRenderers renderers={renderers}>
        <Content source={file("unsent.pdf")} placement="viewer" />
      </ContentRenderers>,
    );
    expect(embed()?.getAttribute("src")).toBe(url);
    act(() => {
      document.dispatchEvent(
        Object.assign(new Event("securitypolicyviolation"), {
          disposition: "enforce",
          effectiveDirective: "object-src",
          blockedURI: "blob",
        }),
      );
    });
    expect(screen.getByText("This PDF can't be shown here.")).toBeTruthy();
    expect(embed()).toBeNull();
    expect(frame()).toBeNull();
  });

  // The lock listens on the document and refuses what it finds no scroller under: over an embed, whose
  // pages scroll where no script sees them, as over the title.
  it("scrolls by a finger and by a wheel in a dialog, whose lock holds all else still", async () => {
    onAnIPhone();
    served(REAL, "application/pdf");
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Paper</DialogTitle>
          <ContentRenderers renderers={RENDERERS}>
            <Content source={file("paper.pdf")} placement="viewer" />
          </ContentRenderers>
        </DialogContent>
      </Dialog>,
    );
    await waitFor(() => expect(embed()).not.toBeNull());
    const refused = (target: Element) => {
      const init = { bubbles: true, cancelable: true, deltaY: 60 };
      const finger = { clientX: 5, clientY: 5, identifier: 1, target };
      const touches = [finger as unknown as Touch];
      return [
        new TouchEvent("touchmove", {
          ...init,
          touches,
          changedTouches: touches,
        }),
        new WheelEvent("wheel", init),
      ].map((event) => {
        target.dispatchEvent(event);
        return event.defaultPrevented;
      });
    };
    expect(refused(screen.getByText("Paper"))).toEqual([true, true]);
    expect(refused(embed() as Element)).toEqual([false, false]);
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(true);
  });

  it("lets the bytes go with the view", async () => {
    onAnIPhone();
    served(REAL, "application/pdf");
    const { unmount } = draw();
    await waitFor(() => expect(embed()).not.toBeNull());
    expect(revoked).toEqual([]);
    unmount();
    expect(revoked).toEqual([...made.keys()]);
  });
});

it("is the browser's own frame everywhere else, and nothing is read", async () => {
  onAnIPhone(false);
  const fetched = served(REAL, "application/pdf");
  draw();
  await waitFor(() => expect(frame()).not.toBeNull());
  expect(frame()?.getAttribute("src")).toBe(file("paper.pdf").url);
  expect(embed()).toBeNull();
  expect(fetched).not.toHaveBeenCalled();
});

it("frames an object URL everywhere else, as it always did", async () => {
  onAnIPhone(false);
  const url = "blob:https://app.example/unsent";
  draw(file("unsent.pdf", { url }));
  await waitFor(() => expect(frame()?.getAttribute("src")).toBe(url));
});
