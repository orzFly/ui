import { setTimeout as delay } from "node:timers/promises";
import {
  type Completion,
  type CompletionSource,
  completionStatus,
} from "@codemirror/autocomplete";
import { EditorView } from "@codemirror/view";
import { createCommandRegistry, type ValueProviders } from "@orz/query";
import { Avatar, AvatarBadge } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { partClass } from "@orz/ui/names";
import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkdownEditor } from "../src/components/markdown-editor.tsx";
import {
  completionRowClass,
  completionWith,
  reactOption,
} from "../src/extensions/completion.ts";
import { commandCompletionSource } from "../src/extensions/slash-commands.ts";
import { cmInput, cmType, cmView } from "./cm.ts";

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

const initials = reactOption(90, "cm-completionInitials", (completion) => {
  const initial = people.get(completion);
  return initial === undefined ? null : <b>{initial}</b>;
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
 * own, wearing an `AvatarBadge` (as an agent's does), and both.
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
    <Avatar size="sm" data-login={login}>
      {login.slice(0, 1).toUpperCase()}
      {how.badge && (
        <AvatarBadge>
          <svg />
        </AvatarBadge>
      )}
    </Avatar>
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

// The list opens inside the editor, and a markdown document round that sets
// one item of a list off the last (@orz/ui-markdown's `li + li`).
it("a completion row states that it has no margin", async () => {
  const { container } = mount();
  await open(container);
  const rows = container.querySelectorAll(".cm-tooltip-autocomplete li");
  expect(rows.length).toBeGreaterThan(1);
  for (const row of rows)
    expect(parseFloat(getComputedStyle(row).marginTop)).toBe(0);
});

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

  // CodeMirror reads how wide a list is in the frame after it builds it, and a
  // part drawn later than that widens a list that is already up (UI-772).
  it("draws every row's part in the task the list is built in, at each key", async () => {
    const built: { rows: number; drawn: number }[] = [];
    const parts = (view: EditorView, selector: string) =>
      view.dom.querySelectorAll(`.cm-tooltip-autocomplete ${selector}`).length;
    let list: Element | null = null;
    const { container } = render(
      <MarkdownEditor
        ariaLabel="Body"
        extensions={[
          completionWith([mentions], {
            optionClass: (c) => (people.has(c) ? completionRowClass.drawn : ""),
            addToOptions: [avatar, initials],
          }),
          EditorView.updateListener.of(({ view }) => {
            const now = view.dom.querySelector(".cm-tooltip-autocomplete > ul");
            if (now === null || now === list) return;
            list = now;
            queueMicrotask(() =>
              built.push({
                rows: parts(view, ".cm-completionPart"),
                drawn: parts(view, ".cm-completionPart > b"),
              }),
            );
          }),
        ]}
      />,
    );
    await open(container);
    act(() => cmInput(container, "b"));
    await waitFor(() => expect(built).toHaveLength(2));
    expect(built).toEqual([
      { rows: 4, drawn: 4 },
      { rows: 2, drawn: 2 },
    ]);
  });

  it("sizes an avatar in a drawn row to the row's line", async () => {
    const { container } = mount();
    await open(container);
    const drawn = container.querySelector<HTMLElement>("[data-avatar]");
    if (drawn === null) throw new Error("no avatar drawn");
    drawn.className = partClass("avatar");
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
    // Read from the theme: happy-dom takes `:not(span ~ .x)` for `:not(.x)`.
    const sized = themeRule(
      ".cm-completion-icon > .cm-completionPart:not(:where(span) ~ .cm-completionPart) > svg",
    );
    expect(sized).toMatch(/[^-]width: 0\.875rem/);
    expect(sized).toMatch(/[^-]height: 0\.875rem/);
    expect(part.matches(":first-of-type")).toBe(true);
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

describe("whole command lines", () => {
  const registry = createCommandRegistry([
    {
      name: "close",
      detail: "close it",
      args: [],
      summarize: () => "close",
      compile: () => "close",
    },
    {
      name: "label",
      detail: "add a label",
      args: [
        {
          name: "label",
          value: { kind: "named", source: "label" },
          rest: true,
        },
      ],
      foundByValue: true,
      summarize: () => "label",
      compile: () => "label",
    },
    {
      name: "assign",
      detail: "assign someone",
      args: [{ name: "login", value: { kind: "named", source: "member" } }],
      foundByValue: true,
      summarize: () => "assign",
      compile: () => "assign",
    },
  ]);
  const providers: ValueProviders = {
    label: { options: [{ value: "bug" }, { value: "closed" }] },
    member: { options: [{ value: "alice", hint: "Maintainer" }] },
  };
  const faces = new WeakMap<Completion, string>();
  const people = new WeakMap<Completion, string>();
  const face = reactOption(20, "cm-completionFace", (completion) => {
    const value = faces.get(completion);
    return value === undefined ? null : <b data-face>{value}</b>;
  });
  const avatar = reactOption(20, "cm-completionAvatar", (completion) => {
    const login = people.get(completion);
    return login === undefined ? null : <b data-avatar>{login[0]}</b>;
  });

  /** A panel whose app draws a label as a chip and a person's avatar, or draws nothing. */
  function mountLines(drawn: boolean) {
    return render(
      <MarkdownEditor
        ariaLabel="Body"
        extensions={completionWith(
          [
            commandCompletionSource(
              () => registry,
              () => providers,
              drawn
                ? {
                    argumentOption: (completion, { option, spec }) => {
                      if (spec.kind !== "named") return completion;
                      if (spec.source === "label") {
                        faces.set(completion, option.value);
                      } else {
                        people.set(completion, option.value);
                      }
                      return completion;
                    },
                  }
                : {},
            ),
          ],
          {
            optionClass: (c) =>
              faces.has(c)
                ? completionRowClass.face
                : people.has(c)
                  ? completionRowClass.drawn
                  : "",
            addToOptions: [face, avatar],
          },
        )}
      />,
    );
  }

  async function rowsFor(root: HTMLElement, typed: string, count: number) {
    act(() => cmType(root, typed));
    await waitFor(() =>
      expect(root.querySelectorAll(".cm-tooltip-autocomplete li")).toHaveLength(
        count,
      ),
    );
    return [
      ...root.querySelectorAll<HTMLElement>(".cm-tooltip-autocomplete li"),
    ];
  }

  const part = (row: Element | undefined, selector: string) => {
    const found = row?.querySelector(selector);
    if (!found) throw new Error(`no ${selector}`);
    return found;
  };

  it("leads a whole line with its command, so it reads as it will be written", async () => {
    const { container } = mountLines(true);
    const [name, line] = await rowsFor(container, "/clo", 2);
    expect(line?.classList.contains("cm-completion-line")).toBe(true);
    const first = line?.firstElementChild;
    expect(first?.className).toBe("cm-completionCommand");
    expect(first?.textContent).toBe("/label");
    expect(line?.textContent?.startsWith("/label")).toBe(true);
    // A command's name is no line, and draws no command before itself.
    expect(name?.classList.contains("cm-completion-line")).toBe(false);
    expect(name?.querySelector(".cm-completionCommand")).toBeNull();
  });

  it("stands the chip after the command, in the value's place", async () => {
    const { container } = mountLines(true);
    const [line] = await rowsFor(container, "/bug", 1);
    expect(getComputedStyle(part(line, ".cm-completionLabel")).display).toBe(
      "none",
    );
    // Unset is 0, which happy-dom reports as an empty string.
    const order = (selector: string) =>
      Number(getComputedStyle(part(line, selector)).order || 0);
    expect(
      [".cm-completionIcon", ".cm-completionCommand", ".cm-completionFace"].map(
        order,
      ),
    ).toEqual([-2, -1, 0]);
  });

  it("stands a drawn part after the command at its own width, the icon column kept", async () => {
    const { container } = mountLines(true);
    const [line] = await rowsFor(container, "/ali", 1);
    expect(line?.classList.contains("cm-completion-drawn")).toBe(true);
    expect(getComputedStyle(part(line, ".cm-completionIcon")).display).not.toBe(
      "none",
    );
    expect(getComputedStyle(part(line, ".cm-completionAvatar")).width).not.toBe(
      "14px",
    );
  });

  it("shows the value as code where the app draws nothing, the command set as a name is", async () => {
    const { container } = mountLines(false);
    const [name, line] = await rowsFor(container, "/clo", 2);
    expect(part(line, ".cm-completionLabel").textContent).toBe("closed");
    expect(
      getComputedStyle(part(line, ".cm-completionLabel")).display,
    ).not.toBe("none");
    for (const property of ["fontFamily", "fontSize", "lineHeight"] as const) {
      expect(
        getComputedStyle(part(line, ".cm-completionCommand"))[property],
      ).toBe(getComputedStyle(part(name, ".cm-completionLabel"))[property]);
    }
  });
});

describe("a value too long for its row", () => {
  const registry = createCommandRegistry([
    {
      name: "label",
      detail: "add a label",
      args: [{ name: "label", value: { kind: "named", source: "label" } }],
      summarize: () => "label",
      compile: () => "label",
    },
    {
      name: "hide",
      detail: "hide it",
      args: [{ name: "how", value: { kind: "enum", values: ["force"] } }],
      summarize: () => "hide",
      compile: () => "hide",
    },
  ]);
  const providers: ValueProviders = {
    label: { options: [{ value: "waiting-on-upstream", hint: "Blocked" }] },
  };
  const chips = new WeakMap<Completion, string>();
  const chip = reactOption(20, "cm-completionFace", (completion) => {
    const value = chips.get(completion);
    return value === undefined ? null : <Badge>{value}</Badge>;
  });

  function mountChips() {
    return render(
      <MarkdownEditor
        ariaLabel="Body"
        extensions={completionWith(
          [
            commandCompletionSource(
              () => registry,
              () => providers,
              {
                argumentOption: (completion, { option, spec }) => {
                  if (spec.kind === "named")
                    chips.set(completion, option.value);
                  return completion;
                },
              },
            ),
          ],
          {
            optionClass: (c) => (chips.has(c) ? completionRowClass.face : ""),
            addToOptions: [chip],
          },
        )}
      />,
    );
  }

  async function row(root: HTMLElement, typed: string) {
    act(() => cmType(root, typed));
    await waitFor(() =>
      expect(root.querySelector(".cm-tooltip-autocomplete li")).not.toBeNull(),
    );
    return root.querySelector(".cm-tooltip-autocomplete li") as HTMLElement;
  }

  it("cuts a value it shows as code at its end", async () => {
    const { container } = mountChips();
    const plain = await row(container, "/hide ");
    const label = getComputedStyle(
      plain.querySelector(".cm-completionLabel") as Element,
    );
    expect([
      label.flexShrink,
      parseFloat(label.minWidth),
      label.overflowX,
      label.textOverflow,
    ]).toEqual(["1", 0, "clip", "ellipsis"]);
    // The clip stands out past the text by what the margin takes back.
    expect(label.paddingLeft).toBe(label.marginLeft.replace(/^-/, ""));
  });

  it("cuts a chip at its end, set as one line of text, its detail giving way first", async () => {
    const { container } = mountChips();
    const drawn = await row(container, "/label ");
    await waitFor(() =>
      expect(drawn.querySelector("[data-slot=badge]")).not.toBeNull(),
    );
    const face = drawn.querySelector(".cm-completionFace") as Element;
    expect(parseFloat(getComputedStyle(face).minWidth)).toBe(0);
    // The detail takes only the room the value leaves.
    const detail = drawn.querySelector(".cm-completionDetail") as Element;
    expect(parseFloat(getComputedStyle(detail).flexBasis)).toBe(0);
    const badge = getComputedStyle(
      drawn.querySelector("[data-slot=badge]") as Element,
    );
    expect([
      badge.display,
      parseFloat(badge.minWidth),
      badge.flexShrink,
      badge.textOverflow,
    ]).toEqual(["block", 0, "1", "ellipsis"]);
  });
});
