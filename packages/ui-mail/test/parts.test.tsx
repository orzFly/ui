import { Content, ContentRenderers, preloadRenderers } from "@orz/ui-content";
import {
  audioContent,
  type FileSource,
  htmlContent,
  imageContent,
  pdfContent,
  videoContent,
} from "@orz/ui-content/attachment";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  emlContent,
  MailMessage,
  type MailMessageProps,
} from "../src/index.ts";
import { svgPicture } from "../src/picture.ts";

const RENDERERS = [
  imageContent(),
  // What an app that serves its files from a site of their own may give every file.
  htmlContent({ sandbox: () => "allow-scripts allow-same-origin" }),
  pdfContent(),
  videoContent(),
  audioContent(),
  emlContent(),
];
beforeAll(() => preloadRenderers(RENDERERS));

/** Every object URL made, and what it holds. */
const blobs = new Map<string, Blob>();
const { createObjectURL } = URL;
beforeEach(() => {
  blobs.clear();
  URL.createObjectURL = (blob: Blob) => {
    const url = createObjectURL.call(URL, blob);
    blobs.set(url, blob);
    return url;
  };
  // happy-dom fetches no object URL, which is how a message within the message is read.
  vi.stubGlobal("fetch", async (url: string) => new Response(blobs.get(url)));
});
afterEach(() => {
  URL.createObjectURL = createObjectURL;
  vi.unstubAllGlobals();
});

const SCRIPT = "<script>parent.sender</script>";
const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><image href="https://example.com/a.png"/><script>parent.sender</script></svg>';

type Part = { name: string; type?: string; body?: string; id?: string };

const mail = (parts: Part[], html = "<p>Hello</p>") =>
  [
    "From: alice <noreply@example.com>",
    "Subject: Report",
    'Content-Type: multipart/mixed; boundary="b"',
    "",
    "--b",
    "Content-Type: text/html",
    "",
    html,
    ...parts.flatMap(({ name, type, body = SCRIPT, id }) => [
      "--b",
      ...(type === undefined ? [] : [`Content-Type: ${type}`]),
      `Content-Disposition: attachment; filename="${name}"`,
      ...(id === undefined ? [] : [`Content-ID: <${id}>`]),
      "Content-Transfer-Encoding: base64",
      "",
      btoa(body),
    ]),
    "--b--",
    "",
  ].join("\r\n");

async function draw(raw: string, viewHref?: MailMessageProps["viewHref"]) {
  render(
    <ContentRenderers renderers={RENDERERS}>
      <MailMessage raw={raw} viewHref={viewHref} />
    </ContentRenderers>,
  );
  await screen.findByRole("article");
  await screen.findAllByRole("link");
}

/** The link that saves a part, and the one its name or its picture is. */
function linksOf(name: string, root: HTMLElement = document.body) {
  const saves = within(root).getByRole("link", { name: `download ${name}` });
  const row = [...root.querySelectorAll("section a:not([download])")].find(
    (a) => a.textContent?.includes(name),
  );
  return { saves: saves as HTMLAnchorElement, link: row as HTMLAnchorElement };
}

/** Every address on the page: what a link, an image or a frame can be opened from by itself. */
const addresses = () =>
  [...document.querySelectorAll("[href], [src]")]
    .map((el) => el.getAttribute("href") ?? el.getAttribute("src") ?? "")
    .filter((url) => /^(?:blob|data):/.test(url));

/** The types a browser runs nothing of a file's from, whoever wrote the file. */
const QUIET =
  /^(?:application\/octet-stream|application\/pdf|text\/plain(?:;charset=utf-8)?|image\/png|audio\/mpeg|video\/mp4)$/;

/** An SVG of ours that holds the sender's as an image, which runs and fetches nothing. */
const FRAMED =
  /^data:image\/svg\+xml,%3Csvg(?:%20\w+%3D%22[^%]*%22|%20xmlns%3D%22http%3A%2F%2Fwww\.w3\.org%2F2000%2Fsvg%22)*%20style%3D%22background%3Aurl\(data:image\/svg\+xml;base64,[\w+/=]+\)[^>]*%2F%3E$/;

/** Says why an address opened as a page of its own would run the sender's script or ask its host. */
async function harm(url: string): Promise<string | null> {
  if (url.startsWith("data:")) {
    return FRAMED.test(url) ? null : `an SVG that is not in ours: ${url}`;
  }
  const blob = blobs.get(url);
  if (blob === undefined) return `${url} is no address made here`;
  if (QUIET.test(blob.type)) return null;
  if (blob.type !== "text/html") return `served as ${blob.type || "no type"}`;
  const page = await blob.text();
  // Neither a tag of the sender's nor a frame that is not shut in.
  return /^<!doctype html><meta charset="utf-8">(?:<meta http-equiv="Content-Security-Policy" content="[^"<>]*">)?<title>[^<>]*<\/title><style>[^<>]*<\/style>(?:<iframe sandbox="allow-scripts" title="[^"<>]*" srcdoc="[^"<>]*"><\/iframe>|<img src="data:[^"<>]*" alt="[^"<>]*">)$/.test(
    page,
  )
    ? null
    : `a page that is not ours: ${page}`;
}

/** The sender's page, out of the frame of the page made around it. */
async function framed(url: string): Promise<string | undefined> {
  const page = (await blobs.get(url)?.text()) ?? "";
  return / srcdoc="([^"]*)"/
    .exec(page)?.[1]
    ?.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

const PARTS: Part[] = [
  { name: "report.html", type: "text/html" },
  { name: "shout.html", type: "TEXT/HTML; charset=utf-8" },
  { name: "by-name.html", type: "application/octet-stream" },
  { name: "page.xhtml", type: "application/xhtml+xml" },
  { name: "feed.xml", type: "text/xml" },
  { name: "data.xml", type: "application/xml" },
  { name: "news.rss", type: "application/rss+xml" },
  { name: "style.xsl", type: "text/xsl" },
  { name: "logo.svg", type: "image/svg+xml", body: PICTURE },
  { name: "named.png", type: "image/svg+xml", body: PICTURE },
  { name: "by-name.svg", type: "application/octet-stream", body: PICTURE },
  { name: "broken.svg", type: "image/svg+xml", body: `${PICTURE}<` },
  { name: "untyped.bin" },
  { name: "any.bin", type: "*/*" },
  { name: "accent.bin", type: "application/x-\u00e9" },
  { name: "new.bin", type: "application/x-not-invented-yet" },
  { name: "odd.png", type: "image/x+xml" },
  { name: "odd.mp4", type: "video/x+xml" },
  { name: "odd.mp3", type: "audio/x+xml" },
  { name: "not.pdf", type: "application/octet-stream" },
  { name: "shot.png", type: "image/png" },
  { name: "clip.mp4", type: "video/mp4" },
  { name: "song.mp3", type: "audio/mpeg" },
  { name: "notes.txt", type: "text/plain" },
  { name: "fwd.eml", type: "message/rfc822" },
];

describe("a part's addresses", () => {
  it.each(PARTS)(
    "run no script of the sender's as the app, opened as a page: $name as $type",
    async (part) => {
      await draw(mail([part]));
      const { link } = linksOf(part.name);
      // The list alone, then the viewer over it where the part opens in one.
      const seen = new Set(addresses());
      fireEvent.click(link);
      for (const url of addresses()) seen.add(url);
      expect(seen.size).toBeGreaterThan(0);
      expect(await Promise.all([...seen].map(harm))).toEqual(
        [...seen].map(() => null),
      );
    },
  );

  it("are saved from one no browser shows, which holds the bytes as sent", async () => {
    for (const part of PARTS) {
      await draw(mail([part]));
      const saved = blobs.get(linksOf(part.name).saves.href);
      expect(saved?.type).toBe("application/octet-stream");
      expect(await saved?.text()).toBe(part.body ?? SCRIPT);
      cleanup();
    }
  });

  it("show in a tab what a browser can, and save the rest", async () => {
    const tab = async (part: Part) => {
      await draw(mail([part]));
      const type = blobs.get(linksOf(part.name).link.href)?.type;
      cleanup();
      return type;
    };
    expect(await tab({ name: "a.html", type: "text/html" })).toBe("text/html");
    expect(
      await tab({ name: "a.svg", type: "image/svg+xml", body: PICTURE }),
    ).toBe("text/html");
    expect(await tab({ name: "a.pdf", type: "application/octet-stream" })).toBe(
      "application/pdf",
    );
    expect(await tab({ name: "a.patch", type: "text/x-patch" })).toBe(
      "text/plain;charset=utf-8",
    );
    expect(await tab({ name: "a.zip", type: "application/zip" })).toBe(
      "application/octet-stream",
    );
  });

  it("frame an HTML part in the viewer in a page of ours, whatever sandbox the app gives", async () => {
    await draw(mail([{ name: "report.html", type: "text/html" }]));
    fireEvent.click(linksOf("report.html").link);
    const viewer = await screen.findByRole("dialog");
    const src = viewer.querySelector("iframe")?.getAttribute("src") ?? "";
    const page = (await framed(src)) ?? "";
    expect(page.startsWith('<base href="about:srcdoc">')).toBe(true);
    expect(page).toContain(SCRIPT);
  });

  it("keep an HTML part to what it brings itself in the viewer, and not in a tab", async () => {
    const ICON = "data:image/png;base64,AAAA";
    const hosts = (html: string) =>
      `<link rel="preconnect" href="https://example.com/"><link rel="stylesheet" href="//example.com/a.css"><link rel="icon" href="${ICON}"><meta http-equiv="Refresh" content="0;url=https://example.com/"><iframe src="https://example.com/"></iframe><iframe src="${ICON}"></iframe>${html}`;
    const inner = hosts("").replace(/"/g, "&quot;");
    const body = hosts(
      `<iframe srcdoc="${inner}"></iframe><template shadowrootmode="open">${hosts("")}</template>${SCRIPT}`,
    );
    await draw(mail([{ name: "report.html", type: "text/html", body }]));
    const { link } = linksOf("report.html");
    fireEvent.click(link);
    const viewer = await screen.findByRole("dialog");
    const page = async (url: string) => (await blobs.get(url)?.text()) ?? "";
    const shown = viewer.querySelector("iframe")?.src ?? "";
    // Before the frame, which inherits it.
    expect(/^(.*?)<iframe/.exec(await page(shown))?.[1]).toContain(
      `<meta http-equiv="Content-Security-Policy" content="default-src data: blob: 'unsafe-inline' 'unsafe-eval'">`,
    );
    const preview = (await framed(shown)) ?? "";
    expect(preview).not.toContain("example.com");
    expect(preview).toContain(SCRIPT);
    // The page, the frame it writes out and the template.
    expect(preview.split(`rel="icon"`)).toHaveLength(3);
    expect(preview.split("rel=&quot;icon&quot;")).toHaveLength(2);
    expect(preview.split(ICON)).toHaveLength(7);
    // First of all, as the first "off" holds.
    expect(preview).toMatch(
      /^<base href="about:srcdoc"><meta http-equiv="x-dns-prefetch-control" content="off">/,
    );

    const tab = within(viewer).getByRole<HTMLAnchorElement>("link", {
      name: "Open in new tab",
    });
    for (const url of [link.href, tab.href]) {
      expect(await framed(url)).toBe(`<base href="about:srcdoc">${body}`);
      expect(await page(url)).not.toContain("Content-Security-Policy");
    }
  });

  it("frame an HTML part of any size, as Chromium loads no data: URL over 2 MB", async () => {
    const body = `${SCRIPT}${"x".repeat(3 * 1024 * 1024)}`;
    await draw(mail([{ name: "report.html", type: "text/html", body }]));
    const { link } = linksOf("report.html");
    expect(await framed(link.href)).toBe(`<base href="about:srcdoc">${body}`);
  });

  it("read an HTML part in the encoding it names, and keep its own base", async () => {
    // \xb1\xa8\xb8\xe6 in gb2312.
    const body = '<meta charset="gb2312"><base href="https://example.com/">';
    await draw(
      mail([
        { name: "a.html", type: "text/html", body: `${body}\xb1\xa8\xb8\xe6` },
      ]),
    );
    expect(await framed(linksOf("a.html").link.href)).toBe(
      `${body}\u62a5\u544a`,
    );
  });

  it("show a text part in a tab as the viewer reads it, whatever its encoding", async () => {
    await draw(
      mail([{ name: "a.txt", type: "text/plain", body: "D\xe9j\xe0 vu" }]),
    );
    const shown = blobs.get(linksOf("a.txt").link.href);
    expect(await shown?.text()).toBe("D\u00e9j\u00e0 vu");
  });

  it.each([
    ["its own", '<svg xmlns="http://www.w3.org/2000/svg"/>'],
    ["one of ours around it", PICTURE],
  ])(
    "draw an SVG from %s, in the list, the viewer and the body",
    async (_, svg) => {
      const url = svgPicture(new TextEncoder().encode(svg).buffer) ?? "";
      await draw(
        mail(
          [
            {
              name: "logo.svg",
              type: "image/svg+xml",
              body: svg,
              id: "logo@b",
            },
          ],
          '<img src="cid:logo@b">',
        ),
      );
      const { link } = linksOf("logo.svg");
      expect(link.querySelector("img")?.getAttribute("src")).toBe(url);
      expect(
        screen.getByTitle<HTMLIFrameElement>("Message").getAttribute("srcdoc"),
      ).toContain(`<img src="${url}">`);
      expect(await blobs.get(link.href)?.text()).toContain(`<img src="${url}"`);
      fireEvent.click(link);
      const viewer = await screen.findByRole("dialog");
      expect(viewer.querySelector("img")?.getAttribute("src")).toBe(url);
    },
  );

  it("hold for the parts of a message within the message", async () => {
    const inner = mail([
      { name: "inner.html", type: "text/html" },
      { name: "inner.svg", type: "image/svg+xml", body: PICTURE },
    ]);
    await draw(
      mail([
        { name: "fwd.eml", type: "application/octet-stream", body: inner },
      ]),
    );
    fireEvent.click(linksOf("fwd.eml").link);
    const viewer = await screen.findByRole("dialog");
    await within(viewer).findByText("inner.html");
    for (const name of ["inner.html", "inner.svg"]) {
      const { link, saves } = linksOf(name, viewer);
      expect(await harm(link.href)).toBeNull();
      expect(await harm(saves.href)).toBeNull();
    }
    const picture = linksOf("inner.svg", viewer).link.querySelector("img");
    expect(await harm(picture?.src ?? "")).toBeNull();
  });
});

describe("viewHref", () => {
  const viewHref = (part: FileSource) =>
    part.name.endsWith(".zip")
      ? undefined
      : `https://app.example/parts/${part.name}`;
  const at = (name: string) => `https://app.example/parts/${name}`;
  const INNER = mail([{ name: "inner.html", type: "text/html" }]);
  const FORWARD: Part = {
    name: "fwd.eml",
    type: "application/octet-stream",
    body: INNER,
  };
  const tabOf = (viewer: HTMLElement) =>
    within(viewer)
      .getByRole("link", { name: "Open in new tab" })
      .getAttribute("href");

  it("says where a part's link and the viewer's new tab go, and not what is shown or saved", async () => {
    await draw(
      mail([
        { name: "report.html", type: "text/html" },
        { name: "paper.pdf", type: "application/pdf" },
        { name: "shot.png", type: "image/png" },
      ]),
      viewHref,
    );
    for (const name of ["report.html", "paper.pdf", "shot.png"]) {
      const { link, saves } = linksOf(name);
      expect(link.href).toBe(at(name));
      expect(blobs.get(saves.href)?.type).toBe("application/octet-stream");
      fireEvent.click(link);
      const viewer = await screen.findByRole("dialog");
      expect(tabOf(viewer)).toBe(at(name));
      const shown = viewer.querySelector("iframe, img")?.getAttribute("src");
      expect(blobs.has(shown ?? "")).toBe(true);
      fireEvent.click(within(viewer).getByRole("button", { name: "Close" }));
    }
  });

  it("leaves a part it answers nothing for where it goes by itself", async () => {
    const parts: Part[] = [
      { name: "report.html", type: "text/html" },
      { name: "logs.zip", type: "application/zip" },
    ];
    await draw(mail(parts), viewHref);
    expect(linksOf("report.html").link.href).toBe(at("report.html"));
    const { link } = linksOf("logs.zip");
    expect(blobs.get(link.href)?.type).toBe("application/octet-stream");
  });

  it("holds in a message within the message, drawn by emlContent without one", async () => {
    await draw(mail([FORWARD]), viewHref);
    fireEvent.click(linksOf("fwd.eml").link);
    const viewer = await screen.findByRole("dialog");
    await within(viewer).findByText("inner.html");
    expect(linksOf("inner.html", viewer).link.href).toBe(at("inner.html"));
  });

  it("is emlContent's too, at every depth", async () => {
    const renderers = [emlContent({ viewHref })];
    await preloadRenderers(renderers);
    render(
      <ContentRenderers renderers={renderers}>
        <Content
          source={{
            kind: "file",
            name: "outer.eml",
            mime: "message/rfc822",
            load: async () => mail([FORWARD]),
          }}
          placement="viewer"
        />
      </ContentRenderers>,
    );
    await screen.findByText("fwd.eml");
    const { link } = linksOf("fwd.eml");
    expect(link.href).toBe(at("fwd.eml"));
    fireEvent.click(link);
    const viewer = await screen.findByRole("dialog");
    await within(viewer).findByText("inner.html");
    expect(linksOf("inner.html", viewer).link.href).toBe(at("inner.html"));
  });
});
