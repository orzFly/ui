import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  type Completion,
  type CompletionSource,
  completionStatus,
} from "@codemirror/autocomplete";
import { createCommandRegistry, type ValueProviders } from "@orz/query";
import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkdownEditor } from "../src/components/markdown-editor.tsx";
import {
  completionRowClass,
  completionWith,
  reactOption,
} from "../src/extensions/completion.ts";
import { commandCompletionSource } from "../src/extensions/slash-commands.ts";
import { cmType, cmView } from "./cm.ts";

const people = new WeakMap<Completion, string>();

const mentions: CompletionSource = (context) => {
  const match = context.matchBefore(/@\w*$/);
  if (match === null) return null;
  const options = ["alice", "bot-one"].map((login) => {
    const option: Completion = { label: `@${login}` };
    people.set(option, login.slice(0, 1).toUpperCase());
    return option;
  });
  // A row nobody is recorded for keeps the plain look.
  options.push({ label: "@everyone" });
  return { from: match.from, options, validFor: /^@\w*$/ };
};

const avatar = reactOption(20, "cm-completionAvatar", (completion) => {
  const initial = people.get(completion);
  return initial === undefined ? null : <b data-avatar>{initial}</b>;
});

function mount() {
  return render(
    <MarkdownEditor
      ariaLabel="Body"
      extensions={completionWith([mentions], {
        optionClass: (c) => (people.has(c) ? completionRowClass.drawn : ""),
        addToOptions: [avatar],
      })}
    />,
  );
}

async function open(root: HTMLElement) {
  act(() => cmType(root, "@"));
  await waitFor(() =>
    expect(completionStatus(cmView(root).state)).toBe("active"),
  );
  await waitFor(() =>
    expect(root.querySelectorAll("[data-avatar]")).toHaveLength(2),
  );
}

/**
 * Avatars drawn in each of the ways an app may: bare, wrapped in a span of its
 * own, wearing an `AvatarBadge` (as an agent's does), and both. The markup is
 * @orz/ui's `Avatar` and `AvatarBadge`, by their slots.
 */
const DRAWN: Record<string, { wrapped: boolean; badge: boolean }> = {
  alice: { wrapped: false, badge: false },
  newcomer: { wrapped: true, badge: false },
  "bot-one": { wrapped: false, badge: true },
  "claude-agent": { wrapped: true, badge: true },
};

const logins = new WeakMap<Completion, string>();

const everyone: CompletionSource = (context) => {
  const match = context.matchBefore(/@[\w-]*$/);
  if (match === null) return null;
  const options = Object.keys(DRAWN).map((login) => {
    const option: Completion = { label: `@${login}` };
    logins.set(option, login);
    return option;
  });
  return { from: match.from, options, validFor: /^@[\w-]*$/ };
};

const anyAvatar = reactOption(20, "cm-completionAvatar", (completion) => {
  const login = logins.get(completion);
  const how = login === undefined ? undefined : DRAWN[login];
  if (login === undefined || how === undefined) return null;
  const avatar = (
    <span data-slot="avatar" data-size="sm" data-login={login}>
      {login.slice(0, 1).toUpperCase()}
      {how.badge && (
        <span data-slot="avatar-badge">
          <svg />
        </span>
      )}
    </span>
  );
  return how.wrapped ? <span className="relative">{avatar}</span> : avatar;
});

function mountWrapped() {
  return render(
    <MarkdownEditor
      ariaLabel="Body"
      extensions={completionWith([everyone], {
        optionClass: (c) => (logins.has(c) ? completionRowClass.drawn : ""),
        addToOptions: [anyAvatar],
      })}
    />,
  );
}

async function openWrapped(root: HTMLElement) {
  act(() => cmType(root, "@"));
  await waitFor(() =>
    expect(root.querySelectorAll("[data-login]")).toHaveLength(4),
  );
}

describe("completion rows drawn by React", () => {
  it("draws a part on the rows it knows, and tags them with the row class", async () => {
    const { container } = mount();
    await open(container);
    const rows = [...container.querySelectorAll(".cm-tooltip-autocomplete li")];
    expect(
      rows.map((row) => row.className.includes("cm-completion-drawn")),
    ).toEqual([true, true, false]);
    expect(
      rows.map(
        (row) => row.querySelector(".cm-completionAvatar")?.textContent ?? null,
      ),
    ).toEqual(["A", "B", null]);
  });

  it("sizes an avatar in a drawn row to the row's line", async () => {
    const { container } = mount();
    await open(container);
    const drawn = container.querySelector<HTMLElement>("[data-avatar]");
    if (drawn === null) throw new Error("no avatar drawn");
    drawn.dataset.slot = "avatar";
    expect(getComputedStyle(drawn).width).toBe("18px");
    expect(getComputedStyle(drawn).height).toBe("18px");
  });

  it("sizes an avatar the app wrapped as one it did not, a badged one a step larger", async () => {
    const { container } = mountWrapped();
    await openWrapped(container);
    const size = (login: string) => {
      const avatar = container.querySelector(`[data-login=${login}]`);
      if (avatar === null) throw new Error(`no avatar for ${login}`);
      const style = getComputedStyle(avatar);
      return [style.width, style.height];
    };
    // However deep the app put it, an avatar is the line's size: how the app
    // wraps it is not what decides.
    expect(size("alice")).toEqual(["18px", "18px"]);
    expect(size("newcomer")).toEqual(["18px", "18px"]);
    // One wearing an AvatarBadge is a step up, wrapped or not, and its badge
    // holds its icon rather than shrinking to the dot a small avatar's is.
    expect(size("bot-one")).toEqual(["20px", "20px"]);
    expect(size("claude-agent")).toEqual(["20px", "20px"]);
    for (const login of ["bot-one", "claude-agent"]) {
      const badge = container.querySelector(
        `[data-login=${login}] > [data-slot=avatar-badge]`,
      );
      const icon = badge?.querySelector("svg");
      if (!badge || !icon) throw new Error(`no badge for ${login}`);
      expect(getComputedStyle(badge).width).toBe("10px");
      expect(getComputedStyle(icon).display).toBe("block");
      expect(getComputedStyle(icon).width).toBe("8px");
    }
  });

  it("stands a drawn part in the icon's column, so every row's text starts at one place", async () => {
    const { container } = mount();
    await open(container);
    const [person, , plain] = container.querySelectorAll<HTMLElement>(
      ".cm-tooltip-autocomplete li",
    );
    const icon = plain?.querySelector(".cm-completionIcon");
    const part = person?.querySelector(".cm-completionAvatar");
    if (!person || !plain || !icon || !part) throw new Error("rows not drawn");
    expect(getComputedStyle(icon).width).toBe("14px");
    expect(getComputedStyle(part).width).toBe("14px");
    expect(getComputedStyle(part).justifyContent).toBe("center");
    expect(getComputedStyle(part).flexShrink).toBe("0");
    expect(getComputedStyle(person).gap).toBe(getComputedStyle(plain).gap);
  });

  it("unmounts a part's root once its row has left the DOM", async () => {
    const { container } = mount();
    await open(container);
    const first = container.querySelector(".cm-completionAvatar");
    act(() => cmType(container, ""));
    await waitFor(() =>
      expect(container.querySelector(".cm-tooltip-autocomplete")).toBeNull(),
    );
    expect(first?.isConnected).toBe(false);
    // The next render sweeps what the last one left behind.
    await delay(0);
    await open(container);
    expect(first?.childNodes).toHaveLength(0);
  });
});

const statuses = new WeakMap<Completion, string>();

const references: CompletionSource = (context) => {
  const match = context.matchBefore(/#\d*$/);
  if (match === null) return null;
  const options = ["812", "809"].map((id) => {
    const option: Completion = { label: `#${id}`, detail: `Task ${id}` };
    statuses.set(option, id === "812" ? "open" : "closed");
    return option;
  });
  // A row nobody drew an icon for keeps the type's own.
  options.push({ label: "#1", detail: "Task 1" });
  return { from: match.from, options, validFor: /^#\d*$/ };
};

const statusIcon = reactOption(20, "cm-completionStatus", (completion) => {
  const status = statuses.get(completion);
  return status === undefined ? null : <svg data-status={status} />;
});

const statusPill = reactOption(90, "cm-completionPill", (completion) => {
  const status = statuses.get(completion);
  return status === undefined ? null : <span>{status}</span>;
});

function mountIcons() {
  return render(
    <MarkdownEditor
      ariaLabel="Body"
      extensions={completionWith([references], {
        optionClass: (c) => (statuses.has(c) ? completionRowClass.icon : ""),
        addToOptions: [statusIcon, statusPill],
      })}
    />,
  );
}

async function openIcons(root: HTMLElement) {
  act(() => cmType(root, "#"));
  await waitFor(() =>
    expect(root.querySelectorAll("[data-status]")).toHaveLength(2),
  );
  const rows = [
    ...root.querySelectorAll<HTMLElement>(".cm-tooltip-autocomplete li"),
  ];
  // In the label's order, as CodeMirror sorts them.
  expect(
    rows.map((row) => row.classList.contains("cm-completion-icon")),
  ).toEqual([false, true, true]);
  return rows;
}

/** completionTheme's declarations for `selector`, as CodeMirror mounted them. */
function themeRule(selector: string): string | undefined {
  const theme = [...document.querySelectorAll("style")]
    .map((style) => style.textContent)
    .join("\n");
  const at = theme.indexOf(`${selector} {`);
  if (at < 0) return undefined;
  return theme.slice(at, theme.indexOf("}", at));
}

describe("completion rows with an icon of the app's own", () => {
  it("stands the icon in the type icon's column, sized to it and centred in it", async () => {
    const { container } = mountIcons();
    const [plain, task] = await openIcons(container);
    const icon = plain?.querySelector(".cm-completionIcon");
    const part = task?.querySelector<HTMLElement>(".cm-completionStatus");
    const svg = part?.querySelector("svg");
    if (!task || !icon || !part || !svg) throw new Error("rows not drawn");
    expect(getComputedStyle(part).width).toBe(getComputedStyle(icon).width);
    expect(getComputedStyle(part).justifyContent).toBe("center");
    expect(getComputedStyle(part).flexShrink).toBe("0");
    expect([getComputedStyle(svg).width, getComputedStyle(svg).height]).toEqual(
      ["14px", "14px"],
    );
    const own = task.querySelector(".cm-completionIcon");
    expect(own && getComputedStyle(own).display).toBe("none");
    expect(getComputedStyle(task).gap).toBe(getComputedStyle(plain).gap);
  });

  it("keeps the label code and the row on the plain rows' baseline", async () => {
    const { container } = mountIcons();
    const [plain, task] = await openIcons(container);
    const label = task?.querySelector(".cm-completionLabel");
    const plainLabel = plain?.querySelector(".cm-completionLabel");
    if (!task || !plain || !label || !plainLabel) throw new Error("no rows");
    for (const property of ["fontFamily", "fontSize", "lineHeight"] as const) {
      expect(getComputedStyle(label)[property]).toBe(
        getComputedStyle(plainLabel)[property],
      );
    }
    expect(getComputedStyle(task).alignItems).toBe("baseline");
    expect(getComputedStyle(task).paddingTop).toBe(
      getComputedStyle(plain).paddingTop,
    );
    // Not centred as a drawn row's part is: it stands on the row's line,
    // which an empty character holds in the row's own face and size.
    expect(
      getComputedStyle(task.querySelector(".cm-completionStatus") as Element)
        .alignSelf,
    ).not.toBe("center");
    const holder = themeRule(
      ".cm-completion-icon > .cm-completionPart:first-of-type::before",
    );
    expect(holder).toMatch(/content: ?['"]\\200b['"]/);
    expect(holder).not.toMatch(/font-size|line-height/);
  });
});

interface StyleRule {
  selector: string;
  variants: string[];
  declarations: Record<string, string>;
}

/** A selector list split at its own commas, not at those inside `:is(…)`. */
function selectorList(list: string): string[] {
  const selectors: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === "(") depth++;
    else if (list[i] === ")") depth--;
    else if (list[i] === "," && depth === 0) {
      selectors.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  selectors.push(list.slice(start).trim());
  return selectors;
}

/**
 * A stylesheet written with nesting and Tailwind's `@variant`, flattened: a
 * rule per selector, written in full, with the variants it sits under.
 */
function flatten(css: string): StyleRule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: StyleRule[] = [];
  let at = 0;
  const block = (selectors: string[], variants: string[]) => {
    const declarations: Record<string, string> = {};
    let buffer = "";
    while (at < text.length) {
      const c = text[at++];
      if (c === "{") {
        const prelude = buffer.trim();
        buffer = "";
        const variant = /^@variant ([\w-]+)$/.exec(prelude);
        if (variant) {
          block(selectors, [...variants, variant[1] as string]);
          continue;
        }
        const nested = selectorList(prelude).flatMap((child) =>
          selectors.length === 0
            ? [child]
            : selectors.map((parent) =>
                child.includes("&")
                  ? child.replaceAll("&", parent)
                  : `${parent} ${child}`,
              ),
        );
        block(nested, variants);
      } else if (c === "}") {
        break;
      } else if (c === ";") {
        const colon = buffer.indexOf(":");
        if (colon > 0) {
          declarations[buffer.slice(0, colon).trim()] = buffer
            .slice(colon + 1)
            .trim();
        }
        buffer = "";
      } else {
        buffer += c;
      }
    }
    if (Object.keys(declarations).length === 0) return;
    for (const selector of selectors) {
      rules.push({ selector, variants, declarations });
    }
  };
  block([], []);
  return rules;
}

describe("completion rows under raymond", () => {
  // happy-dom lays nothing out, and reads no selector Tailwind writes a
  // variant as, so this holds styles.css to what keeps every row one height
  // in a browser, whatever fonts it has. A row is the union of the lines its
  // parts stand on, aligned at their baseline, and raymond's line is exactly
  // as tall as its face: a part in another face or size on a line of its own
  // sits a pixel off it, and the row grew by the pixel (19px against a drawn
  // row's 18px with fallback fonts, 20px with Tahoma's and Courier New's
  // metrics).
  const raymond = flatten(
    readFileSync(join(import.meta.dirname, "../styles.css"), "utf8"),
  ).filter((rule) => rule.variants.includes("raymond"));
  /** What the raymond rules for `el`, or for its `pseudo`, set `property` to. */
  const raymondValue = (el: Element, property: string, pseudo = "") =>
    raymond
      .filter(({ selector }) =>
        pseudo === ""
          ? !selector.includes("::") && el.matches(selector)
          : selector.endsWith(pseudo) &&
            el.matches(selector.slice(0, -pseudo.length)),
      )
      .map((rule) => rule.declarations[property])
      .filter((value) => value !== undefined)
      .at(-1);

  it("gives a row's parts no line but the one its icon column holds in the row's face", async () => {
    const { container } = mount();
    await open(container);
    // The row's own size and line, as completionTheme sets them.
    const theme = [...document.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("\n");
    const size = /tooltip-autocomplete > ul \{[^}]*font-size: ([^;}]+)/.exec(
      theme,
    )?.[1];
    const line =
      /tooltip-autocomplete > ul > li \{[^}]*line-height: ([^;}]+)/.exec(
        theme,
      )?.[1];
    expect([size, line]).toEqual([
      "var(--text-ui)",
      "var(--text-ui--line-height)",
    ]);
    const rows = [...container.querySelectorAll(".cm-tooltip-autocomplete li")];
    // Two people's drawn rows, and @everyone's plain one, which has neither a
    // type nor a detail: its icon column is all that can hold its line.
    expect(
      rows.map((row) => row.classList.contains(completionRowClass.drawn)),
    ).toEqual([true, true, false]);
    for (const row of rows) {
      const label = row.querySelector(".cm-completionLabel");
      const icon = row.querySelector(".cm-completionIcon");
      const matched = [...row.querySelectorAll(".cm-completionMatchedText")];
      if (!label || !icon) throw new Error("row not drawn");
      expect(matched).not.toHaveLength(0);
      for (const part of matched) {
        expect(raymondValue(part, "line-height")).toBe("0");
      }
      if (row.classList.contains(completionRowClass.drawn)) {
        // Its label is in the row's face, on the row's line; its icon is hidden.
        expect(raymondValue(label, "line-height")).toBeUndefined();
        continue;
      }
      expect(raymondValue(label, "line-height")).toBe("0");
      expect(raymondValue(icon, "line-height")).toBe("0");
      expect(raymondValue(icon, "content", "::before")).toBe('"\\200b"');
      expect(raymondValue(icon, "font-size", "::before")).toBe(size);
      expect(raymondValue(icon, "line-height", "::before")).toBe(line);
    }
  });

  it("keeps every avatar at the style's small size, wrapped or badged", async () => {
    const { container } = mountWrapped();
    await openWrapped(container);
    for (const avatar of container.querySelectorAll("[data-login]")) {
      expect([
        raymondValue(avatar, "width"),
        raymondValue(avatar, "height"),
      ]).toEqual(["1rem", "1rem"]);
    }
  });

  it("gives an icon row's label no line, so the icon's column holds the row's", async () => {
    const { container } = mountIcons();
    const rows = await openIcons(container);
    for (const row of rows.filter((each) =>
      each.classList.contains(completionRowClass.icon),
    )) {
      const label = row.querySelector(".cm-completionLabel");
      const part = row.querySelector(".cm-completionStatus");
      if (!label || !part) throw new Error("row not drawn");
      expect(raymondValue(label, "line-height")).toBe("0");
      for (const matched of row.querySelectorAll(".cm-completionMatchedText")) {
        expect(raymondValue(matched, "line-height")).toBe("0");
      }
      // The part and the character holding its line keep the row's face and
      // line, which completionTheme gives them by inheritance.
      for (const property of ["line-height", "font-size", "font-family"]) {
        expect(raymondValue(part, property)).toBeUndefined();
        expect(raymondValue(part, property, "::before")).toBeUndefined();
      }
      expect(raymondValue(row, "padding-block")).toBeUndefined();
    }
  });
});

describe("slash-command argument rows drawn by the app", () => {
  type Status = { value: string; tone: string };
  const registry = createCommandRegistry([
    {
      name: "move",
      detail: "change status",
      args: [{ name: "status", value: { kind: "named", source: "status" } }],
      summarize: () => "move",
      compile: () => "move",
    },
  ]);
  const options: Status[] = [
    { value: "Todo", tone: "neutral" },
    { value: "Done", tone: "success" },
  ];
  const providers: ValueProviders = { status: { options } };
  const statuses = new WeakMap<Completion, Status>();
  const pill = reactOption(20, "cm-completionPill", (completion) => {
    const status = statuses.get(completion);
    return status === undefined ? null : (
      <b data-tone={status.tone}>{status.value}</b>
    );
  });

  it("draws each argument as the app draws its value, in the row's face", async () => {
    const { container } = render(
      <MarkdownEditor
        ariaLabel="Body"
        extensions={completionWith(
          [
            commandCompletionSource(
              () => registry,
              () => providers,
              {
                argumentOption: (completion, { option, spec }) => {
                  if (spec.kind === "named" && spec.source === "status") {
                    statuses.set(completion, option as Status);
                  }
                  return completion;
                },
              },
            ),
          ],
          {
            optionClass: (c) =>
              statuses.has(c) ? completionRowClass.face : "",
            addToOptions: [pill],
          },
        )}
      />,
    );
    act(() => cmType(container, "/move "));
    await waitFor(() =>
      expect(container.querySelectorAll("[data-tone]")).toHaveLength(2),
    );
    const rows = [...container.querySelectorAll(".cm-tooltip-autocomplete li")];
    expect(
      rows.map((row) => row.className.includes("cm-completion-face")),
    ).toEqual([true, true]);
    expect(
      rows.map((row) =>
        row.querySelector("[data-tone]")?.getAttribute("data-tone"),
      ),
    ).toEqual(["neutral", "success"]);
    // The face stands where the label would, with the type's icon ahead of
    // it in the column every row shares.
    const icon = rows[0]?.querySelector(".cm-completionIcon");
    if (!icon) throw new Error("no icon column");
    const style = getComputedStyle(icon);
    expect([style.display, style.order]).toEqual(["inline-block", "-1"]);
  });
});

describe("the package's own rows", () => {
  const registry = createCommandRegistry([
    {
      name: "close",
      detail: "close it",
      args: [],
      summarize: () => "close",
      compile: () => "close",
    },
  ]);

  function mountCommands() {
    return render(
      <MarkdownEditor
        ariaLabel="Body"
        extensions={completionWith([commandCompletionSource(() => registry)])}
      />,
    );
  }

  /** Every icon a mounted theme draws, by the completion type it is for. */
  function typeIcons(): Map<string, string> {
    const css = [...document.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("\n");
    const icons = new Map<string, string>();
    for (const [, selectors = "", body = ""] of css.matchAll(
      /([^{}]+)\{([^}]*)\}/g,
    )) {
      const content = /content:\s*(['"])(.*?)\1/.exec(body)?.[2];
      if (content === undefined) continue;
      for (const [, type] of selectors.matchAll(
        /\.cm-completionIcon-([\w-]+):{1,2}after/g,
      )) {
        if (type !== undefined) icons.set(type, content);
      }
    }
    return icons;
  }

  // The label is what gets typed, so a screen reader reads it and the
  // typed text matches it; an icon of its first character shows it twice.
  it.each([
    ["/", "/close"],
    ["<", "<details>"],
  ])("draws no icon of the %s its label starts with", async (typed, label) => {
    const { container } = mountCommands();
    act(() => cmType(container, typed));
    await waitFor(() =>
      expect(container.querySelector(".cm-completionLabel")?.textContent).toBe(
        label,
      ),
    );
    const icon = container.querySelector(".cm-completionIcon");
    const type = [...(icon?.classList ?? [])]
      .find((name) => name.startsWith("cm-completionIcon-"))
      ?.slice("cm-completionIcon-".length);
    if (type === undefined) throw new Error("row has no type");
    // CodeMirror's own types do draw one here, so the search finds rules.
    expect(typeIcons().size).toBeGreaterThan(0);
    expect(typeIcons().has(type)).toBe(false);
  });

  it("holds the row's line in the icon column, icon or none", async () => {
    const { container } = mountCommands();
    act(() => cmType(container, "/"));
    await waitFor(() =>
      expect(container.querySelector(".cm-completionIcon")).not.toBeNull(),
    );
    expect(themeRule(".cm-completionIcon::before")).toMatch(
      /content: ?['"]\\200b['"]/,
    );
  });
});
