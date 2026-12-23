import { EditorView } from "@codemirror/view";
import { act, render } from "@testing-library/react";
import { vi } from "vitest";
import {
  MarkdownEditor,
  type MarkdownEditorProps,
} from "../src/components/markdown-editor.tsx";
import {
  type StagedFiles,
  type StagedUpload,
  stagedFileDrag,
  useStagedFiles,
} from "../src/hooks/use-staged-files.ts";
import { cmDropFiles, cmGetValue, cmPasteFiles, cmView } from "./cm.ts";

/**
 * An editor wired to the hook, with the smallest tray a test can read: one
 * draggable item per staged file, titled with its name, and its remove
 * button.
 */
export function mountStaging(
  options: {
    initialValue?: string;
    autoFocus?: boolean;
    plain?: boolean;
    imagePairOffers?: MarkdownEditorProps["imagePairOffers"];
    staging?: { isImage?: (file: File) => boolean };
    upload?: (file: File) => Promise<StagedUpload>;
  } = {},
) {
  const upload = vi.fn(
    options.upload ??
      ((file: File) =>
        Promise.resolve({ url: `https://files.example/${file.name}` })),
  );
  const withdraw = vi.fn();
  let latest: StagedFiles | null = null;
  function Harness() {
    const staging = useStagedFiles({ upload, withdraw, ...options.staging });
    latest = staging;
    return (
      <>
        <MarkdownEditor
          initialValue={options.initialValue}
          autoFocus={options.autoFocus}
          plain={options.plain}
          imagePairOffers={options.imagePairOffers}
          staging={staging.editor}
        />
        <ul>
          {staging.staged.map((item) => (
            <li key={item.key} title={item.file.name}>
              <span data-drag={item.file.name} {...stagedFileDrag(item.key)} />
              <button
                type="button"
                aria-label={`remove ${item.file.name}`}
                onClick={() => staging.remove(item.key)}
              />
            </li>
          ))}
        </ul>
      </>
    );
  }
  const view = render(<Harness />);
  const root = view.container;
  return {
    root,
    upload,
    withdraw,
    hook: () => latest as StagedFiles,
    cm: () => cmView(root),
    text: () => cmGetValue(root),
    unmount: view.unmount,
  };
}

export type MountedStaging = ReturnType<typeof mountStaging>;

export function pasteFiles(mounted: MountedStaging, ...files: File[]): Event {
  return cmPasteFiles(mounted.root, files);
}

export function dropFiles(mounted: MountedStaging, ...files: File[]): Event {
  return cmDropFiles(mounted.root, files);
}

/**
 * What copying `from`–`to` (all of it by default) puts on the clipboard: the
 * text through the editor's `clipboardOutputFilter`, as CodeMirror's copy,
 * cut and drag run it. happy-dom's selection cannot carry the copy event.
 */
export function copyOut(
  mounted: MountedStaging,
  from = 0,
  to = mounted.text().length,
): string {
  const { state } = mounted.cm();
  return state
    .facet(EditorView.clipboardOutputFilter)
    .reduce((text, filter) => filter(text, state), state.sliceDoc(from, to));
}

/** A paste event carrying `text` as plain text and no files. */
export function textPaste(text: string): Event {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: {
      types: ["text/plain"],
      files: [],
      getData: (type: string) => (type === "text/plain" ? text : ""),
    },
  });
  return event;
}

/** Paste `text` at the editor's selection, as a browser does. */
export function pasteText(mounted: MountedStaging, text: string): Event {
  const event = textPaste(text);
  act(() => {
    mounted.cm().contentDOM.dispatchEvent(event);
  });
  return event;
}
