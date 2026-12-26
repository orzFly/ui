import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded } from "../../../ui/test/part-css.ts";
import {
  AttachmentViewerProvider,
  type FileSource,
  ImagePlace,
  imageContent,
} from "../../src/attachment/index.ts";
import {
  Content,
  ContentRenderers,
  type Dimensions,
  type Placement,
} from "../../src/index.ts";
import { file } from "./fixtures.tsx";

const SIZE = { width: 1280, height: 800 };
const RENDERERS = [imageContent()];

function draw(
  source: FileSource,
  { viewer = true, placement = "document" as Placement } = {},
) {
  const content = (from: FileSource) => {
    const drawn = (
      <Content source={from} placement={placement} className="marked" />
    );
    return (
      <ContentRenderers renderers={RENDERERS}>
        {viewer ? (
          <AttachmentViewerProvider>{drawn}</AttachmentViewerProvider>
        ) : (
          drawn
        )}
      </ContentRenderers>
    );
  };
  const { container, rerender } = render(content(source));
  return { container, change: (to: FileSource) => rerender(content(to)) };
}

const img = (root: ParentNode) => {
  const found = root.querySelector("img");
  if (found === null) throw new Error("no <img>");
  return found;
};
const place = (root: ParentNode) =>
  root.querySelector<HTMLElement>("[data-slot=image-place]");
const skeleton = (root: ParentNode) =>
  root.querySelector("[data-slot=skeleton]");
/** What keeps the place's shape where no `<img>` does. */
const spacer = (root: ParentNode) => {
  const svg = place(root)?.querySelector(":scope > svg");
  return svg == null
    ? null
    : ["width", "height", "viewBox"].map((name) => svg.getAttribute(name));
};
/** What the `<img>` asks of the browser: its place, and when to load. */
const asked = (image: HTMLImageElement) =>
  ["width", "height", "loading"].map((name) => image.getAttribute(name));

describe("a picture's place", () => {
  it("lays the skeleton under the picture on its way", () => {
    const { container } = draw(file("a.png", { dimensions: SIZE }));
    const under = skeleton(container)?.parentElement as Element;
    expect(partCascaded(under, "position")).toBe("absolute");
    expect(partCascaded(under, "z-index")).toBe("-1");
    expect(partCascaded(place(container) as Element, "isolation")).toBe(
      "isolate",
    );
    expect(partCascaded(img(container), "position")).toBeUndefined();
  });

  it("lays a picture that failed over the place its spacer keeps, a hollow with the browser's words in it", () => {
    const { container } = draw(file("a.png", { dimensions: SIZE }));
    fireEvent.error(img(container));
    for (const [property, value] of [
      ["position", "absolute"],
      ["width", "100%"],
      ["height", "100%"],
    ] as const)
      expect(partCascaded(img(container), property), property).toBe(value);
    const spacing = place(container)?.querySelector(":scope > svg") as Element;
    expect(partCascaded(spacing, "position")).toBeUndefined();
    for (const [property, from] of [
      ["background-color", "bg-groove"],
      ["color", "text-muted-foreground"],
    ] as const)
      expect(partCascaded(place(container) as Element, property), from).toBe(
        drawn("image-place", from, property),
      );
    expect(partCascaded(img(container), "padding-top")).toBe(
      drawn("image-place", "py-2.5", "padding-top"),
    );
  });

  it("draws nothing under a picture that arrived, which takes its own size", () => {
    const { container } = draw(file("a.png", { dimensions: SIZE }));
    fireEvent.load(img(container));
    expect(
      partCascaded(place(container) as Element, "background-color"),
    ).toBeUndefined();
    expect(partCascaded(img(container), "padding-top")).toBeUndefined();
    expect(partCascaded(img(container), "position")).toBeUndefined();
  });
});

describe.each([
  ["under a viewer", true],
  ["outside one", false],
])("an image in a document, %s", (_, viewer) => {
  it("holds the place its dimensions give it, and loads once scrolled near", () => {
    const { container } = draw(file("a.png", { dimensions: SIZE }), { viewer });
    expect(asked(img(container))).toEqual(["1280", "800", "lazy"]);
    expect(img(container).classList.contains("marked")).toBe(true);
    expect(skeleton(container)).not.toBeNull();
  });

  it("holds no place and loads at once where the size is not known", () => {
    const { container } = draw(file("a.png"), { viewer });
    expect(asked(img(container))).toEqual([null, null, null]);
    expect(place(container)).toBeNull();
    expect(skeleton(container)).toBeNull();
  });

  it("is drawn at its own size once it is there, whatever its dimensions said", () => {
    const { container } = draw(file("a.png", { dimensions: SIZE }), { viewer });
    const image = img(container);
    fireEvent.load(image);
    expect(img(container)).toBe(image);
    expect(asked(image)).toEqual([null, null, null]);
    expect(spacer(container)).toBeNull();
    expect(skeleton(container)).toBeNull();
  });

  it("keeps its place when it fails, without the skeleton", () => {
    const { container } = draw(file("a.png", { dimensions: SIZE }), { viewer });
    fireEvent.error(img(container));
    expect(place(container)?.dataset.state).toBe("failed");
    expect(spacer(container)).toEqual(["1280", "800", "0 0 1280 800"]);
    expect(img(container).getAttribute("alt")).toBe("a.png");
    expect(skeleton(container)).toBeNull();
  });

  it("waits again for another address", () => {
    const { container, change } = draw(file("a.png", { dimensions: SIZE }), {
      viewer,
    });
    fireEvent.load(img(container));
    change(file("b.png", { dimensions: { width: 40, height: 30 } }));
    expect(asked(img(container))).toEqual(["40", "30", "lazy"]);
    expect(skeleton(container)).not.toBeNull();
  });

  it("holds its place while the app looks it up, loading nothing", () => {
    const pending = file("a.png", { dimensions: SIZE, alt: "The chart" });
    const { container, change } = draw(
      { ...pending, pending: true },
      { viewer },
    );
    const held = screen.getByRole("img", { name: "The chart" });
    expect(spacer(held.parentElement as HTMLElement)).toEqual([
      "1280",
      "800",
      "0 0 1280 800",
    ]);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(skeleton(container)).not.toBeNull();
    change(pending);
    expect(asked(img(container))).toEqual(["1280", "800", "lazy"]);
  });
});

describe("imageContent in the viewer", () => {
  it("holds no place: the pane is the picture's", () => {
    const { container } = draw(file("a.png", { dimensions: SIZE }), {
      placement: "viewer",
    });
    expect(place(container)).toBeNull();
    expect(asked(img(container))).toEqual([null, null, null]);
  });
});

describe("ImagePlace on a server-rendered page", () => {
  let root: Root | undefined;
  afterEach(async () => {
    await act(async () => root?.unmount());
    root = undefined;
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  const picture = (dimensions?: Dimensions) => (
    <p>
      <ImagePlace src="/a.png" dimensions={dimensions}>
        {(image) => <img {...image} src="/a.png" alt="" />}
      </ImagePlace>
    </p>
  );

  async function hydrate(natural: number, decode: () => Promise<void>) {
    const host = document.createElement("div");
    document.body.append(host);
    host.innerHTML = renderToString(picture(SIZE));
    // The place is in the HTML, before any script runs.
    expect(asked(img(host))).toEqual(["1280", "800", "lazy"]);
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(
      true,
    );
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(
      natural,
    );
    vi.spyOn(HTMLImageElement.prototype, "decode").mockImplementation(decode);
    await act(async () => {
      root = hydrateRoot(host, picture(SIZE));
    });
    return place(host)?.dataset.state;
  }

  it("sees a picture that arrived before React did", async () => {
    expect(await hydrate(1280, () => Promise.resolve())).toBe("loaded");
  });

  it("sees one that failed before React did", async () => {
    expect(
      await hydrate(0, () => Promise.reject(new Error("EncodingError"))),
    ).toBe("failed");
  });

  it("draws nothing a paragraph cannot hold", () => {
    const { container } = render(picture(SIZE));
    expect(container.querySelector("p div")).toBeNull();
  });
});
