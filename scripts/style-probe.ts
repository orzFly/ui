// Reads the computed style of every button a Storybook story draws, at rest and in each state a
// pointer or a key puts it in, and compares two such readings property by property, so a change
// to how a button is styled that should draw nothing new can be shown to compute nothing new,
// down to a state a screenshot never catches (a hover, a press, a focus ring).
//
//   node scripts/style-probe.ts <label> [--url <storybook>] --filter <text>… [--jobs <n>]
//   node scripts/style-probe.ts --compare <a> <b>
//
// A reading opens each story whose id contains any --filter in a browser launched as a fine and
// as a coarse pointer (visual-pointer.ts), light and dark, and writes
// .tmp/style-probe/<label>/<story>@<pointer>-<mode>.json. It builds nothing: --url names a
// running Storybook (default http://localhost:6006). A comparison writes
// .tmp/style-probe/compare-<a>-<b>/report.md, one row per difference, and exits 1 when there is
// any.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Cdp, findChromium, launchChromium } from "./chromium.ts";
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

// What a button is, on either side of a change to how one is styled: the classes the button's
// recipe hands out mark it (`group/button` before UI-533, `orz-button` after), which reaches the
// buttons a part renders under a slot of its own (`toolbar-button`, `split-button-action`) and
// the links a caller styles with `buttonVariants`, as `[data-slot=button]` alone would not.
const SELECTOR =
  '[class~="group/button"], .orz-button, [data-slot=button], [data-slot=button-group]';

const STATES = {
  rest: [],
  hover: ["hover"],
  "hover+active": ["hover", "active"],
  "focus-visible": ["focus", "focus-visible"],
} as const;
type State = keyof typeof STATES;

const PROPERTIES = [
  "display",
  "position",
  "box-sizing",
  "width",
  "height",
  "min-width",
  "min-height",
  ...["top", "right", "bottom", "left"].flatMap((side) => [
    `margin-${side}`,
    `padding-${side}`,
    `border-${side}-width`,
    `border-${side}-color`,
    `border-${side}-style`,
  ]),
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "background-color",
  "background-image",
  "color",
  "opacity",
  "box-shadow",
  "outline-color",
  "outline-style",
  "outline-width",
  "outline-offset",
  "translate",
  "transform",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "text-decoration-line",
  "gap",
  "cursor",
  "pointer-events",
  "visibility",
  "contain",
  "vertical-align",
  "transition-property",
  "transition-duration",
];
const AFTER_PROPERTIES = [
  "content",
  "position",
  "width",
  "height",
  "min-width",
  "min-height",
  "translate",
];

/** One button's reading: per state, each property, its ::after's under `::after <property>`. */
type Reading = Record<State, Record<string, string>>;
interface StoryReading {
  story: string;
  pointer: Pointer;
  mode: string;
  /** Keyed by slot and accessible name, a repeated one by its place among its namesakes. */
  buttons: Record<string, Reading>;
}

interface Options {
  label: string;
  url: string;
  filters: string[];
  jobs: number;
}

function parseArgs(argv: string[]): { compare: [string, string] } | Options {
  const filters: string[] = [];
  const flags = new Map<string, string>();
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--compare") return { compare: [argv[i + 1], argv[i + 2]] };
    if (arg === "--filter") filters.push(argv[++i]);
    else if (arg.startsWith("--")) flags.set(arg.slice(2), argv[++i]);
    else rest.push(arg);
  }
  if (rest.length !== 1 || filters.length === 0) {
    throw new Error(
      "usage: style-probe.ts <label> [--url u] --filter t… [--jobs n] | --compare <a> <b>",
    );
  }
  return {
    label: rest[0],
    url: (flags.get("url") ?? "http://localhost:6006").replace(/\/$/, ""),
    filters,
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
    document.body.classList.contains("sb-show-errordisplay");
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

const KEYS = `(() => {
  const seen = new Map();
  const nameOf = (el) => {
    const label = el.getAttribute("aria-label");
    if (label) return label;
    const by = el.getAttribute("aria-labelledby");
    if (by) {
      const text = by.split(/\\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
      if (text.trim()) return text.trim().replace(/\\s+/g, " ");
    }
    const text = (el.textContent ?? "").trim().replace(/\\s+/g, " ");
    return text || el.getAttribute("title") || "";
  };
  return [...document.querySelectorAll(${JSON.stringify(SELECTOR)})].map((el) => {
    const key = (el.getAttribute("data-slot") ?? el.localName) + " " + JSON.stringify(nameOf(el));
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n === 1 ? key : key + " #" + n;
  });
})()`;

const read = (index: number) => `(() => {
  const el = document.querySelectorAll(${JSON.stringify(SELECTOR)})[${index}];
  const own = getComputedStyle(el);
  const after = getComputedStyle(el, "::after");
  const out = {};
  for (const p of ${JSON.stringify(PROPERTIES)}) out[p] = own.getPropertyValue(p);
  for (const p of ${JSON.stringify(AFTER_PROPERTIES)}) out["::after " + p] = after.getPropertyValue(p);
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
  base: string,
  story: string,
  variant: Variant,
): Promise<StoryReading> {
  const globals = [
    `theme:default_${variant.mode}`,
    `pointer:${variant.pointer}`,
  ];
  await tab.send("Page.navigate", {
    url: `${base}/iframe.html?id=${encodeURIComponent(story)}&viewMode=story&globals=${globals.join(";")}`,
  });
  await waitFor(tab, READY, `${story}: not rendered after 30s`);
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
    { nodeId: root.nodeId, selector: SELECTOR },
  );
  const keys = await tab.evaluate<string[]>(KEYS);
  if (keys.length !== nodeIds.length) {
    throw new Error(
      `${story}: ${nodeIds.length} nodes but ${keys.length} keys; the page changed while read`,
    );
  }
  const buttons: Record<string, Reading> = {};
  for (const [index, nodeId] of nodeIds.entries()) {
    const reading = {} as Reading;
    for (const [state, forced] of Object.entries(STATES) as [
      State,
      readonly string[],
    ][]) {
      await tab.send("CSS.forcePseudoState", {
        nodeId,
        forcedPseudoClasses: [...forced],
      });
      await tab.evaluate(SETTLE);
      reading[state] = await tab.evaluate(read(index));
      await tab.send("CSS.forcePseudoState", {
        nodeId,
        forcedPseudoClasses: [],
      });
    }
    buttons[keys[index]] = reading;
  }
  await tab.send("CSS.disable");
  await tab.send("DOM.disable");
  return { story, pointer: variant.pointer, mode: variant.mode, buttons };
}

const fileOf = (story: string, variant: Variant) =>
  `${story}@${variant.pointer}-${variant.mode}.json`;

async function runProbe(options: Options) {
  const index = (await (await fetch(`${options.url}/index.json`)).json()) as {
    entries: Record<string, { id: string; type: string }>;
  };
  const stories = Object.values(index.entries)
    .filter(
      (entry) =>
        entry.type === "story" &&
        options.filters.some((filter) => entry.id.includes(filter)),
    )
    .map((entry) => entry.id)
    .sort();
  const dir = join(OUT, options.label);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  console.log(
    `${stories.length} stories, ${stories.length * VARIANTS.length} readings → ${dir}`,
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
    const browser = await launchChromium({
      path,
      pointer,
      profileDir: join(OUT, `.profile-${process.pid}-${pointer}`),
    });
    try {
      const queue = stories.flatMap((story) =>
        VARIANTS.filter((variant) => variant.pointer === pointer).map(
          (variant) => ({ story, variant }),
        ),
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
                options.url,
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
    }
  }
  console.log(`${done} read, ${failures.length} failed`);
  if (failures.length > 0) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  }
}

const cell = (value: string) => `\`${value.replaceAll("|", "\\|")}\``;

function runCompare(a: string, b: string) {
  const dirA = join(OUT, a);
  const dirB = join(OUT, b);
  const out = join(OUT, `compare-${a}-${b}`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const filesA = new Set(readdirSync(dirA).filter((f) => f.endsWith(".json")));
  const filesB = new Set(readdirSync(dirB).filter((f) => f.endsWith(".json")));
  const rows: string[] = [];
  let buttons = 0;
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
        ...Object.keys(readA.buttons),
        ...Object.keys(readB.buttons),
      ]),
    ];
    for (const key of keys.sort()) {
      buttons++;
      const before = readA.buttons[key];
      const after = readB.buttons[key];
      if (!before || !after) {
        rows.push(
          `| ${story} | ${combo} | ${cell(key)} | | | only in ${before ? a : b} | |`,
        );
        continue;
      }
      for (const state of Object.keys(STATES) as State[]) {
        const props = new Set([
          ...Object.keys(before[state] ?? {}),
          ...Object.keys(after[state] ?? {}),
        ]);
        for (const prop of props) {
          const x = before[state]?.[prop] ?? "";
          const y = after[state]?.[prop] ?? "";
          if (x !== y) {
            rows.push(
              `| ${story} | ${combo} | ${cell(key)} | ${state} | ${prop} | ${cell(x)} | ${cell(y)} |`,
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
    `${total} readings, ${buttons} buttons, ${rows.length} differences.`,
    ...(rows.length > 0
      ? [
          "",
          "| Story | Pointer-mode | Button | State | Property | Before | After |",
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
