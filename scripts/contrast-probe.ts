// Measures the contrast of every word and icon a Storybook story draws, in each built-in theme's
// light and dark side, and lists what falls short: what the table in contrast.ts cannot see, a
// colour written by hand, one laid thin over another, a word on a ground it was not meant for.
//
//   node scripts/contrast-probe.ts <label> [--url <storybook>] [--allow-other-tree] [--jobs <n>]
//        [--filter <text>]… [--stories <file>] [--themes <list>] [--code]
//
// A story is one whose id contains any --filter, or that a --stories file lists (one id a line).
// It is opened once and each theme's declarations written over it, as the theme store writes them.
// --themes takes fewer sides, as Storybook's `theme` global spells them (`default_dark,nord_dark,catppuccin_dark_frappe,github_dark_amoled`); by default it
// is each theme's own two sides. It builds nothing: --url names a running Storybook (default
// http://localhost:6006), which has to run from this working tree (served-tree.ts) unless
// --allow-other-tree is given.
//
// An element's ground is what lies under the middle of its words: the fills of everything the
// page stacks there, an ancestor or not, each laid over the next with its own transparency. What
// stands on a picture or a gradient has no one ground, and is counted and left out. WCAG 2's
// ratio is held to contrast.ts's floors: 4.5:1 for words, 3:1 for large ones, for an icon and for
// the words on a fill of a status's colour. Left out: what is disabled, as WCAG leaves
// it, or faded as out of use for now (DORMANT), what is not on screen, and a tag in the `exact`
// colour someone picked. Code and a terminal's
// output are drawn in the colours of their own theme: --code reads them too, and switches the
// theme as the toolbar does, which draws them in it and takes ten times as long.
//
// Before a story is read, words in a colour that falls short are put on its page, and the run
// stops unless they are found at their ratio.
//
// It writes .tmp/contrast-probe/<label>.md, one row for each kind of element, and the ids of the
// stories that hold one to <label>.stories, for --stories to read again, and exits 1 when there is
// any.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { builtinThemes } from "../packages/themes/src/builtin.ts";
import {
  renderDeclarations,
  renderTerminalDeclarations,
} from "../packages/themes/src/render.ts";
import { resolvePalette, schemesOf } from "../packages/themes/src/resolve.ts";
import { contrast, type Rgb } from "../packages/themes/src/rgb.ts";
import type { ColorScheme } from "../packages/themes/src/types.ts";
import { findChromium, launchChromium } from "./chromium.ts";
import { FLOORS, WCAG_MARK, WCAG_TEXT } from "./contrast.ts";
import { assertServedFrom } from "./served-tree.ts";
import { readStoryList } from "./story-lists.ts";
import {
  delay,
  openTab,
  READY,
  SETTLE,
  type Tab,
  waitFor,
} from "./story-tab.ts";
import { loadAtStorySize, sizeTab } from "./story-viewport.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, ".tmp/contrast-probe");
const SIZE = { width: 1280, height: 800 };
/** As far as a page is opened up to bring all of a story on screen. */
const TALLEST = 6000;

/** Words on a fill whose floor is the library's own. */
const FILLED =
  ".orz-button--variant-default:is(.orz-button--intent-success, .orz-button--intent-warning, .orz-button--intent-danger), .orz-button--variant-destructive, .orz-badge--intent-warning";
/** Drawn in a syntax's or a terminal's own colours. */
const CODE =
  "[data-code], [data-line], .cm-line, .shiki, .orz-ansi-view, .ap-player, .orz-asciinema-player";

/** Faded because it is not in use now: a chart loading, a row cut or in the hand, a value there is none of. */
const DORMANT =
  "[data-faded], [data-cut], [data-dragging], [data-dimmed], [data-missing], .orz-query-box:has(input:disabled)";
/** A browser rounds a channel another way than contrast.ts does, which moves a ratio by as much. */
const ROUNDING = 0.04;

/** One drawn thing as the page gives it: its colour over its ground, and what it is. */
interface Drawn {
  /** Its nearest part, then its own tag and classes. */
  what: string;
  text: string;
  kind: "words" | "large" | "icon" | "filled";
  ink: Rgb;
  ground: Rgb;
}

/** Falls short on purpose: 60% of #777 over white, on a thin black over a red box. */
const CONTROL = {
  text: "orz contrast control",
  html: `<div style="position:fixed;inset:0 auto auto 0;z-index:2147483647;background:#c33;pointer-events:none"><p style="margin:0;background:rgb(255 255 255 / 0.9);font:16px sans-serif;color:rgb(119 119 119 / 0.6)">orz contrast control</p></div>`,
  // 0.9 white over #c33 is rgb(250 235 235); 0.6 of #777 over that rgb(171 165 165).
  ratio: 2.1,
};

const READ = (code: boolean) => `(() => {
  const FILLED = ${JSON.stringify(FILLED)};
  const CODE = ${JSON.stringify(CODE)};
  const DORMANT = ${JSON.stringify(DORMANT)};
  const paint = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  const read = new Map();
  /** A computed colour as [r, g, b, alpha], its alpha read off the text, as a canvas rounds it in. */
  const colourOf = (value) => {
    let got = read.get(value);
    if (got) return got;
    const m = /^(\\w+)\\((.*)\\)$/.exec(value);
    let alpha = 1;
    let opaque = value;
    if (m) {
      const [body, a] = m[2].includes("/") ? m[2].split("/") : [m[2], undefined];
      const old = m[1] === "rgba" ? body.split(",") : null;
      if (a !== undefined) alpha = a.trim().endsWith("%") ? parseFloat(a) / 100 : parseFloat(a);
      else if (old?.length === 4) alpha = parseFloat(old[3]);
      opaque = old ? "rgb(" + old.slice(0, 3).join(",") + ")" : m[1] + "(" + body.trim() + ")";
    }
    if (value === "transparent") alpha = 0;
    paint.fillStyle = "#000";
    paint.fillStyle = opaque;
    paint.fillRect(0, 0, 1, 1);
    got = [...paint.getImageData(0, 0, 1, 1).data.slice(0, 3), Number.isNaN(alpha) ? 1 : alpha];
    read.set(value, got);
    return got;
  };
  const over = (top, under, alpha) => under.map((v, i) => top[i] * alpha + v * (1 - alpha));
  const parentOf = (el) => el.parentElement ?? el.getRootNode().host ?? null;
  const faded = new Map();
  /** How much of an element's own drawing its ancestors' opacity leaves. */
  const fadeOf = (el) => {
    if (!el) return 1;
    let fade = faded.get(el);
    if (fade === undefined) {
      fade = parseFloat(getComputedStyle(el).opacity) * fadeOf(parentOf(el));
      faded.set(el, fade);
    }
    return fade;
  };
  /** Every element the page stacks at a point, the topmost first, through open shadow roots. */
  const stackAt = (root, x, y) => root.elementsFromPoint(x, y).flatMap((el) => {
    if (el.getRootNode() !== root) return [];
    const inner = el.shadowRoot ? stackAt(el.shadowRoot, x, y) : [];
    return [...inner, el];
  });
  /** Whether a picture or a gradient lies over the element's fill, a bar along its edge apart. */
  const pictured = (el, style) =>
    /^(img|video|canvas|picture|iframe|object)$/.test(el.localName) ||
    (style.backgroundImage !== "none" && /^(auto|cover|contain|100%)/.test(style.backgroundSize));
  /** What the page's own colour fills the window with, past the end of its body. */
  const canvas = [document.documentElement, document.body]
    .map((el) => colourOf(getComputedStyle(el).backgroundColor))
    .find((colour) => colour[3] > 0) ?? [255, 255, 255, 1];
  let onPicture = 0;
  const groundAt = (el, x, y) => {
    const stack = stackAt(document, x, y);
    const at = stack.indexOf(el);
    if (at < 0) return null;
    // Covered by what is drawn over it: not on screen.
    for (const above of stack.slice(0, at)) {
      const style = getComputedStyle(above);
      if (colourOf(style.backgroundColor)[3] * fadeOf(above) > 0.5) return null;
    }
    let ground = canvas.slice(0, 3);
    let picture = false;
    for (const layer of stack.slice(at).reverse()) {
      const style = getComputedStyle(layer);
      const colour = colourOf(style.backgroundColor);
      const alpha = colour[3] * fadeOf(layer);
      if (alpha > 0) ground = over(colour, ground, alpha);
      if (alpha === 1) picture = false;
      if (pictured(layer, style)) picture = true;
    }
    if (picture) onPicture++;
    return picture ? null : ground;
  };
  const partOf = (el) => {
    for (let at = el; at; at = parentOf(at)) {
      const slot = at.getAttribute("data-slot");
      if (slot) return slot;
    }
    return "page";
  };
  const nameOf = (el) => {
    const own = el.getAttribute("data-slot");
    const classes = [...el.classList].filter((c) => c.startsWith("orz-") || /^(text|fill|placeholder)-/.test(c));
    const name = el.localName + classes.map((c) => "." + c).join("");
    return own ? own + " " + name : partOf(el) + " > " + name;
  };
  const off = "[disabled], [aria-disabled=true], [data-disabled]:not([data-disabled=false]), [inert]";
  const out = [];
  const take = (el, rect, colour, kind, text) => {
    if (rect.width < 2 || rect.height < 2) return;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return;
    const ground = groundAt(el, x, y);
    if (!ground) return;
    const [r, g, b, a] = colourOf(colour);
    const alpha = a * fadeOf(el);
    if (alpha < 0.02) return;
    out.push({ what: nameOf(el), text: text.trim().replace(/\\s+/g, " ").slice(0, 60), kind,
      ink: over([r, g, b], ground, alpha).map(Math.round), ground: ground.map(Math.round) });
  };
  const closest = (el, selector) => {
    for (let at = el; at; at = at.getRootNode().host ?? null) {
      const found = at.closest(selector);
      if (found) return found;
    }
    return null;
  };
  /** A tag in the very colour someone picked, which nothing keeps readable. */
  const exact = (el) => {
    const ink = closest(el, '[style*="--orz-tag-ink"]')?.style.getPropertyValue("--orz-tag-ink");
    return ink ? !ink.includes("var(") : false;
  };
  const skipped = (el) => {
    const style = getComputedStyle(el);
    return style.visibility !== "visible" || closest(el, off + ", " + DORMANT) !== null ||
      closest(el, ":has(> input:disabled, > textarea:disabled)") !== null ||
      (${!code} && closest(el, CODE) !== null) ||
      (el.closest("label")?.control?.disabled ?? false) || exact(el);
  };
  const kindOf = (el, style) => {
    if (closest(el, FILLED)) return "filled";
    const size = parseFloat(style.fontSize);
    return size >= 24 || (size >= 18.66 && parseInt(style.fontWeight) >= 700) ? "large" : "words";
  };
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) walk(el.shadowRoot);
      if (/^(style|script|title|option|noscript|template)$/.test(el.localName)) continue;
      if (el.closest("svg") && el.localName !== "svg") continue;
      const drawsWords = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
      const field = /^(input|textarea)$/.test(el.localName) && !/^(checkbox|radio|range|color|file|hidden)$/.test(el.type);
      const icon = el.localName === "svg";
      if (!drawsWords && !field && !icon) continue;
      if (skipped(el)) continue;
      const style = getComputedStyle(el);
      if (icon) {
        const drawn = [el, ...el.querySelectorAll("*")].some((n) => {
          const s = getComputedStyle(n);
          return s.stroke === style.color || s.fill === style.color;
        });
        // A picture, a chart or a mark in colours of its own says so by drawing none in the text's.
        const box = el.getBoundingClientRect();
        if (drawn && box.width <= 32) take(el, box, style.color, closest(el, FILLED) ? "filled" : "icon", "");
      } else if (field) {
        const box = el.getBoundingClientRect();
        if (el.value) take(el, box, style.color, kindOf(el, style), el.value);
        else if (el.placeholder) take(el, box, getComputedStyle(el, "::placeholder").color, "words", el.placeholder);
      } else {
        for (const node of el.childNodes) {
          if (node.nodeType !== 3 || !node.data.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const rect = [...range.getClientRects()].find((r) => r.width >= 2 && r.height >= 2);
          if (!rect) continue;
          // Held out of sight for a screen reader alone.
          const box = el.getBoundingClientRect();
          if (box.width <= 1 || box.height <= 1 || style.clipPath === "inset(50%)") continue;
          take(el, rect, style.webkitTextFillColor ?? style.color, kindOf(el, style), node.data);
          break;
        }
      }
    }
  };
  walk(document);
  return { drawn: out, onPicture };
})()`;

interface Reading {
  drawn: Drawn[];
  /** How many stood on a picture or a gradient, which has no one colour to measure against. */
  onPicture: number;
}

interface Options {
  label: string;
  url: string;
  filters: string[];
  stories: Set<string>;
  themes: string[];
  code: boolean;
  allowOtherTree: boolean;
  jobs: number;
}

const USAGE =
  "usage: contrast-probe.ts <label> [--url u] [--allow-other-tree] [--jobs n] (--filter t | --stories file)… [--themes default_dark,nord_dark,…] [--code]";

const SIDES = builtinThemes.flatMap((theme) =>
  schemesOf(theme).map((scheme) => `${theme.id}_${scheme}`),
);

function parseArgs(argv: string[]): Options {
  const filters: string[] = [];
  const stories = new Set<string>();
  const rest: string[] = [];
  const options = {
    url: "http://localhost:6006",
    themes: SIDES,
    code: false,
    allowOtherTree: false,
    jobs: 3,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined) throw new Error(USAGE);
      return next;
    };
    if (arg === "--filter") filters.push(value());
    else if (arg === "--stories")
      for (const id of readStoryList(value())) stories.add(id);
    else if (arg === "--url") options.url = value().replace(/\/$/, "");
    else if (arg === "--themes") options.themes = value().split(",");
    else if (arg === "--jobs") options.jobs = Number(value());
    else if (arg === "--code") options.code = true;
    else if (arg === "--allow-other-tree") options.allowOtherTree = true;
    else if (arg.startsWith("--")) throw new Error(USAGE);
    else rest.push(arg);
  }
  if (rest.length !== 1 || (filters.length === 0 && stories.size === 0))
    throw new Error(USAGE);
  return { ...options, label: rest[0], filters, stories };
}

const FLOOR: Record<Drawn["kind"], number> = {
  words: WCAG_TEXT,
  large: WCAG_MARK,
  icon: WCAG_MARK,
  filled: FLOORS.filled,
};

interface Short extends Drawn {
  story: string;
  side: string;
  ratio: number;
}

const measured = (drawn: Drawn) => ({
  ...drawn,
  ratio: contrast(drawn.ink, drawn.ground),
});

/** Every side as the store writes it, by its name in Storybook's `theme` global. */
function declarationsOf(side: string): { dark: boolean; css: string } {
  const [, id, scheme, variant, amoled] =
    /^(.+)_(light|dark)(?:_((?!amoled$)[\w-]+?))?(_amoled)?$/.exec(side) ?? [];
  const theme = builtinThemes.find((each) => each.id === id);
  const palette =
    theme &&
    resolvePalette(theme, scheme as ColorScheme, variant, {
      amoled: amoled !== undefined,
    });
  if (!palette) throw new Error(`no theme side "${side}"\n${USAGE}`);
  return {
    dark: scheme === "dark",
    css: `${renderDeclarations(palette.tokens, scheme as ColorScheme)} ${renderTerminalDeclarations(palette.terminal)}`,
  };
}

/** Draws the page in a side, over what the toolbar's store wrote. */
async function show(tab: Tab, side: string) {
  const { dark, css } = declarationsOf(side);
  await tab.evaluate(`(async () => {
    let style = document.getElementById("orz-contrast-side");
    if (!style) {
      style = document.createElement("style");
      style.id = "orz-contrast-side";
      document.head.append(style);
    }
    style.textContent = ${JSON.stringify(`:root:root:root { ${css} }`)};
    document.documentElement.classList.toggle("dark", ${dark});
    // sonner draws a toast's lesser words by an attribute of its own.
    for (const el of document.querySelectorAll("[data-sonner-theme]"))
      el.dataset.sonnerTheme = ${JSON.stringify(dark ? "dark" : "light")};
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  })()`);
  await tab.evaluate(SETTLE);
}

/** Switches the story's theme as the toolbar does, and waits until the page is drawn in it. */
async function pick(tab: Tab, side: string) {
  const [id, mode] = side.split("_");
  await tab.evaluate(
    `window.__STORYBOOK_ADDONS_CHANNEL__.emit("updateGlobals", { globals: { theme: ${JSON.stringify(side)} } })`,
  );
  await waitFor(
    tab,
    `document.documentElement.dataset.theme === ${JSON.stringify(id)} &&
      document.documentElement.classList.contains("dark") === ${mode === "dark"} && ${READY}`,
    `not drawn in ${side} after 30s`,
  );
  // An editor and a code view take their theme a frame or two later.
  await delay(120);
  await tab.evaluate(SETTLE);
}

/** Puts the control on the page, reads it with the rest, and takes it off again. */
async function assertControl(tab: Tab, read: string) {
  await tab.evaluate(`(() => {
    const at = document.createElement("div");
    at.id = "orz-contrast-control";
    at.innerHTML = ${JSON.stringify(CONTROL.html)};
    document.body.append(at);
  })()`);
  const found = (await tab.evaluate<Reading>(read)).drawn.find(
    ({ text }) => text === CONTROL.text,
  );
  await tab.evaluate(
    `document.getElementById("orz-contrast-control").remove()`,
  );
  const ratio = found && measured(found).ratio;
  if (ratio === undefined || Math.abs(ratio - CONTROL.ratio) > 0.05)
    throw new Error(
      `the control was read as ${ratio?.toFixed(2) ?? "nothing"}, not ${CONTROL.ratio}:1`,
    );
}

async function probeStory(
  tab: Tab,
  options: Options,
  story: string,
): Promise<{ read: number; onPicture: number; short: Short[] }> {
  const read = READ(options.code);
  await loadAtStorySize(tab, SIZE, async () => {
    await tab.send("Page.navigate", {
      url: `${options.url}/iframe.html?id=${encodeURIComponent(story)}&viewMode=story&globals=theme:${options.themes[0]};pointer:fine`,
    });
    await waitFor(tab, READY, "not rendered after 30s");
  });
  await tab.evaluate("document.fonts.ready.then(() => true)");
  await delay(300);
  // The whole story on screen, as a point outside the window has nothing under it.
  const tall = await tab.evaluate<{ width: number; height: number }>(
    "({ width: innerWidth, height: Math.max(innerHeight, document.documentElement.scrollHeight) })",
  );
  await sizeTab(tab, {
    width: tall.width,
    height: Math.min(tall.height, TALLEST),
  });
  // elementsFromPoint leaves out what takes no pointer, which draws its fill all the same. And a
  // colour that eases into a theme eases again in all that inherits it, past any one SETTLE.
  await tab.evaluate(`(() => {
    const style = document.createElement("style");
    style.textContent = "*, *::before, *::after { pointer-events: auto !important; transition: none !important; }";
    document.head.append(style);
  })()`);
  await assertControl(tab, read);
  const short: Short[] = [];
  let count = 0;
  let onPicture = 0;
  for (const side of options.themes) {
    await (options.code ? pick : show)(tab, side);
    const reading = await tab.evaluate<Reading>(read);
    count += reading.drawn.length;
    onPicture += reading.onPicture;
    for (const row of reading.drawn.map(measured))
      if (row.ratio < FLOOR[row.kind] - ROUNDING)
        short.push({ ...row, story, side });
  }
  return { read: count, onPicture, short };
}

const hex = (rgb: Rgb) =>
  `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

/** One row for each kind of element, the lowest of its readings named. */
function report(
  label: string,
  { read, onPicture }: { read: number; onPicture: number },
  short: Short[],
): string {
  const groups = Map.groupBy(short, ({ what, kind }) => `${kind} ${what}`);
  const rows = [...groups.values()]
    .map((all) => {
      const low = all.reduce((a, b) => (b.ratio < a.ratio ? b : a));
      return { all, low };
    })
    .sort((a, b) => a.low.ratio - b.low.ratio)
    .map(({ all, low }) => {
      const sides = new Set(all.map(({ side }) => side));
      const stories = new Set(all.map(({ story }) => story));
      return `| \`${low.what}\` | ${low.kind} | ${low.ratio.toFixed(2)} under ${FLOOR[low.kind]} | ${sides.size} | ${low.side} ${hex(low.ink)} on ${hex(low.ground)} | ${low.text.replaceAll("|", "\\|")} | ${[...stories].slice(0, 3).join(", ")}${stories.size > 3 ? ` and ${stories.size - 3} more` : ""} |`;
    });
  return [
    `# ${label}`,
    "",
    `${read} readings, ${short.length} short, ${rows.length} kinds; ${onPicture} on a picture left out.`,
    ...(rows.length > 0
      ? [
          "",
          "| Element | Kind | Lowest | Sides | There | Text | Stories |",
          "|---|---|---|---|---|---|---|",
          ...rows,
        ]
      : []),
    "",
  ].join("\n");
}

const options = parseArgs(process.argv.slice(2));
if (!options.allowOtherTree) assertServedFrom(options.url, ROOT);
const index = (await (await fetch(`${options.url}/index.json`)).json()) as {
  entries: Record<string, { id: string; type: string }>;
};
const stories = Object.values(index.entries)
  .filter(
    ({ id, type }) =>
      type === "story" &&
      (options.stories.has(id) || options.filters.some((f) => id.includes(f))),
  )
  .map(({ id }) => id)
  .sort();
const path = findChromium();
if (path === null)
  throw new Error(
    "no Chromium: set CHROMIUM to its path, or put chromium on PATH",
  );
console.log(`${stories.length} stories × ${options.themes.length} sides`);
const started = Date.now();
mkdirSync(OUT, { recursive: true });
const profileDir = join(OUT, `.profile-${process.pid}`);
const browser = await launchChromium({ path, pointer: "fine", profileDir });
const short: Short[] = [];
const failures: string[] = [];
const count = { read: 0, onPicture: 0 };
let done = 0;
try {
  const queue = [...stories];
  const worker = async () => {
    let tab = await openTab(browser.cdp, SIZE);
    for (
      let story = queue.shift();
      story !== undefined;
      story = queue.shift()
    ) {
      for (let attempt = 1; ; attempt++) {
        try {
          const got = await probeStory(tab, options, story);
          count.read += got.read;
          count.onPicture += got.onPicture;
          short.push(...got.short);
        } catch (error) {
          await tab.close().catch(() => {});
          tab = await openTab(browser.cdp, SIZE);
          if (attempt < 2) continue;
          failures.push(`${story}: ${(error as Error).message}`);
        }
        break;
      }
      if (++done % 10 === 0) console.log(`  ${done} read`);
    }
    await tab.close();
  };
  await Promise.all(Array.from({ length: options.jobs }, worker));
} finally {
  await browser.close();
  rmSync(profileDir, { recursive: true, force: true });
}
const text = report(options.label, count, short);
writeFileSync(join(OUT, `${options.label}.md`), text);
writeFileSync(
  join(OUT, `${options.label}.stories`),
  [...new Set(short.map(({ story }) => `${story}\n`))].sort().join(""),
);
console.log(text.length > 20_000 ? `${text.slice(0, 20_000)}\n…` : text);
console.log(
  `${done} stories in ${((Date.now() - started) / 1000).toFixed(0)}s, ${failures.length} failed`,
);
for (const failure of failures) console.error(`  failed: ${failure}`);
if (short.length > 0 || failures.length > 0) process.exitCode = 1;
