// Reads the computed style of the parts a Storybook story draws, at rest and in each state a
// pointer or a key puts them in, and compares two such readings property by property, so a change
// to how a part is styled that should draw nothing new can be shown to compute nothing new, down
// to a state a screenshot never catches (a hover, a press, a focus ring).
//
//   node scripts/style-probe.ts <label> [--url <storybook>] [--allow-other-tree] [--jobs <n>]
//        [--filter <text>]… [--stories <file>] [--variants <list>]
//        [--module <m>]… [--slot <s>]… [--selector <css>]… [--deep <css>]…
//   node scripts/style-probe.ts --compare <a> <b>
//
// A reading opens each story whose id contains any --filter, or that a --stories file lists (one
// id a line, as story-census.ts --select writes), in a browser launched as a fine and as a coarse
// pointer (visual-pointer.ts), light and dark, and writes
// .tmp/style-probe/<label>/<story>@<pointer>-<mode>.json. --variants takes fewer of the four:
// fine-light, fine-dark, coarse-light and coarse-dark, separated by commas; two readings compared
// take the same ones. It builds nothing: --url names a running Storybook (default
// http://localhost:6006), which has to run from this working tree (served-tree.ts) unless
// --allow-other-tree is given.
//
// It reads the elements --module (every data-slot a module writes, @orz/ui's by name or
// `<package dir>/<path in src>`, story-lists.ts), --slot and --selector pick, and each one's
// descendants down to the next element with a data-slot, which is a part of its own, leaving out
// what is inside an svg. `--module button` picks by the classes the button recipe hands out
// instead, and is what none of the three gives.
// A state is forced on the picked element and its descendants are read in it, so a rule a parent's
// state draws on a child (`group-hover:`, `[&_svg]:`) is read; --deep picks as --selector does and
// reads every descendant, parts of their own included, for a root whose state draws them (a hex
// view's cells under its focus). Every property getComputedStyle
// lists is read but those EXCLUDED names, and a ::before or ::after whose content draws something,
// and an input's ::placeholder, under `::before <property>`. Rest keeps every value; each other
// state only what differs from rest.
//
// A comparison writes .tmp/style-probe/compare-<a>-<b>/report.md, one row per difference, and
// exits 1 when there is any.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Cdp, findChromium, launchChromium } from "./chromium.ts";
import { assertServedFrom } from "./served-tree.ts";
import { moduleSlots, readStoryList } from "./story-lists.ts";
import { loadAtStorySize } from "./story-viewport.ts";
import type { Pointer } from "./visual-pointer.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, ".tmp/style-probe");
const WIDTH = 1280;
const HEIGHT = 800;
const VARIANTS = [
  { pointer: "fine", mode: "light" },
  { pointer: "fine", mode: "dark" },
  { pointer: "coarse", mode: "light" },
  { pointer: "coarse", mode: "dark" },
] as const;
type Variant = (typeof VARIANTS)[number];
const variantName = ({ pointer, mode }: Variant) => `${pointer}-${mode}`;

// What a button is, on either side of a change to how one is styled: the classes the button's
// recipe hands out mark it (`group/button` before UI-533, `orz-button` after), which reaches the
// buttons a part renders under a slot of its own (`toolbar-button`, `split-button-action`) and
// the links a caller styles with `buttonVariants`, as `[data-slot=button]` alone would not.
const BUTTON =
  '[class~="group/button"], .orz-button, [data-slot=button], [data-slot=button-group]';

/**
 * Properties left out of a reading, by name, each with why: one whose value two readings of the
 * same build do not agree on, which says nothing about a look.
 */
const EXCLUDED = new Map<string, string>([
  [
    "animation-delay",
    "DelayedSkeletonProvider writes how long a wait has already run inline, which no two readings share",
  ],
]);

/** How picked elements are found and what their keys start with. */
interface Picker {
  selector: string;
  /** `slot`: the element's data-slot, its tag without one; otherwise this text. */
  label: "slot" | string;
  /** Reads past the parts inside it, to the last descendant. */
  deep?: boolean;
}

const STATES = {
  rest: [],
  hover: ["hover"],
  "hover+active": ["hover", "active"],
  "focus-visible": ["focus", "focus-visible"],
} as const;
type State = keyof typeof STATES;

/**
 * One element's reading: rest has every property, its pseudo-elements' under
 * `::before <property>`; each other state only those whose value differs from rest, `""` for one
 * rest has and the state does not.
 */
type Reading = Record<State, Record<string, string>>;
interface StoryReading {
  story: string;
  pointer: Pointer;
  mode: string;
  /** Keyed by slot (or selector) and accessible name, `#n` for a repeated one, then `> tag:nth-of-type(k)` for a descendant. */
  elements: Record<string, Reading>;
}

interface Options {
  label: string;
  url: string;
  filters: string[];
  stories: Set<string>;
  pickers: Picker[];
  variants: Variant[];
  allowOtherTree: boolean;
  jobs: number;
}

const USAGE =
  "usage: style-probe.ts <label> [--url u] [--allow-other-tree] [--jobs n] (--filter t | --stories file)… [--variants fine-light,fine-dark,coarse-light,coarse-dark] [--module m]… [--slot s]… [--selector css]… [--deep css]… | --compare <a> <b>";

/** The variants a comma-separated list names, in the order all four are read. */
function parseVariants(list: string): Variant[] {
  const names = list.split(",");
  for (const name of names)
    if (!VARIANTS.some((variant) => variantName(variant) === name))
      throw new Error(`unknown variant "${name}"\n${USAGE}`);
  return VARIANTS.filter((variant) => names.includes(variantName(variant)));
}

function parseArgs(argv: string[]): { compare: [string, string] } | Options {
  const filters: string[] = [];
  const stories = new Set<string>();
  const modules: string[] = [];
  const slots = new Set<string>();
  const selectors: string[] = [];
  const deep: string[] = [];
  const flags = new Map<string, string>();
  const rest: string[] = [];
  let variants: Variant[] = [...VARIANTS];
  let allowOtherTree = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--compare") return { compare: [argv[i + 1], argv[i + 2]] };
    if (arg === "--allow-other-tree") {
      allowOtherTree = true;
      continue;
    }
    if (arg.startsWith("--") && argv[i + 1] === undefined)
      throw new Error(USAGE);
    if (arg === "--filter") filters.push(argv[++i]);
    else if (arg === "--stories")
      for (const id of readStoryList(argv[++i])) stories.add(id);
    else if (arg === "--module") modules.push(argv[++i]);
    else if (arg === "--slot") slots.add(argv[++i]);
    else if (arg === "--selector") selectors.push(argv[++i]);
    else if (arg === "--deep") deep.push(argv[++i]);
    else if (arg === "--variants") variants = parseVariants(argv[++i]);
    else if (arg.startsWith("--")) flags.set(arg.slice(2), argv[++i]);
    else rest.push(arg);
  }
  if (rest.length !== 1 || (filters.length === 0 && stories.size === 0))
    throw new Error(USAGE);
  // First, so an element another picker takes as well is read to the bottom.
  const pickers: Picker[] = deep.map((selector) => ({
    selector,
    label: selector,
    deep: true,
  }));
  if (
    modules.includes("button") ||
    modules.length + slots.size + selectors.length + deep.length === 0
  ) {
    pickers.push({ selector: BUTTON, label: "slot" });
  }
  for (const module of modules)
    if (module !== "button")
      for (const slot of moduleSlots(module)) slots.add(slot);
  for (const slot of [...slots].sort())
    pickers.push({
      selector: `[data-slot=${JSON.stringify(slot)}]`,
      label: "slot",
    });
  for (const selector of selectors) pickers.push({ selector, label: selector });
  return {
    label: rest[0],
    url: (flags.get("url") ?? "http://localhost:6006").replace(/\/$/, ""),
    filters,
    stories,
    pickers,
    variants,
    allowOtherTree,
    jobs: Number(flags.get("jobs") ?? 3),
  };
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function openTab(cdp: Cdp) {
  // A context per tab, as visual-check.ts keeps: tabs on one origin share a theme store.
  const { browserContextId } = await cdp.send<{ browserContextId: string }>(
    "Target.createBrowserContext",
  );
  const { targetId } = await cdp.send<{ targetId: string }>(
    "Target.createTarget",
    { url: "about:blank", browserContextId },
  );
  const { sessionId } = await cdp.send<{ sessionId: string }>(
    "Target.attachToTarget",
    { targetId, flatten: true },
  );
  const send = <T = Record<string, unknown>>(
    method: string,
    params?: Record<string, unknown>,
  ) => cdp.send<T>(method, params, sessionId);
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const evaluate = async <T>(expression: string): Promise<T> => {
    const { result, exceptionDetails } = await send<{
      result: { value: T };
      exceptionDetails?: { text: string; exception?: { description?: string } };
    }>("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(
        exceptionDetails.exception?.description ?? exceptionDetails.text,
      );
    }
    return result.value;
  };
  return {
    send,
    evaluate,
    close: () => cdp.send("Target.disposeBrowserContext", { browserContextId }),
  };
}
type Tab = Awaited<ReturnType<typeof openTab>>;

// Storybook's own render phases; a story is ready once its render, and any play function, is over.
const READY = `(() => {
  const phase = window.__STORYBOOK_PREVIEW__?.currentRender?.phase;
  return ["completed", "finished", "errored", "aborted"].includes(phase) ||
    document.body?.classList.contains("sb-show-errordisplay") === true;
})()`;

// Every running animation jumps to its end, a transition a forced state started included, so
// what is read is where the state comes to rest; one that never ends is dropped.
const SETTLE = `(() => {
  for (const animation of document.getAnimations()) {
    const timing = animation.effect?.getComputedTiming();
    if (timing && timing.iterations !== Infinity) animation.finish();
    else animation.cancel();
  }
  return true;
})()`;

/**
 * An expression that marks the picked elements and their descendants and gives each its key, in
 * document order: the picker's label (the data-slot) and the element's accessible name, `#n` for
 * a repeated one, then for a descendant its path below, `> span:nth-of-type(1)`.
 */
const mark = (pickers: Picker[]) => `(() => {
  const pickers = ${JSON.stringify(pickers)};
  const all = pickers.map((p) => p.selector).join(", ");
  const nameOf = (el) => {
    const label = el.getAttribute("aria-label");
    if (label) return label;
    const by = el.getAttribute("aria-labelledby");
    if (by) {
      const text = by.split(/\\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
      if (text.trim()) return text.trim().replace(/\\s+/g, " ");
    }
    const text = (el.textContent ?? "").trim().replace(/\\s+/g, " ");
    return (text || el.getAttribute("title") || "").slice(0, 80);
  };
  const seen = new Map();
  const picked = [...document.querySelectorAll(all)];
  window.__probe = picked.map((el) => {
    const picker = pickers.find((p) => el.matches(p.selector));
    const label = picker.label === "slot" ? (el.getAttribute("data-slot") ?? el.localName) : picker.label;
    let key = label + " " + JSON.stringify(nameOf(el));
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    if (n > 1) key += " #" + n;
    const elements = [[key, el]];
    const walk = (parent, path) => {
      const counts = new Map();
      for (const child of parent.children) {
        const k = (counts.get(child.localName) ?? 0) + 1;
        counts.set(child.localName, k);
        if (!picker.deep && child.hasAttribute("data-slot")) continue;
        const at = path + " > " + child.localName + ":nth-of-type(" + k + ")";
        elements.push([at, child]);
        if (child.namespaceURI !== "http://www.w3.org/2000/svg") walk(child, at);
      }
    };
    if (el.namespaceURI !== "http://www.w3.org/2000/svg") walk(el, key);
    return elements;
  });
  return picked.length;
})()`;

/** An expression reading every element `mark` found under picked element `index`. */
const read = (index: number) => `(() => {
  const excluded = new Set(${JSON.stringify([...EXCLUDED.keys()])});
  const take = (style, prefix, out) => {
    for (let i = 0; i < style.length; i++) {
      const p = style[i];
      if (p.startsWith("--") || excluded.has(p)) continue;
      out[prefix + p] = style.getPropertyValue(p);
    }
  };
  const out = {};
  for (const [key, el] of window.__probe[${index}]) {
    const own = {};
    take(getComputedStyle(el), "", own);
    for (const pseudo of ["::before", "::after"]) {
      const style = getComputedStyle(el, pseudo);
      const content = style.getPropertyValue("content");
      if (content !== "none" && content !== "normal") take(style, pseudo + " ", own);
    }
    if (el.localName === "input" || el.localName === "textarea")
      take(getComputedStyle(el, "::placeholder"), "::placeholder ", own);
    out[key] = own;
  }
  return out;
})()`;

async function waitFor(tab: Tab, expression: string, timeout: string) {
  const start = Date.now();
  while (!(await tab.evaluate<boolean>(expression))) {
    if (Date.now() - start > 30_000) throw new Error(timeout);
    await delay(50);
  }
}

async function probeStory(
  tab: Tab,
  options: Options,
  story: string,
  variant: Variant,
): Promise<StoryReading> {
  const globals = [
    `theme:default_${variant.mode}`,
    `pointer:${variant.pointer}`,
  ];
  await loadAtStorySize(tab, { width: WIDTH, height: HEIGHT }, async () => {
    await tab.send("Page.navigate", {
      url: `${options.url}/iframe.html?id=${encodeURIComponent(story)}&viewMode=story&globals=${globals.join(";")}`,
    });
    await waitFor(tab, READY, `${story}: not rendered after 30s`);
  });
  await tab.evaluate("document.fonts.ready.then(() => true)");
  // A story that measures itself and draws again a frame or two later.
  await delay(300);
  await tab.evaluate(SETTLE);
  await tab.send("DOM.enable");
  await tab.send("CSS.enable");
  const { root } = await tab.send<{ root: { nodeId: number } }>(
    "DOM.getDocument",
    { depth: 0 },
  );
  const { nodeIds } = await tab.send<{ nodeIds: number[] }>(
    "DOM.querySelectorAll",
    {
      nodeId: root.nodeId,
      selector: options.pickers.map((p) => p.selector).join(", "),
    },
  );
  const count = await tab.evaluate<number>(mark(options.pickers));
  if (count !== nodeIds.length) {
    throw new Error(
      `${story}: ${nodeIds.length} nodes but ${count} picked; the page changed while read`,
    );
  }
  const elements: Record<string, Reading> = {};
  for (const [index, nodeId] of nodeIds.entries()) {
    const states = {} as Record<State, Record<string, Record<string, string>>>;
    for (const [state, forced] of Object.entries(STATES) as [
      State,
      readonly string[],
    ][]) {
      await tab.send("CSS.forcePseudoState", {
        nodeId,
        forcedPseudoClasses: [...forced],
      });
      await tab.evaluate(SETTLE);
      states[state] = await tab.evaluate(read(index));
      await tab.send("CSS.forcePseudoState", {
        nodeId,
        forcedPseudoClasses: [],
      });
    }
    for (const key of Object.keys(states.rest)) {
      const rest = states.rest[key];
      const reading = { rest } as Reading;
      for (const state of Object.keys(STATES) as State[]) {
        if (state === "rest") continue;
        const values = states[state][key] ?? {};
        const diff: Record<string, string> = {};
        for (const prop of new Set([
          ...Object.keys(rest),
          ...Object.keys(values),
        ])) {
          const value = values[prop] ?? "";
          if (value !== (rest[prop] ?? "")) diff[prop] = value;
        }
        reading[state] = diff;
      }
      elements[key] = reading;
    }
  }
  await tab.send("CSS.disable");
  await tab.send("DOM.disable");
  return { story, pointer: variant.pointer, mode: variant.mode, elements };
}

const fileOf = (story: string, variant: Variant) =>
  `${story}@${variantName(variant)}.json`;

async function runProbe(options: Options) {
  if (!options.allowOtherTree) assertServedFrom(options.url, ROOT);
  const index = (await (await fetch(`${options.url}/index.json`)).json()) as {
    entries: Record<string, { id: string; type: string }>;
  };
  const stories = Object.values(index.entries)
    .filter(
      (entry) =>
        entry.type === "story" &&
        (options.stories.has(entry.id) ||
          options.filters.some((filter) => entry.id.includes(filter))),
    )
    .map((entry) => entry.id)
    .sort();
  const started = Date.now();
  const dir = join(OUT, options.label);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  console.log(
    `${stories.length} stories, ${stories.length * options.variants.length} readings → ${dir}`,
  );
  const path = findChromium();
  if (path === null) {
    throw new Error(
      "no Chromium: set CHROMIUM to its path, or put chromium on PATH",
    );
  }
  const failures: string[] = [];
  let done = 0;
  // `hover:` asks the media query whether the pointer can hover, which only a browser's launch
  // sets: each pointer's readings run in a browser launched as it.
  for (const pointer of ["fine", "coarse"] as const) {
    const variants = options.variants.filter((v) => v.pointer === pointer);
    if (variants.length === 0) continue;
    const profileDir = join(OUT, `.profile-${process.pid}-${pointer}`);
    const browser = await launchChromium({ path, pointer, profileDir });
    try {
      const queue = stories.flatMap((story) =>
        variants.map((variant) => ({ story, variant })),
      );
      const worker = async () => {
        let tab = await openTab(browser.cdp);
        for (let job = queue.shift(); job !== undefined; job = queue.shift()) {
          const name = fileOf(job.story, job.variant);
          let attempt = 0;
          for (;;) {
            try {
              const reading = await probeStory(
                tab,
                options,
                job.story,
                job.variant,
              );
              writeFileSync(
                join(dir, name),
                `${JSON.stringify(reading, null, 1)}\n`,
              );
              break;
            } catch (error) {
              await tab.close().catch(() => {});
              tab = await openTab(browser.cdp);
              if (++attempt < 2) continue;
              failures.push(`${name}: ${(error as Error).message}`);
              console.warn(`  failed: ${name}: ${(error as Error).message}`);
              break;
            }
          }
          if (++done % 50 === 0) console.log(`  ${done} read`);
        }
        await tab.close();
      };
      await Promise.all(Array.from({ length: options.jobs }, worker));
    } finally {
      await browser.close();
      rmSync(profileDir, { recursive: true, force: true });
    }
  }
  const bytes = readdirSync(dir).reduce(
    (sum, file) => sum + statSync(join(dir, file)).size,
    0,
  );
  console.log(
    `${done} read, ${failures.length} failed, in ${((Date.now() - started) / 1000).toFixed(0)}s, ${(bytes / 1e6).toFixed(1)} MB`,
  );
  if (failures.length > 0) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  }
}

const cell = (value: string) => `\`${value.replaceAll("|", "\\|")}\``;

/** A state's values as read: rest's, with the state's differences over them. */
function stateOf(reading: Reading, state: State): Record<string, string> {
  if (state === "rest") return reading.rest;
  const values = { ...reading.rest };
  for (const [prop, value] of Object.entries(reading[state] ?? {})) {
    if (value === "") delete values[prop];
    else values[prop] = value;
  }
  return values;
}

function runCompare(a: string, b: string) {
  const dirA = join(OUT, a);
  const dirB = join(OUT, b);
  const out = join(OUT, `compare-${a}-${b}`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const filesA = new Set(readdirSync(dirA).filter((f) => f.endsWith(".json")));
  const filesB = new Set(readdirSync(dirB).filter((f) => f.endsWith(".json")));
  const rows: string[] = [];
  let elements = 0;
  for (const file of [...new Set([...filesA, ...filesB])].sort()) {
    const [story, combo] = file.replace(/\.json$/, "").split("@");
    if (!filesA.has(file) || !filesB.has(file)) {
      rows.push(
        `| ${story} | ${combo} | | | | only in ${filesA.has(file) ? a : b} | |`,
      );
      continue;
    }
    const readA = JSON.parse(
      readFileSync(join(dirA, file), "utf8"),
    ) as StoryReading;
    const readB = JSON.parse(
      readFileSync(join(dirB, file), "utf8"),
    ) as StoryReading;
    const keys = [
      ...new Set([
        ...Object.keys(readA.elements),
        ...Object.keys(readB.elements),
      ]),
    ];
    for (const key of keys.sort()) {
      elements++;
      const before = readA.elements[key];
      const after = readB.elements[key];
      if (!before || !after) {
        rows.push(
          `| ${story} | ${combo} | ${cell(key)} | | | only in ${before ? a : b} | |`,
        );
        continue;
      }
      for (const state of Object.keys(STATES) as State[]) {
        const x = stateOf(before, state);
        const y = stateOf(after, state);
        for (const prop of new Set([...Object.keys(x), ...Object.keys(y)])) {
          if (EXCLUDED.has(prop.replace(/^::[\w-]+ /, ""))) continue;
          if ((x[prop] ?? "") !== (y[prop] ?? "")) {
            rows.push(
              `| ${story} | ${combo} | ${cell(key)} | ${state} | ${prop} | ${cell(x[prop] ?? "")} | ${cell(y[prop] ?? "")} |`,
            );
          }
        }
      }
    }
  }
  const total = new Set([...filesA, ...filesB]).size;
  const report = [
    `# ${a} → ${b}`,
    "",
    `${total} readings, ${elements} elements, ${rows.length} differences.`,
    ...(rows.length > 0
      ? [
          "",
          "| Story | Pointer-mode | Element | State | Property | Before | After |",
          "|---|---|---|---|---|---|---|",
          ...rows,
        ]
      : []),
    "",
  ].join("\n");
  writeFileSync(join(out, "report.md"), report);
  console.log(
    report.length > 20_000 ? `${report.slice(0, 20_000)}\n…` : report,
  );
  if (rows.length > 0) process.exitCode = 1;
}

const parsed = parseArgs(process.argv.slice(2));
if ("compare" in parsed) runCompare(...parsed.compare);
else await runProbe(parsed);
