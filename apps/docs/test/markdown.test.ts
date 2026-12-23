import demoApis from "virtual:orz-demo-api";
import { describe, expect, it } from "vitest";
import { shortName } from "../../../packages/ui/src/names/hash.ts";
import { pageMarkdown } from "../scripts/markdown.ts";
import { leadClause } from "../src/demos/demo-wall.tsx";
import { render } from "../src/entry-server.tsx";
import { installOf } from "../src/mdx.tsx";
import { demosShowing, pages } from "../src/pages.ts";
import { storybookHref } from "../src/routes.ts";

const META = { title: "Forms", description: "A column of labelled fields." };

const page = (body: string) =>
  `<html><body><nav><a href="/ui/start/">Start</a></nav><article data-pagefind-body>${body}</article></body></html>`;

describe("pageMarkdown", () => {
  it("keeps the indexed body only, with what search skips left out", async () => {
    const md = await pageMarkdown(
      page(
        `<h1>Forms</h1><p>Body text.</p><div data-pagefind-ignore><button>Pointer</button></div>`,
      ),
      META,
      "/ui/",
    );
    expect(md).toContain("# Forms");
    expect(md).toContain("Body text.");
    expect(md).not.toContain("Pointer");
    // The site's nav is outside the body.
    expect(md).not.toContain("[Start]");
  });

  it("keeps a part search skips when it is marked data-markdown-keep, without what is skipped inside it", async () => {
    const md = await pageMarkdown(
      page(
        `<h1>Forms</h1><ol data-pagefind-ignore data-markdown-keep><li><span data-pagefind-ignore>Copy</span>Read the skill.</li></ol>`,
      ),
      META,
      "/ui/",
    );
    expect(md).toContain("1. Read the skill.");
    expect(md).not.toContain("Copy");
  });

  it("leaves out what aria-hidden hides from a screen reader", async () => {
    const md = await pageMarkdown(
      page(
        `<h1>Forms</h1><p><span aria-hidden="true">7</span>Seven steps.</p><p aria-hidden="false">Shown.</p>`,
      ),
      META,
      "/ui/",
    );
    expect(md).toContain("Seven steps.");
    expect(md).not.toContain("7");
    expect(md).toContain("Shown.");
  });

  it("links a card by its name, with the rest after it, and puts cards side by side on lines of their own", async () => {
    const card = (route: string, title: string, badges = "") =>
      `<a href="/ui${route}"><span>${title}</span><span>What ${title} holds.</span>${badges}</a>`;
    const md = await pageMarkdown(
      page(
        `<h1>Forms</h1><ul><li>${card("/start/", "Start")}</li></ul><div>${card("/demos/mail/", "Mail", "<span><span>ui</span><span>ui-code</span></span>")}${card("/demos/notes/", "Notes")}</div><p><a href="/ui/start/"><code>Start</code></a></p>`,
      ),
      META,
      "/ui/",
    );
    expect(md).toContain("- [Start](/ui/start/index.md): What Start holds.\n");
    expect(md).toContain(
      "\n[Mail](/ui/demos/mail/index.md): What Mail holds. ui, ui-code\n\n[Notes](/ui/demos/notes/index.md): What Notes holds.\n",
    );
    expect(md).toContain("[`Start`](/ui/start/index.md)");
  });

  // `dev` names a part readably and a build in short; both are read the same.
  it("leaves the label over a card's name out, however the build spells the part", async () => {
    const card = (label: string) =>
      page(
        `<h1>Forms</h1><ul><li><a href="/ui/start/"><span class="${label}">Guide</span><span>Start</span><span>What it holds.</span></a></li></ul>`,
      );
    for (const name of [
      "orz-link-card-label",
      shortName("orz-link-card-label"),
    ])
      expect(await pageMarkdown(card(`x ${name}`), META, "/ui/")).toContain(
        "- [Start](/ui/start/index.md): What it holds.\n",
      );
    // An element that is no such part is one of the card's own.
    expect(await pageMarkdown(card("x"), META, "/ui/")).toContain(
      "- [Guide](/ui/start/index.md): Start What it holds.\n",
    );
  });

  it("writes a table as a GFM table", async () => {
    const md = await pageMarkdown(
      page(
        "<h1>Forms</h1><table><thead><tr><th>Use</th><th>When</th></tr></thead><tbody><tr><td>Switch</td><td>At once</td></tr></tbody></table>",
      ),
      META,
      "/ui/",
    );
    expect(md).toMatch(/\| Use +\| When +\|/);
    expect(md).toMatch(/\| Switch +\| At once +\|/);
  });

  it("points a link to one of the site's pages at its Markdown copy", async () => {
    const md = await pageMarkdown(
      page(
        '<h1>Forms</h1><p><a href="/ui/guidelines/patterns/overlays/#which-one">Overlays</a>, <a href="/ui/storybook/?path=/docs/x">Storybook</a>, <a href="https://example.com/">out</a></p>',
      ),
      META,
      "/ui/",
    );
    expect(md).toContain(
      "[Overlays](/ui/guidelines/patterns/overlays/index.md#which-one)",
    );
    expect(md).toContain("[Storybook](/ui/storybook/?path=/docs/x)");
    expect(md).toContain("[out](https://example.com/)");
  });

  it("links the package's copy of a page relatively, and the rest of the site by its address", async () => {
    const html = page(
      '<h1>Forms</h1><p><a href="/ui/guidelines/patterns/forms/#x">Forms</a>, <a href="/ui/guidelines/patterns/navigation/">Navigation</a>, <a href="/ui/storybook/?path=/docs/x">Storybook</a>, <a href="/ui/llms.txt">Index</a>, <a href="https://example.com/">out</a>, <a href="#here">here</a></p>',
    );
    const site = "https://docs.example/ui/";
    const from = (route: string) =>
      pageMarkdown(html, META, "/ui/", { kind: "package", route, site });
    const nested = await from("/guidelines/patterns/navigation/");
    expect(nested).toContain("[Forms](../forms/index.md#x)");
    expect(nested).toContain("[Navigation](index.md)");
    expect(nested).toContain(
      "[Storybook](https://docs.example/ui/storybook/?path=/docs/x)",
    );
    expect(nested).toContain("[Index](https://docs.example/ui/llms.txt)");
    expect(nested).toContain("[out](https://example.com/)");
    expect(nested).toContain("[here](#here)");
    expect(await from("/")).toContain(
      "[Forms](guidelines/patterns/forms/index.md#x)",
    );
  });

  it("titles a bare page from its meta, and drops an h1 that only repeats it", async () => {
    const md = await pageMarkdown(
      '<html><body><main data-pagefind-body data-title="Forms"><div><h1>Forms</h1></div><p>A demo.</p></main></body></html>',
      META,
      "/ui/",
    );
    expect(md).toBe("# Forms\n\nA column of labelled fields.\n\nA demo.\n");
  });

  it("writes a page's code block as the fence it was written as, without its strips", async () => {
    // As FenceFrame draws it before the highlighter: a strip with the tag and Copy, then the
    // code a line to a span.
    const block = (info: string) =>
      `<div data-fence="${info}"><div class="orz-fence-frame"><div class="orz-fence-tools"><span>ts</span><button aria-label="Copy"></button></div><div><pre><code><span><span aria-hidden="true"></span>const a = 1;\n</span><span>  b();</span></code></pre></div><button class="orz-content-collapse-bar">Show all 31 lines</button></div></div>`;
    const md = await pageMarkdown(
      page(
        `<h1>Forms</h1>${block("ts title=&quot;retry.ts&quot;")}${block("")}`,
      ),
      META,
      "/ui/",
    );
    expect(md).toContain('```ts title="retry.ts"\nconst a = 1;\n  b();\n```');
    expect(md).toContain("```\nconst a = 1;\n  b();\n```");
    expect(md).not.toContain("Show all");
    expect(md).not.toMatch(/^ts$/m);
  });
});

describe("a page's Markdown, from the page as the build renders it", () => {
  const metaOf = (route: string) => {
    const page = pages.find((entry) => entry.route === route);
    if (!page) throw new Error(`no page at ${route}`);
    return page.meta;
  };
  const markdownOf = async (route: string) =>
    pageMarkdown((await render(route)).html, metaOf(route), "/");
  /** The section under `## heading`, up to the next heading of its level. */
  const section = (md: string, heading: string) => {
    expect(md).toContain(`\n## ${heading}\n`);
    return md.split(`\n## ${heading}\n`)[1]?.split("\n## ")[0] ?? "";
  };

  it("keeps the home page's route for agents, in order, and leaves its cover's install line, buttons and window out", async () => {
    const md = await markdownOf("/");
    const steps = section(md, "For agents");
    expect(
      [...steps.matchAll(/^\d+\. \[[^\]]+\]\(([^)]+)\)/gm)].map(
        ([, href]) => href,
      ),
    ).toEqual([
      "/llms.txt",
      "/skills/orz-ui/SKILL.md",
      "/start/index.md",
      "/guidelines/principles/index.md",
      "/guidelines/index.md",
      storybookHref("/"),
      "/demos/index.md",
    ]);
    expect(steps).toMatch(/Install it: `curl -fsSL .+SKILL\.md`/);
    expect(md).not.toContain(installOf("@orz/ui").command);
    expect(md).not.toContain("Get started");
    expect(md).not.toContain("Open the gallery");
    expect(md).not.toContain(metaOf("/demos/releases/").description);
  });

  it("keeps the home page's claims, and leaves the controls that drive its window out", async () => {
    const md = await markdownOf("/");
    for (const title of [
      "Dense with a mouse, generous with a thumb.",
      "The theme is the user's.",
      "Viewers for what tools produce.",
    ]) {
      expect(md).toContain(`\n## ${title}\n`);
    }
    expect(md).toContain("An app writes one layout for both.");
    for (const label of ["Mouse", "Touch", "Yours", "Recording"]) {
      expect(md).not.toMatch(new RegExp(`\\b${label}\\b`));
    }
  });

  it("keeps a guideline's API line and the demos that show it", async () => {
    const route = "/guidelines/patterns/search/";
    const md = await markdownOf(route);
    const api = (metaOf(route).api ?? []).map(
      (title) => `[${title.split("/").at(-1)}](${storybookHref("/", title)})`,
    );
    expect(api).not.toEqual([]);
    expect(md).toContain(`\nAPI ${api.join(" ")}\n`);
    const shown = demosShowing(route).map(
      (demo) => `- [${demo.meta.title}](${demo.route}index.md): ${demo.where}`,
    );
    expect(shown).not.toEqual([]);
    expect(section(md, "In the demos").trim()).toBe(shown.join("\n"));
  });

  it("keeps a Do or a Don't by its caption, without the stage drawn above it", async () => {
    const md = section(
      await markdownOf("/guidelines/patterns/destructive-actions/"),
      "Do and don't",
    );
    expect(md).toContain(
      "Ask a question that names the thing and the count, and label the button with the same verb: **Delete 3 conversations**.",
    );
    expect(md).toContain("**Don't**");
    // The stages' dialogs, and a row of the trash with its button.
    expect(md).not.toContain("To keep them, move them back to the inbox");
    expect(md).not.toContain("This action cannot be undone.");
    expect(md).not.toContain("Touch sizes for the toolbar icons");
  });

  it("keeps the components a demo is built from", async () => {
    const components = section(
      await markdownOf("/demos/settings/"),
      "Components",
    );
    const titles = demoApis.settings ?? [];
    expect(titles).not.toEqual([]);
    for (const title of titles) {
      expect(components).toContain(`](${storybookHref("/", title)})`);
    }
  });

  it("writes the index pages' cards as their name linked, then what is there", async () => {
    const guidelines = await markdownOf("/guidelines/");
    for (const route of [
      "/guidelines/principles/",
      "/guidelines/foundations/color/",
    ]) {
      const { title, description } = metaOf(route);
      expect(guidelines).toContain(
        `\n- [${title}](${route}index.md): ${description}\n`,
      );
    }
  });

  it("writes the demo wall as a list of the demos, each a heading link over what it is", async () => {
    const demos = await markdownOf("/demos/");
    const cards = pages.filter(
      ({ route }) => route.startsWith("/demos/") && route !== "/demos/",
    );
    expect(cards).not.toEqual([]);
    for (const { route, meta } of cards) {
      const said = leadClause(meta.description ?? "");
      expect(demos).toContain(
        `\n- ## [${meta.title}](${route}index.md)\n\n  ${said}\n`,
      );
    }
    // The looks and the pictures are for the eye.
    expect(demos).not.toMatch(/Tessera|Tokyo Night|\.svg|!\[/);
    // The packages the old cards listed are in each demo's About now.
    expect(demos).not.toMatch(/\bui-code\b/);
  });
});
