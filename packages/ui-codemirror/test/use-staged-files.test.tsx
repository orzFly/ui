import { redo, undo } from "@codemirror/commands";
import { hasUnsavedWork } from "@orz/ui/lib/unsaved-guard";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type EditorFileStaging,
  MarkdownEditor,
} from "../src/components/markdown-editor.tsx";
import { STAGED_FILE_TYPE } from "../src/extensions/staged-tokens.ts";
import {
  type StagedFiles,
  useStagedFiles,
} from "../src/hooks/use-staged-files.ts";
import { cleanupInAct } from "./cm.ts";
import {
  copyOut,
  dropFiles,
  type MountedStaging,
  mountStaging,
  pasteFiles,
  pasteText,
  textPaste,
} from "./staging.tsx";

afterEach(async () => {
  await cleanupInAct();
  vi.restoreAllMocks();
});

const image = (name: string) =>
  new File(["bytes"], name, { type: "image/png" });

/** Put the caret (or a selection) where the reader would. */
function select(mounted: MountedStaging, anchor: number, head = anchor) {
  act(() => {
    mounted.cm().dispatch({ selection: { anchor, head } });
  });
}

async function send(mounted: MountedStaging): Promise<string> {
  let sent = "";
  await act(async () => {
    sent = await mounted.hook().resolve(mounted.text());
  });
  return sent;
}

describe("staging a file names it once", () => {
  it("renames the clipboard default on paste", () => {
    const mounted = mountStaging();
    pasteFiles(mounted, image("image.png"));
    expect(mounted.text()).toMatch(
      /^ !\[image-\d{8}-\d{6}-[0-9a-f]{4}\.png\]\(staged:\d+-[a-z0-9]{4}\) $/,
    );
  });

  it("leaves the same file alone when it is dropped or picked", () => {
    const dropped = mountStaging();
    dropFiles(dropped, image("image.png"));
    expect(dropped.text()).toMatch(
      /^ !\[image\.png\]\(staged:\d+-[a-z0-9]{4}\) $/,
    );
    const picked = mountStaging();
    act(() => {
      picked.hook().stage([image("image.png")]);
    });
    expect(picked.text()).toMatch(
      /^ !\[image\.png\]\(staged:\d+-[a-z0-9]{4}\) $/,
    );
  });

  it("links the name the upload settled on, not the local one", async () => {
    const mounted = mountStaging({
      upload: () =>
        Promise.resolve({
          url: "https://files.example/813",
          filename: "shot-813.txt",
        }),
    });
    act(() => {
      mounted
        .hook()
        .stage([new File(["bytes"], "shot.txt", { type: "text/plain" })]);
    });
    expect(await send(mounted)).toBe(
      "[shot-813.txt](https://files.example/813)",
    );
  });
});

describe("what a staged file's chip is drawn from", () => {
  it("marks a pasted screenshot the editor renamed, and no other file", () => {
    const pasted = mountStaging();
    pasteFiles(pasted, image("image.png"));
    expect(pasted.hook().staged.map((item) => item.renamed)).toEqual([true]);

    const named = mountStaging();
    pasteFiles(named, image("before.png"));
    dropFiles(named, image("image.png"));
    act(() => {
      named.hook().stage([image("image.png")]);
    });
    expect(named.hook().staged.map((item) => item.renamed)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("keeps the mark on a screenshot another editor takes over", () => {
    const from = mountStaging();
    pasteFiles(from, image("image.png"));
    const name = from.hook().staged[0]?.file.name ?? "";
    const dragged = mountStaging();
    act(() => {
      dragged
        .cm()
        .contentDOM.dispatchEvent(stagedDrop(dragOut(from.root, name)));
    });
    expect(dragged.hook().staged.map((item) => item.renamed)).toEqual([true]);

    const pasted = mountStaging();
    pasteText(pasted, copyOut(from));
    expect(pasted.hook().staged.map((item) => item.renamed)).toEqual([true]);
  });

  it("hands the editor each file by its key", () => {
    const mounted = mountStaging();
    pasteFiles(mounted, image("shot.png"));
    const [item] = mounted.hook().staged;
    expect(mounted.hook().editor.entry(item?.key ?? "")).toBe(item);
    expect(mounted.hook().editor.entry("9-none")).toBeUndefined();
  });
});

describe("a staged file's upload status", () => {
  /** An editor on the hook, counting the redraws the hook asks of it. */
  function counted(upload: (file: File) => Promise<{ url: string }>) {
    let refreshes = 0;
    let latest: StagedFiles | null = null;
    function Harness() {
      const staging = useStagedFiles({ upload });
      latest = staging;
      const [editor] = useState<EditorFileStaging>(() => ({
        ...staging.editor,
        bind: (surface) =>
          staging.editor.bind(
            surface && {
              ...surface,
              refresh: () => {
                refreshes += 1;
                surface.refresh();
              },
            },
          ),
      }));
      return <MarkdownEditor staging={editor} />;
    }
    render(<Harness />);
    return { hook: () => latest as StagedFiles, refreshes: () => refreshes };
  }

  const statuses = (hook: StagedFiles) =>
    hook.staged.map(({ status, error }) => ({ status, error }));

  it("is uploading while resolve uploads it, and gone once it is up", async () => {
    let finish: (value: { url: string }) => void = () => {};
    const mounted = counted(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    const before = mounted.refreshes();
    let sending: Promise<string> = Promise.resolve("");
    act(() => {
      sending = mounted.hook().resolve(mounted.hook().staged[0]?.token ?? "");
    });
    expect(statuses(mounted.hook())).toEqual([
      { status: "uploading", error: undefined },
    ]);
    expect(mounted.refreshes()).toBe(before + 1);
    await act(async () => {
      finish({ url: "https://files.example/shot.png" });
      await sending;
    });
    expect(statuses(mounted.hook())).toEqual([
      { status: undefined, error: undefined },
    ]);
    expect(mounted.hook().staged[0]?.uploaded).toEqual({
      url: "https://files.example/shot.png",
    });
    expect(mounted.refreshes()).toBe(before + 2);
  });

  it("is failed with the message, and uploading again on a retry", async () => {
    let fail = true;
    let finish: (value: { url: string }) => void = () => {};
    const mounted = counted(() =>
      fail
        ? Promise.reject(new Error("too large"))
        : new Promise((resolve) => {
            finish = resolve;
          }),
    );
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    const text = mounted.hook().staged[0]?.token ?? "";
    const before = mounted.refreshes();
    await act(async () => {
      await expect(mounted.hook().resolve(text)).rejects.toThrow(
        /^shot\.png: too large$/,
      );
    });
    expect(statuses(mounted.hook())).toEqual([
      { status: "failed", error: "too large" },
    ]);
    expect(mounted.refreshes()).toBe(before + 2);
    fail = false;
    let sending: Promise<string> = Promise.resolve("");
    act(() => {
      sending = mounted.hook().resolve(text);
    });
    expect(statuses(mounted.hook())).toEqual([
      { status: "uploading", error: undefined },
    ]);
    await act(async () => {
      finish({ url: "https://files.example/shot.png" });
      await sending;
    });
  });

  it("has the editor redraw once the files are forgotten", () => {
    const mounted = counted(() =>
      Promise.resolve({ url: "https://files.example/x" }),
    );
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    const before = mounted.refreshes();
    act(() => mounted.hook().clear());
    expect(mounted.refreshes()).toBe(before + 1);
  });
});

describe("a staged file goes where the reader put it", () => {
  it("pastes its token at the caret and lists it", () => {
    const mounted = mountStaging({ initialValue: "before after" });
    select(mounted, 6);
    const event = pasteFiles(mounted, image("shot.png"));
    expect(event.defaultPrevented).toBe(true);
    expect(mounted.text()).toMatch(
      /^before !\[shot\.png\]\(staged:\d+-[a-z0-9]{4}\) {2}after$/,
    );
    expect(mounted.hook().staged.map((item) => item.file.name)).toEqual([
      "shot.png",
    ]);
  });

  it("replaces the selected text", () => {
    const mounted = mountStaging({ initialValue: "see HERE now" });
    select(mounted, 4, 8);
    pasteFiles(mounted, image("shot.png"));
    expect(mounted.text()).toMatch(
      /^see {2}!\[shot\.png\]\(staged:\d+-[a-z0-9]{4}\) {2}now$/,
    );
  });

  it("takes a dropped file without CodeMirror reading it in as text", async () => {
    const mounted = mountStaging();
    const event = dropFiles(
      mounted,
      new File(["file body"], "notes.txt", { type: "text/plain" }),
    );
    expect(event.defaultPrevented).toBe(true);
    expect(mounted.text()).toMatch(
      /^ \[notes\.txt\]\(staged:\d+-[a-z0-9]{4}\) $/,
    );
    // CodeMirror's own drop reads a file through FileReader, asynchronously.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mounted.text()).not.toContain("file body");
  });

  it("attaches at the caret once the reader has pressed in the editor", () => {
    const mounted = mountStaging({ initialValue: "one two" });
    fireEvent.pointerDown(mounted.cm().contentDOM);
    select(mounted, 3);
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    expect(mounted.text()).toMatch(
      /^one !\[shot\.png\]\(staged:\d+-[a-z0-9]{4}\) {2}two$/,
    );
  });

  it("attaches at the end when the reader never put the caret anywhere", () => {
    // Where autoFocus leaves it, say. Not autoFocus itself: happy-dom fires
    // selectionchange inside a focused view's update, which CodeMirror
    // refuses.
    const mounted = mountStaging({ initialValue: "one two" });
    select(mounted, 3);
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    expect(mounted.text()).toMatch(
      /^one two !\[shot\.png\]\(staged:\d+-[a-z0-9]{4}\) $/,
    );
  });

  it("goes past code rather than inside it", () => {
    const mounted = mountStaging({ initialValue: "see `code` here" });
    fireEvent.pointerDown(mounted.cm().contentDOM);
    select(mounted, "see `co".length);
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    const token = mounted.hook().staged[0]?.token ?? "";
    expect(mounted.text()).toBe(`see \`code\` ${token}  here`);
  });
});

describe("the text is the record of what is staged", () => {
  it("counts each editor's files from 1, under keys of their own", () => {
    const one = mountStaging();
    const two = mountStaging();
    act(() => {
      one.hook().stage([image("a.png"), image("b.png")]);
      two.hook().stage([image("c.png")]);
    });
    const keys = (mounted: MountedStaging) =>
      mounted.hook().staged.map((item) => item.key);
    expect(keys(one).map((key) => key.split("-")[0])).toEqual(["1", "2"]);
    expect(keys(two).map((key) => key.split("-")[0])).toEqual(["1"]);
    expect(keys(two)[0]).not.toBe(keys(one)[0]);
  });

  it("counts on past what the editor still holds when its text is sent", () => {
    const mounted = mountStaging({ initialValue: "![x](staged:1-zzzz)" });
    act(() => {
      mounted.hook().clear();
    });
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    expect(mounted.hook().staged[0]?.key).toMatch(/^2-/);
  });

  it("does not count on from a number nobody could have counted to", () => {
    const mounted = mountStaging({
      initialValue: "![x](staged:1000000000000000000000-zzzz)",
    });
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    expect(mounted.hook().staged[0]?.key).toMatch(/^1-[a-z0-9]{4}$/);
  });

  it("never gives two editors on the page the same key", () => {
    const one = mountStaging();
    const two = mountStaging();
    // Every draw gives the same tag, so the second editor's first one is
    // the first editor's.
    vi.spyOn(Math, "random").mockReturnValue(0.123456789);
    act(() => {
      one.hook().stage([image("a.png")]);
      two.hook().stage([image("b.png")]);
    });
    expect(two.hook().staged[0]?.key).not.toBe(one.hook().staged[0]?.key);
  });

  it("drops a file whose token was deleted, and undo brings both back", () => {
    const mounted = mountStaging();
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    const token = mounted.text();
    act(() => {
      mounted.cm().dispatch({
        changes: { from: 0, to: token.length },
        userEvent: "delete",
      });
    });
    expect(mounted.hook().staged).toEqual([]);
    act(() => {
      undo(mounted.cm());
    });
    expect(mounted.text()).toBe(token);
    expect(mounted.hook().staged).toHaveLength(1);
  });

  it("takes the token out of the text when the file is removed", () => {
    const mounted = mountStaging({ initialValue: "a b" });
    select(mounted, 1);
    pasteFiles(mounted, image("shot.png"));
    fireEvent.click(screen.getByRole("button", { name: "remove shot.png" }));
    expect(mounted.text()).toBe("a b");
    expect(mounted.hook().staged).toEqual([]);
  });

  it("counts as unsaved work while a file is staged", () => {
    const mounted = mountStaging();
    expect(hasUnsavedWork()).toBe(false);
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    expect(hasUnsavedWork()).toBe(true);
  });

  // The text is emptied first: the editor's own source, its text against
  // the baseline, would answer for it otherwise.
  it.each(["clear", "discard"] as const)(
    "has no unsaved work in the callback that calls %s()",
    (method) => {
      const mounted = mountStaging();
      act(() => {
        mounted.hook().stage([image("shot.png")]);
      });
      let seen: boolean | null = null;
      act(() => {
        mounted
          .cm()
          .dispatch({ changes: { from: 0, to: mounted.text().length } });
        mounted.hook()[method]();
        seen = hasUnsavedWork();
      });
      expect(seen).toBe(false);
    },
  );
});

describe("sending", () => {
  it("uploads only the files the text places, each where its token was", async () => {
    const mounted = mountStaging({ initialValue: "x y" });
    act(() => {
      mounted.hook().stage([image("gone.png")]);
    });
    act(() => {
      mounted
        .cm()
        .dispatch({ changes: { from: 0, to: mounted.text().length } });
    });
    act(() => {
      mounted.cm().dispatch({ changes: { from: 0, insert: "x y" } });
    });
    select(mounted, 1);
    pasteFiles(mounted, image("kept.png"));
    const sent = await send(mounted);
    expect(mounted.upload).toHaveBeenCalledOnce();
    expect(mounted.upload.mock.calls[0]?.[0].name).toBe("kept.png");
    // The caret's spaces go: one stays between the words.
    expect(sent).toBe("x ![kept.png](https://files.example/kept.png) y");
  });

  it("leaves a staged: link it does not know as text", async () => {
    const mounted = mountStaging({ initialValue: "![x](staged:1-zzzz)" });
    expect(await send(mounted)).toBe("![x](staged:1-zzzz)");
    expect(mounted.upload).not.toHaveBeenCalled();
  });

  it("names the file that failed, and uploads only the rest on a retry", async () => {
    let fail = true;
    const mounted = mountStaging({
      upload: (file) =>
        file.name === "b.png" && fail
          ? Promise.reject(new Error("too large"))
          : Promise.resolve({ url: `https://files.example/${file.name}` }),
    });
    act(() => {
      mounted.hook().stage([image("a.png"), image("b.png")]);
    });
    await expect(mounted.hook().resolve(mounted.text())).rejects.toThrow(
      "b.png: too large",
    );
    fail = false;
    const sent = await send(mounted);
    expect(mounted.upload.mock.calls.map(([file]) => file.name)).toEqual([
      "a.png",
      "b.png",
      "b.png",
    ]);
    expect(sent).toContain("](https://files.example/a.png)");
    expect(sent).toContain("](https://files.example/b.png)");
    expect(mounted.hook().pending(mounted.text())).toBe(true);
  });

  it("withdraws an upload whose token was deleted before the next send", async () => {
    const mounted = mountStaging({
      upload: (file) =>
        file.name === "b.png"
          ? Promise.reject(new Error("no"))
          : Promise.resolve({ url: `https://files.example/${file.name}` }),
    });
    act(() => {
      mounted.hook().stage([image("a.png"), image("b.png")]);
    });
    await expect(mounted.hook().resolve(mounted.text())).rejects.toThrow();
    act(() => {
      mounted
        .cm()
        .dispatch({ changes: { from: 0, to: mounted.text().length } });
    });
    await send(mounted);
    expect(mounted.withdraw).toHaveBeenCalledWith(
      { url: "https://files.example/a.png" },
      expect.objectContaining({ name: "a.png" }),
    );
  });

  it("uploads a file placed twice once, and points both spots at it", async () => {
    const mounted = mountStaging();
    pasteFiles(mounted, image("shot.png"));
    const token = mounted.text().trim();
    act(() => {
      mounted.cm().dispatch({
        changes: { from: token.length + 2, insert: `\n\nagain ${token} ` },
      });
    });
    expect(mounted.hook().staged).toHaveLength(1);
    const sent = await send(mounted);
    const marker = "![shot.png](https://files.example/shot.png)";
    expect(mounted.upload).toHaveBeenCalledOnce();
    expect(sent).toBe(`${marker}\n\nagain ${marker}`);
  });

  it("withdraws what was uploaded when the text is discarded", async () => {
    const mounted = mountStaging({
      upload: (file) =>
        file.name === "b.png"
          ? Promise.reject(new Error("no"))
          : Promise.resolve({ url: `https://files.example/${file.name}` }),
    });
    act(() => {
      mounted.hook().stage([image("a.png"), image("b.png")]);
    });
    await expect(mounted.hook().resolve(mounted.text())).rejects.toThrow();
    act(() => mounted.hook().discard());
    expect(mounted.withdraw).toHaveBeenCalledOnce();
    expect(mounted.hook().staged).toEqual([]);
  });
});

describe("an editor that is gone", () => {
  it("has no files placed in it any more", () => {
    let latest: StagedFiles | null = null;
    const upload = () => Promise.resolve({ url: "https://files.example/x" });
    function Harness({ editing }: { editing: boolean }) {
      const staging = useStagedFiles({ upload });
      latest = staging;
      return editing ? <MarkdownEditor staging={staging.editor} /> : null;
    }
    const view = render(<Harness editing />);
    view.rerender(<Harness editing={false} />);
    const hook = () => latest as StagedFiles;
    let placed = true;
    act(() => {
      placed = hook().stage([image("shot.png")]);
    });
    expect(placed).toBe(false);
    expect(hook().staged).toEqual([]);
  });
});

describe("dragging a staged file", () => {
  it("ignores one dragged in from another tab", () => {
    const mounted = mountStaging({ initialValue: "text" });
    const event = stagedDrop({
      [STAGED_FILE_TYPE]: JSON.stringify({ page: "another-tab", key: "1-z" }),
    });
    act(() => {
      mounted.cm().contentDOM.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(mounted.text()).toBe("text");
  });

  it("places its own file once more where it is dropped", () => {
    const mounted = mountStaging();
    pasteFiles(mounted, image("shot.png"));
    const token = mounted.text();
    const data = dragOut(mounted.root, "shot.png");
    act(() => {
      mounted.cm().contentDOM.dispatchEvent(stagedDrop(data));
    });
    // happy-dom's drop point is 0: in front of the first, with spaces of
    // its own like any file placed.
    expect(mounted.text()).toBe(`${token}${token}`);
    expect(mounted.hook().staged).toHaveLength(1);
  });

  it("takes over a file dragged in from another editor on the page", () => {
    const from = mountStaging();
    const to = mountStaging();
    const file = image("shot.png");
    act(() => {
      from.hook().stage([file]);
    });
    const data = dragOut(from.root, "shot.png");
    act(() => {
      to.cm().contentDOM.dispatchEvent(stagedDrop(data));
    });
    expect(to.hook().staged.map((item) => item.file)).toEqual([file]);
    expect(to.hook().staged[0]?.key).not.toBe(from.hook().staged[0]?.key);
    expect(to.text()).toBe(` ${to.hook().staged[0]?.token} `);
  });

  it("carries its page and key under its own type, with no text", () => {
    const mounted = mountStaging();
    pasteFiles(mounted, image("shot.png"));
    const data = dragOut(mounted.root, "shot.png");
    expect(Object.keys(data)).toEqual([STAGED_FILE_TYPE]);
    expect(JSON.parse(data[STAGED_FILE_TYPE] ?? "")).toEqual({
      page: expect.any(String),
      key: mounted.hook().staged[0]?.key,
    });
  });

  it("is refused by an editor that stages no files", () => {
    const view = render(<MarkdownEditor initialValue="text" />);
    const event = stagedDrop({
      [STAGED_FILE_TYPE]: JSON.stringify({ page: "x", key: "1-z" }),
    });
    const content = view.container.querySelector(".cm-content");
    act(() => {
      content?.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
  });
});

describe("text copied with a staged file's placeholder in it", () => {
  /** An editor holding `see ` and a staged `shot.png`, and the file. */
  function source() {
    const mounted = mountStaging({ initialValue: "see " });
    const file = image("shot.png");
    act(() => {
      mounted.hook().stage([file]);
    });
    return { mounted, file, key: mounted.hook().staged[0]?.key ?? "" };
  }

  const chips = (mounted: MountedStaging) =>
    mounted.cm().contentDOM.querySelectorAll("[data-slot=staged-token]").length;

  it("brings the file into another editor, under a key of its own", async () => {
    const from = source();
    const to = mountStaging({ initialValue: "here: " });
    const copied = copyOut(from.mounted);
    select(to, to.text().length);
    pasteText(to, copied);
    const [item] = to.hook().staged;
    expect(item?.file).toBe(from.file);
    expect(item?.key).not.toBe(from.key);
    expect(to.text()).toBe(
      `here: ${copied.replace(`staged:${from.key}`, `staged:${item?.key}`)}`,
    );
    expect(chips(to)).toBe(1);
    const sent = await send(to);
    expect(sent).toContain("![shot.png](https://files.example/shot.png)");
    expect(sent).not.toContain("staged:");
    expect(to.upload).toHaveBeenCalledWith(from.file);
  });

  it.each(["sent", "gone"] as const)(
    "brings it along after the editor it came from has %s",
    (what) => {
      const from = source();
      const to = mountStaging();
      const copied = copyOut(from.mounted);
      act(() => {
        if (what === "sent") from.mounted.hook().clear();
        else from.mounted.unmount();
      });
      pasteText(to, copied);
      expect(to.hook().staged.map((item) => item.file)).toEqual([from.file]);
    },
  );

  it("keeps its key when cut and pasted back into its own editor", () => {
    const { mounted, key } = source();
    const cut = copyOut(mounted);
    act(() => {
      mounted.cm().dispatch({
        changes: { from: 0, to: cut.length },
        userEvent: "delete.cut",
      });
    });
    pasteText(mounted, cut);
    expect(mounted.text()).toBe(cut);
    expect(mounted.hook().staged.map((item) => item.key)).toEqual([key]);
  });

  it("is staged once however often it is pasted, and uploaded once", async () => {
    const from = source();
    const to = mountStaging();
    const copied = copyOut(from.mounted);
    pasteText(to, copied);
    pasteText(to, copied);
    expect(to.hook().staged).toHaveLength(1);
    expect(chips(to)).toBe(2);
    await send(to);
    expect(to.upload).toHaveBeenCalledOnce();
  });

  it("goes with an undone paste, and comes back with its redo", () => {
    const from = source();
    const to = mountStaging({ initialValue: "here" });
    select(to, 4);
    pasteText(to, copyOut(from.mounted));
    act(() => {
      undo(to.cm());
    });
    expect(to.text()).toBe("here");
    expect(to.hook().staged).toEqual([]);
    act(() => {
      redo(to.cm());
    });
    expect(to.hook().staged.map((item) => item.file)).toEqual([from.file]);
    expect(chips(to)).toBe(1);
  });

  it("comes along when the text is dragged into another editor", () => {
    const from = source();
    const to = mountStaging();
    const copied = copyOut(from.mounted);
    // CodeMirror's drop focuses the view first, and happy-dom then fires
    // selectionchange inside the drop's update, which CodeMirror refuses.
    vi.spyOn(to.cm(), "focus").mockImplementation(() => {});
    act(() => {
      to.cm().contentDOM.dispatchEvent(
        stagedDrop({ Text: copied, "text/plain": copied }),
      );
    });
    expect(to.hook().staged.map((item) => item.file)).toEqual([from.file]);
    expect(chips(to)).toBe(1);
  });

  it("leaves a placeholder no editor on the page staged as text", () => {
    const to = mountStaging();
    pasteText(to, "![x](staged:1-zzzz)");
    expect(to.text()).toBe("![x](staged:1-zzzz)");
    expect(to.hook().staged).toEqual([]);
  });
});

describe("staging in the plain editor", () => {
  const box = (root: ParentNode) =>
    root.querySelector<HTMLTextAreaElement>("textarea") as HTMLTextAreaElement;

  it("takes in another editor's placeholder pasted into the box", () => {
    const from = mountStaging();
    const file = image("shot.png");
    act(() => {
      from.hook().stage([file]);
    });
    const to = mountStaging({ plain: true, initialValue: "a " });
    const el = box(to.root);
    el.setSelectionRange(2, 2);
    const event = textPaste(copyOut(from));
    act(() => {
      el.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    const [item] = to.hook().staged;
    expect(item?.file).toBe(file);
    expect(el.value).toBe(
      `a ${from.text().replace(/staged:\S+\)/, `staged:${item?.key})`)}`,
    );
  });

  it("notes the files a copy out of the box places", () => {
    const from = mountStaging({ plain: true });
    const file = image("shot.png");
    act(() => {
      from.hook().stage([file]);
    });
    const el = box(from.root);
    const copied = el.value;
    el.setSelectionRange(0, copied.length);
    fireEvent.copy(el);
    act(() => {
      from.unmount();
    });
    const to = mountStaging();
    pasteText(to, copied);
    expect(to.hook().staged.map((item) => item.file)).toEqual([file]);
  });

  it("places a picked file at the end, and remove takes it back out", () => {
    const mounted = mountStaging({ plain: true, initialValue: "note" });
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    const el = box(mounted.root);
    expect(el.value).toMatch(/^note !\[shot\.png\]\(staged:1-\w+\) $/);
    fireEvent.click(screen.getByRole("button", { name: "remove shot.png" }));
    expect(el.value).toBe("note");
    expect(mounted.hook().staged).toEqual([]);
  });

  it("pastes a file at the caret once the reader has pressed in the box", () => {
    const mounted = mountStaging({ plain: true, initialValue: "a b" });
    const el = box(mounted.root);
    fireEvent.pointerDown(el);
    el.setSelectionRange(1, 1);
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: {
        types: ["Files"],
        files: [image("shot.png")],
        getData: () => "",
      },
    });
    act(() => {
      el.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(el.value).toMatch(/^a !\[shot\.png\]\(staged:1-\w+\) {2}b$/);
  });

  it("forgets a file whose token the reader deleted", () => {
    const mounted = mountStaging({ plain: true });
    act(() => {
      mounted.hook().stage([image("shot.png")]);
    });
    const el = box(mounted.root);
    el.value = "";
    fireEvent.input(el);
    expect(mounted.hook().staged).toEqual([]);
  });
});

/** What dragging the staged file `name` out of the harness's list carries. */
function dragOut(root: ParentNode, name: string): Record<string, string> {
  const data: Record<string, string> = {};
  const event = new Event("dragstart", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", {
    value: {
      setData: (type: string, value: string) => {
        data[type] = value;
      },
      effectAllowed: "all",
    },
  });
  act(() => {
    root.querySelector(`[data-drag="${name}"]`)?.dispatchEvent(event);
  });
  return data;
}

/** A drop carrying `data` and no files. */
function stagedDrop(data: Record<string, string>): Event {
  const event = new MouseEvent("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", {
    value: {
      types: Object.keys(data),
      files: [],
      getData: (type: string) => data[type] ?? "",
    },
  });
  return event;
}
