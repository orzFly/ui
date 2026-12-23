import { writeClipboard } from "@orz/ui/lib/clipboard";
import type { ContentRenderer, ContentSource } from "@orz/ui-content";
import {
  Content,
  ContentRenderers,
  ContentTitleBarCopy,
  preloadRenderers,
  useContentTitleBar,
  useSourceText,
} from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  attachmentCard,
} from "@orz/ui-content/attachment";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { emlContent, MAIL_PREVIEW_MAX_BYTES } from "../src/index.ts";

beforeAll(() => preloadRenderers([emlContent]));

vi.mock("@orz/ui/lib/clipboard", () => ({
  writeClipboard: vi.fn(async () => true),
}));

/** Whether postal-mime's chunk fails to arrive. */
const chunk = vi.hoisted(() => ({ fails: false }));

vi.mock("../src/load-postal-mime.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../src/load-postal-mime.ts")>();
  return {
    loadPostalMime: () =>
      chunk.fails
        ? Promise.reject(
            new Error("Failed to fetch dynamically imported module"),
          )
        : actual.loadPostalMime(),
  };
});

const RAW = [
  "From: alice <noreply@example.com>",
  "Subject: Hello",
  "Content-Type: text/plain",
  "",
  "Body text",
].join("\r\n");

const RAW_URL = "https://app.example/raw/hello.eml";
const DOWNLOAD_URL = "https://app.example/download/hello.eml";

/** An 8bit body in iso-8859-1, as bytes: no UTF-8 decoding of them gives its words back. */
const LATIN1 = Uint8Array.from(
  [
    "From: alice <noreply@example.com>",
    "Subject: =?iso-8859-1?Q?R=E9sum=E9?=",
    "Content-Type: text/plain; charset=iso-8859-1",
    "Content-Transfer-Encoding: 8bit",
    "",
    "D\xE9j\xE0 vu, na\xEFve",
  ].join("\r\n"),
  (c) => c.charCodeAt(0),
);

const eml = (extra: Partial<Extract<ContentSource, { kind: "file" }>> = {}) =>
  ({
    kind: "file",
    name: "hello.eml",
    mime: "application/octet-stream",
    url: "https://app.example/files/hello.eml",
    ...extra,
  }) satisfies ContentSource;

afterEach(() => {
  vi.unstubAllGlobals();
  chunk.fails = false;
});

function draw(source: ContentSource) {
  return render(
    <ContentRenderers renderers={[emlContent]}>
      <Content source={source} placement="viewer" />
    </ContentRenderers>,
  );
}

describe("emlContent.accepts", () => {
  it.each([
    ["a .eml with a url, in the viewer", eml(), "viewer", true],
    [
      "message/rfc822 by load alone",
      eml({
        name: "fwd",
        mime: "message/rfc822",
        url: undefined,
        load: async () => RAW,
      }),
      "viewer",
      true,
    ],
    [
      "a .eml by rawUrl alone",
      eml({ url: undefined, rawUrl: RAW_URL }),
      "viewer",
      true,
    ],
    ["a .eml in a document", eml(), "document", true],
    ["a deleted .eml", eml({ deleted: true }), "viewer", false],
    [
      "a .eml with neither url nor load",
      eml({ url: undefined }),
      "viewer",
      false,
    ],
    [
      "a .eml with only a downloadUrl",
      eml({ url: undefined, downloadUrl: DOWNLOAD_URL }),
      "viewer",
      false,
    ],
    [
      "a .eml declared text/plain",
      eml({ mime: "text/plain" }),
      "viewer",
      false,
    ],
    ["a patch", eml({ name: "fix.patch" }), "viewer", false],
    ["inline text", { kind: "inline", text: RAW }, "viewer", false],
  ] as const)("%s: %s", (_, source, placement, accepted) => {
    expect(emlContent.accepts(source as ContentSource, placement)).toBe(
      accepted,
    );
  });
});

describe("emlContent", () => {
  it("fetches the file's bytes and draws the message", async () => {
    const fetch = vi.fn(async () => new Response(RAW));
    vi.stubGlobal("fetch", fetch);
    draw(eml());
    expect((await screen.findByRole("heading")).textContent).toBe("Hello");
    expect(fetch).toHaveBeenCalledWith(
      "https://app.example/files/hello.eml",
      expect.anything(),
    );
    expect(
      screen.getByRole("region", { name: "Message text" }).textContent,
    ).toBe("Body text");
  });

  it("draws the wait until the view arrives, when nothing fetched it ahead", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(RAW)),
    );
    // A copy is a renderer of its own, which nothing has fetched yet.
    const { container } = render(
      <ContentRenderers renderers={[{ ...emlContent }]}>
        <Content source={eml()} placement="viewer" />
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect((await screen.findByRole("heading")).textContent).toBe("Hello");
  });

  it("draws the wait for a pending file, and fetches nothing", async () => {
    const fetch = vi.fn(async () => new Response(RAW));
    vi.stubGlobal("fetch", fetch);
    const { container } = draw(eml({ pending: true }));
    await act(async () => {});
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads the text from load when there is no url", async () => {
    draw(eml({ url: undefined, load: async () => RAW }));
    expect((await screen.findByRole("heading")).textContent).toBe("Hello");
  });

  it("fetches the bytes from rawUrl rather than url", async () => {
    const fetch = vi.fn(async () => new Response(RAW));
    vi.stubGlobal("fetch", fetch);
    draw(eml({ rawUrl: RAW_URL, downloadUrl: DOWNLOAD_URL }));
    expect((await screen.findByRole("heading")).textContent).toBe("Hello");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(RAW_URL, expect.anything());
  });

  it.each([
    ["url", eml()],
    ["rawUrl", eml({ url: undefined, rawUrl: RAW_URL })],
  ])(
    "keeps an 8bit body in its own charset, read as bytes from %s before load",
    async (_, source) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(LATIN1)),
      );
      // The text an app's load gives once the bytes went through UTF-8.
      const load = async () => new TextDecoder().decode(LATIN1);
      draw({ ...source, load });
      expect((await screen.findByRole("heading")).textContent).toBe("Résumé");
      expect(
        screen.getByRole("region", { name: "Message text" }).textContent,
      ).toBe("Déjà vu, naïve");
    },
  );

  it("links the download from downloadUrl when it cannot read the message", async () => {
    const fetch = vi.fn(async () => new Response("nothing to see"));
    vi.stubGlobal("fetch", fetch);
    draw(eml({ rawUrl: RAW_URL, downloadUrl: DOWNLOAD_URL }));
    expect(await screen.findByText("Couldn't read this message.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "hello.eml" }).getAttribute("href"),
    ).toBe(DOWNLOAD_URL);
    expect(fetch).toHaveBeenCalledWith(RAW_URL, expect.anything());
  });

  it("offers the download, without fetching, past the size limit", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    draw(eml({ size: MAIL_PREVIEW_MAX_BYTES + 1 }));
    expect(
      screen.getByText("Too large to preview — download to view."),
    ).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says why a fetch failed and tries again on Retry", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("", { status: 503, statusText: "Service Unavailable" }),
      )
      .mockResolvedValueOnce(new Response(RAW));
    vi.stubGlobal("fetch", fetch);
    draw(eml());
    expect(await screen.findByText("503 Service Unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect((await screen.findByRole("heading")).textContent).toBe("Hello");
  });

  it("says when the parser does not load, links the download, and loads it again on Retry", async () => {
    chunk.fails = true;
    vi.stubGlobal("fetch", async () => new Response(RAW));
    draw(eml());
    expect(
      await screen.findByText("Couldn't load the mail reader."),
    ).toBeTruthy();
    expect(
      screen.getByText("Failed to fetch dynamically imported module"),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "hello.eml" }).getAttribute("download"),
    ).toBe("hello.eml");
    chunk.fails = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect((await screen.findByRole("heading")).textContent).toBe("Hello");
  });

  it("says it cannot read a file that is no message, and links the download", async () => {
    vi.stubGlobal("fetch", async () => new Response("nothing to see"));
    draw(eml());
    expect(await screen.findByText("Couldn't read this message.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "hello.eml" }).getAttribute("download"),
    ).toBe("hello.eml");
  });
});

describe("emlContent in a card", () => {
  // Its plain part base64, as a mail client sends it, and an HTML part beside it.
  const MULTI = [
    "From: alice <noreply@example.com>",
    "Subject: Hello",
    "MIME-Version: 1.0",
    'Content-Type: multipart/alternative; boundary="b"',
    "",
    "--b",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    "Qm9keSB0ZXh0",
    "--b",
    "Content-Type: text/html; charset=utf-8",
    "",
    "<p>Body <b>text</b></p>",
    "--b--",
  ].join("\r\n");

  /** Stands in for `codeContent`: the message's text as read, lending its Copy. */
  const code: ContentRenderer = {
    name: "code",
    accepts: (source) => source.kind === "file",
    Component: function Code({ source }) {
      const text = useSourceText(source);
      const slot = useContentTitleBar(source);
      return (
        <>
          {slot !== undefined && (
            <ContentTitleBarCopy slot={slot} text={text.text} />
          )}
          <pre data-testid="code">{text.text}</pre>
        </>
      );
    },
  };

  function drawCard(source: ContentSource) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(MULTI)),
    );
    return render(
      <ContentRenderers renderers={[attachmentCard(), emlContent, code]}>
        <AttachmentViewerProvider>
          <Content source={source} placement="document" />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
  }

  const header = (container: HTMLElement) =>
    container.querySelector(
      "[data-slot=content-frame] [data-slot=content-header]",
    ) as HTMLElement;
  const named = (root: HTMLElement) =>
    [...root.querySelectorAll("button, a")]
      // Not what the bar holds out of sight to measure.
      .filter((el) => !el.closest("[data-toolbar-internal], [inert]"))
      .map((el) => el.getAttribute("aria-label") ?? el.textContent);

  it("waits in a card under one placeholder, for its bytes and then for its reading", async () => {
    const { container } = drawCard(eml({ size: MULTI.length }));
    const seen = new Set<string>();
    for (let i = 0; i < 200 && !container.querySelector("article"); i++) {
      seen.add(
        container.querySelector("[data-slot=content-loading]") === null
          ? (container.querySelector("[data-slot=document-card-body]")
              ?.textContent ?? "")
          : "placeholder",
      );
      await act(() => new Promise((done) => setTimeout(done, 5)));
    }
    expect(container.querySelector("article")).not.toBeNull();
    expect([...seen]).toEqual(["placeholder"]);
  });

  it("is drawn in a card as the message, its format switch and Source in the header", async () => {
    const { container } = drawCard(eml({ size: MULTI.length }));
    expect((await screen.findByRole("heading")).textContent).toBe("Hello");
    const head = header(container);
    expect(head.textContent).toContain("hello.eml");
    const source = within(head).getByRole("button", { name: "Source" });
    expect(source.getAttribute("aria-pressed")).toBe("false");
    // The view's own tools, Source, then the card's.
    expect(named(head).slice(1)).toEqual([
      "Plain text",
      "HTML",
      "Source",
      "Download",
      "Open in the viewer",
      "Copy",
    ]);
    // Not drawn to the pane's height: the card cuts it, as it cuts a document.
    const body = screen.getByRole("heading").closest("article")
      ?.parentElement as HTMLElement;
    expect(body.style.height).toBe("");
  });

  it("offers the download from downloadUrl, and reads the message and its source from rawUrl", async () => {
    const { container } = drawCard(
      eml({ size: MULTI.length, rawUrl: RAW_URL, downloadUrl: DOWNLOAD_URL }),
    );
    expect((await screen.findByRole("heading")).textContent).toBe("Hello");
    const head = header(container);
    expect(
      within(head).getByRole("link", { name: "Download" }).getAttribute("href"),
    ).toBe(DOWNLOAD_URL);
    expect(
      within(head)
        .getByRole("link", { name: "hello.eml" })
        .getAttribute("href"),
    ).toBe("https://app.example/files/hello.eml");
    fireEvent.click(within(head).getByRole("button", { name: "Source" }));
    await waitFor(() =>
      expect(screen.getByTestId("code").textContent).toBe(MULTI),
    );
    const fetched = vi.mocked(fetch).mock.calls.map(([url]) => url);
    expect(new Set(fetched)).toEqual(new Set([RAW_URL]));
  });

  it("switches to the message as sent, encoded parts and all, without its format switch", async () => {
    const { container } = drawCard(eml({ size: MULTI.length }));
    await screen.findByRole("heading");
    const head = header(container);
    fireEvent.click(within(head).getByRole("button", { name: "Source" }));
    const code = await screen.findByTestId("code");
    await waitFor(() => expect(code.textContent).toBe(MULTI));
    expect(code.textContent).toContain("Qm9keSB0ZXh0");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(within(head).queryByText("Plain text")).toBeNull();
    expect(
      within(head)
        .getByRole("button", { name: "Source" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("copies the message as sent from either view", async () => {
    const { container } = drawCard(eml({ size: MULTI.length }));
    await screen.findByRole("heading");
    const head = header(container);
    vi.mocked(writeClipboard).mockClear();
    await act(async () => {
      fireEvent.click(within(head).getByRole("button", { name: "Copy" }));
    });
    expect(writeClipboard).toHaveBeenLastCalledWith(MULTI);
    fireEvent.click(within(head).getByRole("button", { name: "Source" }));
    await waitFor(() =>
      expect(screen.getByTestId("code").textContent).toBe(MULTI),
    );
    await act(async () => {
      fireEvent.click(within(head).getByRole("button", { name: "Copy" }));
    });
    expect(writeClipboard).toHaveBeenLastCalledWith(MULTI);
  });

  it("says a message past the size limit is too large, with nothing to switch to", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { container } = render(
      <ContentRenderers renderers={[attachmentCard(), emlContent, code]}>
        <Content
          source={eml({ size: MAIL_PREVIEW_MAX_BYTES + 1 })}
          placement="document"
        />
      </ContentRenderers>,
    );
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
    expect(
      within(header(container)).queryByRole("button", { name: "Source" }),
    ).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("offers Source in the viewer too", async () => {
    const { container } = drawCard(eml({ size: MULTI.length }));
    await screen.findByRole("heading");
    fireEvent.click(
      within(header(container)).getByLabelText("Open in the viewer"),
    );
    const dialog = screen.getByRole("dialog");
    expect(
      await within(dialog).findByRole("heading", { name: "Hello" }),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Source" }));
    await waitFor(() =>
      expect(within(dialog).getByTestId("code").textContent).toBe(MULTI),
    );
  });

  it("opens the viewer on the message as sent when the card shows it", async () => {
    const { container } = drawCard(eml({ size: MULTI.length }));
    await screen.findByRole("heading");
    const head = header(container);
    fireEvent.click(within(head).getByRole("button", { name: "Source" }));
    await screen.findByTestId("code");
    fireEvent.click(within(head).getByLabelText("Open in the viewer"));
    const dialog = screen.getByRole("dialog");
    await waitFor(() =>
      expect(within(dialog).getByTestId("code").textContent).toBe(MULTI),
    );
    expect(
      within(dialog)
        .getByRole("button", { name: "Source" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("is the message as sent where no card frames it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(MULTI)),
    );
    render(
      <ContentRenderers renderers={[emlContent, code]}>
        <Content source={eml()} placement="document" />
      </ContentRenderers>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("code").textContent).toBe(MULTI),
    );
    expect(screen.queryByRole("heading")).toBeNull();
  });
});
