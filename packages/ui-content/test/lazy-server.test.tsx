import { act, render } from "@testing-library/react";
import {
  type ComponentType,
  createContext,
  type ReactNode,
  startTransition,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { prerender } from "react-dom/static";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";
import {
  Content,
  type ContentRenderer,
  type ContentRendererProps,
  ContentRenderers,
  preloadRenderers,
} from "../src/index.ts";

type View = ComponentType<ContentRendererProps>;

function Counter({ source }: ContentRendererProps) {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {source.kind === "inline" ? source.text : source.name} {count}
    </button>
  );
}

/** A renderer whose component arrives when the test calls `arrive`. */
function lazyRenderer(component: View = Counter) {
  let arrive: (view: View) => void = () => {};
  // Made up front: a render may ask for the component only after the test lets it arrive.
  const view = new Promise<View>((resolve) => {
    arrive = resolve;
  });
  const renderer: ContentRenderer = {
    name: "counter",
    accepts: () => true,
    loadComponent: () => view,
  };
  return { renderer, arrive: () => arrive(component) };
}

const page = (renderers: readonly ContentRenderer[], text = "clicks") => (
  <ContentRenderers renderers={renderers}>
    <Content source={{ kind: "inline", text }} placement="document" />
  </ContentRenderers>
);

/** The page's HTML with the view in it, as a server that preloaded the renderer writes it. */
async function serverHtml(component: View = Counter): Promise<string> {
  const server = lazyRenderer(component);
  const loaded = preloadRenderers([server.renderer]);
  server.arrive();
  await loaded;
  return renderToString(page([server.renderer]));
}

describe("a server render", () => {
  it("writes the wait with renderToString when the component has not arrived", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { renderer } = lazyRenderer();
    const html = renderToString(page([renderer]));
    quiet.mockRestore();
    expect(html).toContain('data-slot="content-loading"');
    expect(html).not.toContain("<button");
  });

  it("writes the view with renderToString once preloadRenderers has fetched it", async () => {
    const html = await serverHtml();
    expect(html).toMatch(/<button[^>]*>clicks.*0<\/button>/);
    expect(html).not.toContain("content-loading");
  });

  it("waits for the component with prerender", async () => {
    const { renderer, arrive } = lazyRenderer();
    const pending = prerender(page([renderer]));
    arrive();
    const { prelude } = await pending;
    const html = await new Response(prelude).text();
    expect(html).toMatch(/<button[^>]*>clicks.*0<\/button>/);
    expect(html).not.toContain("content-loading");
  });
});

describe("hydration", () => {
  // React's development build reports a component that suspended in use() and later finished a
  // render at the same place without calling it, and only the first time it happens, so every
  // test here watches for it.
  let errors: MockInstance<typeof console.error>;
  beforeEach(() => {
    errors = vi.spyOn(console, "error");
  });
  afterEach(() => {
    const misused = errors.mock.calls.filter(([error]) =>
      String(error).includes("use()"),
    );
    errors.mockRestore();
    expect(misused).toEqual([]);
  });

  it("keeps the server's HTML until the component arrives, then takes it over", async () => {
    const html = await serverHtml();
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const served = container.querySelector("button");
    const onRecoverableError = vi.fn();
    const { renderer, arrive } = lazyRenderer();

    const root = await act(async () =>
      hydrateRoot(container, page([renderer]), { onRecoverableError }),
    );
    expect(container.innerHTML).toBe(html);

    await act(async () => arrive());
    expect(container.querySelector("button")).toBe(served);
    expect(onRecoverableError).not.toHaveBeenCalled();
    // Taken over, not only left alone: the server's button now counts.
    await act(async () => served?.click());
    expect(served?.textContent).toBe("clicks 1");

    act(() => root.unmount());
    container.remove();
  });

  it("keeps the server's HTML through an update that leaves the source as it was", async () => {
    const html = await serverHtml();
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const served = container.querySelector("button");
    const onRecoverableError = vi.fn();
    const { renderer, arrive } = lazyRenderer();
    const renderers = [renderer];

    const root = await act(async () =>
      hydrateRoot(container, page(renderers), { onRecoverableError }),
    );
    // A host that renders again once hydrated, building the same source afresh.
    await act(async () => root.render(page(renderers)));
    expect(container.innerHTML).toBe(html);

    await act(async () => arrive());
    expect(container.querySelector("button")).toBe(served);
    expect(onRecoverableError).not.toHaveBeenCalled();

    act(() => root.unmount());
    container.remove();
  });

  it("draws the wait for a context change above the view before the component, then the view", async () => {
    const html = await serverHtml();
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const { renderer, arrive } = lazyRenderer();
    const renderers = [renderer];
    // Unread below: React hands every boundary still hydrating an update from a provider above.
    const Unread = createContext(0);
    const tree = page(renderers);
    const at = (value: number) => (
      <Unread.Provider value={value}>{tree}</Unread.Provider>
    );

    const root = await act(async () => hydrateRoot(container, at(0)));
    await act(async () => root.render(at(1)));
    expect(container.querySelector('[data-slot="content-loading"]')).not.toBe(
      null,
    );

    await act(async () => arrive());
    expect(container.querySelector("button")?.textContent).toBe("clicks 0");

    act(() => root.unmount());
    container.remove();
  });

  it("keeps the server's HTML through a context change made in a transition, then takes it over", async () => {
    const html = await serverHtml();
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const served = container.querySelector("button");
    const { renderer, arrive } = lazyRenderer();
    const renderers = [renderer];
    const Unread = createContext(0);
    const tree = page(renderers);
    const at = (value: number) => (
      <Unread.Provider value={value}>{tree}</Unread.Provider>
    );

    const root = await act(async () => hydrateRoot(container, at(0)));
    await act(async () => startTransition(() => root.render(at(1))));
    expect(container.innerHTML).toBe(html);

    await act(async () => arrive());
    expect(container.querySelector("button")).toBe(served);
    await act(async () => served?.click());
    expect(served?.textContent).toBe("clicks 1");

    act(() => root.unmount());
    container.remove();
  });

  it("draws the view for an update that reached the boundary before the component", async () => {
    const html = await serverHtml();
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const { renderer, arrive } = lazyRenderer();

    const root = await act(async () =>
      hydrateRoot(container, page([renderer])),
    );
    await act(async () => root.render(page([renderer], "taps")));
    await act(async () => arrive());
    expect(container.querySelector("button")?.textContent).toBe("taps 0");

    act(() => root.unmount());
    container.remove();
  });

  it("settles a view mounted after hydration inside one synchronous act(), as a dialog mounts it", async () => {
    function Settling({ source }: ContentRendererProps) {
      const [settled, setSettled] = useState(false);
      useEffect(() => setSettled(true), []);
      return (
        <span data-settled={settled}>
          {source.kind === "inline" ? source.text : source.name}
        </span>
      );
    }
    function MountedLate({ children }: { children: ReactNode }) {
      const [mounted, setMounted] = useState(false);
      useLayoutEffect(() => setMounted(true), []);
      return mounted ? children : null;
    }
    const html = await serverHtml(Settling);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const { renderer, arrive } = lazyRenderer(Settling);
    const renderers = [renderer];
    // Hydrating, the view suspends on this fetch; a view that mounts once it has arrived has
    // nothing to answer for, and calls no use() that would stop act() flushing.
    const root = await act(async () => hydrateRoot(container, page(renderers)));
    await act(async () => arrive());
    act(() => root.unmount());
    container.remove();

    const late = render(
      <ContentRenderers renderers={renderers}>
        <MountedLate>
          <Content
            source={{ kind: "inline", text: "hi" }}
            placement="document"
          />
        </MountedLate>
      </ContentRenderers>,
    );
    expect(
      late.container
        .querySelector("[data-settled]")
        ?.getAttribute("data-settled"),
    ).toBe("true");
  });
});
