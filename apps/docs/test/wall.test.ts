import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { chromiumArgs, findChromium } from "../../../scripts/chromium.ts";
import { serve } from "../../../scripts/static-server.ts";
import {
  type DemoPage,
  demoPages,
  descOf,
  pictureProblems,
  readDesc,
  wallShots,
} from "../scripts/wall.ts";
import {
  backgroundPlacement,
  cssUrls,
  dropShadows,
  escapeXml,
  fontWeights,
  pageScript,
  rootSelector,
  scopeShadowSelector,
  splitSelectors,
  stripPseudo,
  viewportUnits,
} from "../scripts/wall-page.ts";
import { picturesOf } from "../src/demos/demo-pictures.ts";

describe("findChromium", () => {
  const dir = mkdtempSync(join(tmpdir(), "orz-wall-"));
  const bin = (name: string) => {
    const path = join(dir, name);
    writeFileSync(path, "#!/bin/sh\n");
    chmodSync(path, 0o755);
    return path;
  };
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("takes CHROMIUM as the path, and an empty CHROMIUM as none", () => {
    expect(findChromium({ CHROMIUM: "/opt/chrome", PATH: dir })).toBe(
      "/opt/chrome",
    );
    bin("chromium");
    expect(findChromium({ CHROMIUM: "", PATH: dir })).toBeNull();
  });

  it("looks on PATH for chromium, chromium-browser and google-chrome, in that order", () => {
    const empty = mkdtempSync(join(tmpdir(), "orz-wall-empty-"));
    try {
      expect(findChromium({ PATH: empty })).toBeNull();
      const chrome = mkdtempSync(join(tmpdir(), "orz-wall-chrome-"));
      try {
        const path = join(chrome, "google-chrome");
        writeFileSync(path, "#!/bin/sh\n");
        chmodSync(path, 0o755);
        expect(findChromium({ PATH: [empty, chrome].join(delimiter) })).toBe(
          path,
        );
        const chromium = bin("chromium");
        expect(
          findChromium({ PATH: [empty, dir, chrome].join(delimiter) }),
        ).toBe(chromium);
      } finally {
        rmSync(chrome, { recursive: true, force: true });
      }
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  it("passes over a file it cannot run", () => {
    const plain = mkdtempSync(join(tmpdir(), "orz-wall-plain-"));
    try {
      writeFileSync(join(plain, "chromium"), "");
      expect(findChromium({ PATH: plain })).toBeNull();
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  });
});

describe("chromiumArgs", () => {
  // A CI runner's AppArmor leaves Chromium no sandbox to start; a developer's machine keeps it.
  it("drops the sandbox under CI only", () => {
    const args = (env: Record<string, string | undefined>) =>
      chromiumArgs({ profileDir: "/p", pointer: "fine", env });
    expect(args({ CI: "true" })).toContain("--no-sandbox");
    expect(args({ CI: "1" })).toContain("--no-sandbox");
    for (const CI of [undefined, "", "0", "false"]) {
      expect(args({ CI }), `CI=${CI}`).not.toContain("--no-sandbox");
    }
    expect(args({})).toEqual(
      expect.arrayContaining(["--headless=new", "--user-data-dir=/p"]),
    );
    expect(args({}).at(-1)).toBe("about:blank");
  });
});

describe("serve", () => {
  it("answers under its base only, as the site built for it is served", async () => {
    const dir = mkdtempSync(join(tmpdir(), "orz-wall-site-"));
    mkdirSync(join(dir, "demos/mail"), { recursive: true });
    writeFileSync(join(dir, "demos/mail/index.html"), "<p>mail</p>");
    writeFileSync(join(dir, "demos/mail.svg"), "<svg/>");
    const { url, server } = await serve(dir, { port: 0, base: "/ui/" });
    try {
      const get = (path: string) =>
        fetch(url + path, { redirect: "manual" }).then(async (res) => [
          res.status,
          res.headers.get("content-type") ?? res.headers.get("location"),
          res.status === 200 ? await res.text() : "",
        ]);
      expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(await get("/ui/demos/mail/")).toEqual([
        200,
        "text/html",
        "<p>mail</p>",
      ]);
      expect(await get("/ui/demos/mail.svg")).toEqual([
        200,
        "image/svg+xml",
        "<svg/>",
      ]);
      expect(await get("/ui/demos/mail")).toEqual([301, "/ui/demos/mail/", ""]);
      expect((await get("/demos/mail/"))[0]).toBe(404);
      expect((await get("/ui/../etc/passwd"))[0]).toBe(404);
    } finally {
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("wallShots", () => {
  const pages: DemoPage[] = [
    {
      dir: "mail",
      meta: { title: "Mail", look: { theme: "kabushiki", mode: "light" } },
    },
    { dir: "releases", meta: { title: "Releases", look: "site" } },
  ];

  it("takes each demo for a desktop and a phone, and the lead light and dark", () => {
    expect(
      wallShots(pages).map(({ file, size, pointer, look }) => [
        file,
        size.join("×"),
        pointer,
        `${look.theme} ${look.mode}`,
      ]),
    ).toEqual([
      ["mail.svg", "1440×900", "fine", "kabushiki light"],
      ["mail-phone.svg", "390×844", "coarse", "kabushiki light"],
      ["releases.svg", "1440×1040", "fine", "default light"],
      ["releases-dark.svg", "1440×1040", "fine", "default dark"],
      ["releases-phone.svg", "390×844", "coarse", "default light"],
      ["releases-phone-dark.svg", "390×844", "coarse", "default dark"],
    ]);
  });

  it("keeps a style in the look", () => {
    expect(
      picturesOf("settings", {
        theme: "windows-standard",
        mode: "light",
        style: "raymond",
      })[0]?.look,
    ).toEqual({ theme: "windows-standard", mode: "light", style: "raymond" });
  });

  it("refuses a demo with no look", () => {
    expect(() => wallShots([{ dir: "new", meta: { title: "New" } }])).toThrow(
      /new\.mdx: no meta\.look/,
    );
  });

  it("reads every demo page", () => {
    expect(demoPages().map(({ dir }) => dir)).toContain("releases");
    expect(demoPages().map(({ dir }) => dir)).not.toContain("index");
  });
});

describe("the picture's desc", () => {
  it("reads back what was written, through XML's escapes", () => {
    const [shot] = wallShots([
      {
        dir: "mail",
        meta: { title: "Mail", look: { theme: "kabushiki", mode: "light" } },
      },
    ]);
    if (!shot) throw new Error("no shot");
    const desc = descOf(shot, { commit: "abc1234", date: "2026-12-02" });
    expect(desc).toEqual({
      by: "apps/docs/scripts/wall.ts",
      demo: "mail",
      look: { theme: "kabushiki", mode: "light" },
      size: [1440, 900],
      commit: "abc1234",
      date: "2026-12-02",
    });
    const svg = `<svg width="1440" height="900"><desc>${escapeXml(JSON.stringify(desc))}</desc></svg>`;
    expect(readDesc(svg)).toEqual(desc);
    expect(readDesc("<svg></svg>")).toBeNull();
  });
});

describe("pictureProblems", () => {
  const good = `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844"><foreignObject><html><img src="data:image/png;base64,AA"/><style>a{background:url("data:x")}b{fill:url(#g)}</style></html></foreignObject></svg>`;

  it("passes a picture that stands on its own", () => {
    expect(pictureProblems(good, [390, 844])).toEqual([]);
  });

  it("names what would load from outside, or give the server away", () => {
    const bad = good
      .replace("data:image/png;base64,AA", "/demos/x.png")
      .replace('url("data:x")', "url(/fonts/a.woff2)")
      .replace("</html>", '<a href="http://127.0.0.1:5173/">x</a></html>');
    expect(pictureProblems(bad, [390, 844])).toEqual([
      "names the server it was taken from",
      "loads /demos/x.png",
      "loads /fonts/a.woff2 from its CSS",
    ]);
    expect(
      pictureProblems(
        good.replace(
          "</html>",
          '<a href="/@fs/repo/apps/fixtures/a.svg">a</a></html>',
        ),
        [390, 844],
      ),
    ).toEqual(["names the server it was taken from"]);
    expect(pictureProblems(good, [1440, 900])).toEqual([
      "is 390×844, not 1440×900",
    ]);
    expect(
      pictureProblems(
        good.replace("</html>", "<script></script></html>"),
        [390, 844],
      ),
    ).toEqual(["holds a <script>"]);
  });
});

describe("wall-page", () => {
  it("splits a selector list at its top-level commas only", () => {
    expect(splitSelectors(".a, .b > .c")).toEqual([".a", " .b > .c"]);
    expect(
      splitSelectors(
        String.raw`.bg-\[color-mix\(in_oklab\,red\,blue\)\],:is(.x, .y)`,
      ),
    ).toEqual([
      String.raw`.bg-\[color-mix\(in_oklab\,red\,blue\)\]`,
      ":is(.x, .y)",
    ]);
  });

  it("strips pseudo-elements, and leaves pseudo-classes and escaped colons", () => {
    expect(stripPseudo(".a:hover::before")).toBe(".a:hover");
    expect(stripPseudo("input::placeholder, li::marker")).toBe("input, li");
    expect(stripPseudo(".x::part(label) span:after")).toBe(".x span");
    expect(stripPseudo(":where(.divide-y > :not(:last-child))")).toBe(
      ":where(.divide-y > :not(:last-child))",
    );
    expect(stripPseudo(String.raw`.before\:x::before`)).toBe(
      String.raw`.before\:x`,
    );
  });

  it("writes viewport lengths as pixels of the page drawn", () => {
    expect(viewportUnits("height: calc(100dvh - 3.5rem)", 1440, 1000)).toBe(
      "height: calc(1000px - 3.5rem)",
    );
    expect(viewportUnits("width: 50vw; max-height: 85svh", 1440, 1000)).toBe(
      "width: 720px; max-height: 850px",
    );
    expect(viewportUnits("inline-size: 10vmin", 390, 844)).toBe(
      "inline-size: 39px",
    );
  });

  it("reads a face's weight as the range it covers", () => {
    expect(fontWeights("400")).toEqual([400, 400]);
    expect(fontWeights("200 800")).toEqual([200, 800]);
    expect(fontWeights("normal")).toEqual([400, 400]);
    expect(fontWeights("bold")).toEqual([700, 700]);
    expect(fontWeights("")).toEqual([1, 1000]);
  });

  it("puts :root on the page's <html> as well", () => {
    expect(rootSelector(":root")).toBe(":is(html,:root)");
    expect(rootSelector(":is(:root *)")).toBe(":is(:is(html,:root) *)");
    expect(rootSelector(String.raw`.x\:root`)).toBe(String.raw`.x\:root`);
  });

  it("scopes a shadow tree's rules to its host", () => {
    const scope = '[data-flat="1"]';
    expect(scopeShadowSelector(":host", scope)).toBe(scope);
    expect(scopeShadowSelector(":host([data-x]) pre", scope)).toBe(
      `${scope}[data-x] pre`,
    );
    expect(scopeShadowSelector(":host(:not(.a))", scope)).toBe(
      `${scope}:not(.a)`,
    );
    expect(scopeShadowSelector("::slotted(span)", scope)).toBe(
      `${scope}  span`,
    );
    expect(scopeShadowSelector("pre, code", scope)).toBe(
      `${scope} pre,${scope} code`,
    );
  });

  it("finds what CSS would fetch, and leaves data: and fragments", () => {
    expect(
      cssUrls(
        `a{background:url("/a.png")} b{mask:url('b.svg')} c{src:url(c.woff2)} d{fill:url(#g)} e{background:url(data:x)}`,
      ),
    ).toEqual(["/a.png", "b.svg", "c.woff2"]);
  });

  it("reads a filter of drop shadows as SVG's, and nothing else", () => {
    expect(dropShadows("drop-shadow(rgb(185, 185, 185) 1px 2px 2px)")).toEqual([
      { color: "rgb(185, 185, 185)", dx: 1, dy: 2, deviation: 2 },
    ]);
    expect(
      dropShadows(
        "drop-shadow(rgba(0, 0, 0, 0.5) 0px 1px 0px) drop-shadow(red -1px 0px)",
      ),
    ).toEqual([
      { color: "rgba(0, 0, 0, 0.5)", dx: 0, dy: 1, deviation: 0 },
      { color: "red", dx: -1, dy: 0, deviation: 0 },
    ]);
    expect(dropShadows("none")).toBeNull();
    expect(dropShadows("drop-shadow(red 1px 1px 1px) blur(2px)")).toBeNull();
  });

  it("places a background picture by its position and size", () => {
    const box = { width: 13, height: 13 };
    const tick = { width: 7, height: 7 };
    expect(backgroundPlacement(box, tick, "50% 50%", "auto")).toEqual({
      x: 3,
      y: 3,
      width: 7,
      height: 7,
    });
    expect(backgroundPlacement(box, tick, "0px 100%", "10px 4px")).toEqual({
      x: 0,
      y: 9,
      width: 10,
      height: 4,
    });
    expect(backgroundPlacement(box, tick, "50% 50%", "contain")).toBeNull();
    expect(
      backgroundPlacement(box, tick, "calc(50% + 1px) 0px", "auto"),
    ).toBeNull();
  });

  it("makes one expression of its functions", () => {
    const script = pageScript({
      part: "[data-demo-preview]",
      box: { x: 0, y: 102, width: 1440, height: 900 },
      desc: '{"demo":"mail"}',
    });
    expect(() => new Function(`return ${script}`)).not.toThrow();
    expect(script).toContain('"desc":"{\\"demo\\":\\"mail\\"}"');
  });
});
