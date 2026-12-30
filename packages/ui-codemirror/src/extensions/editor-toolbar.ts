import "#base/editor-toolbar.css";
import "#look/editor-toolbar.css";
import { EditorView, type Tooltip, type TooltipView } from "@codemirror/view";
import { arrowAlong } from "@orz/ui/lib/direction";
import { isShortcut } from "@orz/ui/lib/keyboard";
import { setSlot } from "@orz/ui/names";
import { partClass } from "../names.ts";

/**
 * The look, the place and the keys every after-the-fact toolbar at the caret
 * shares: the paste options (`paste-as.ts`) and the image-pair offer
 * (`image-pairs.ts`). Each toolbar's own class sits beside this one.
 */
export const TOOLBAR_CLASS = "cm-editor-toolbar";

/**
 * A toolbar above the caret's line. An app puts its own controls under its
 * editor (a comment box's send button), which a toolbar below would cover,
 * and CodeMirror sends a popup the other way only when the window runs out,
 * never for an app's button. Above is also clear of a finger and of a
 * phone's keyboard, where a phone's own paste menu stands. It covers the
 * line before the caret's while it is up; with no room in the window above,
 * CodeMirror opens it below.
 */
export function caretToolbar(
  pos: number,
  create: (view: EditorView) => TooltipView,
): Tooltip {
  return { pos, above: true, create };
}

export const toolbarTheme = EditorView.theme({
  // Dressed like the completion panel (completionTheme): the two are the
  // editor's only popups. Its edge is the first layer of its shadow, which a
  // contrast theme drops.
  [`.cm-tooltip.${TOOLBAR_CLASS}`]: {
    border: "none",
    borderRadius: "var(--orz-radius-overlay)",
    backgroundColor: "var(--orz-popover)",
    color: "var(--orz-popover-foreground)",
    "--orz-muted-foreground": "var(--orz-muted-foreground-raised)",
    boxShadow: "var(--orz-shadow-overlay)",
    fontFamily: "var(--orz-font-ui)",
    display: "flex",
    // A row too long for a phone breaks between buttons, never inside one.
    // Its width is its own, not what its place leaves: CodeMirror places it
    // by the width it measures.
    flexWrap: "wrap",
    whiteSpace: "nowrap",
    width: "max-content",
    maxWidth: "100%",
    alignItems: "center",
    // Between rows it is the base file's: a finger needs more.
    columnGap: "0.25rem",
    // The lip a float's rows are set in by.
    padding: "var(--orz-spacing-lip)",
    fontSize: "var(--orz-text-ui-sm)",
  },
  "@media (forced-colors: active)": {
    [`.cm-tooltip.${TOOLBAR_CLASS}`]: { border: "1px solid" },
    [`.${TOOLBAR_CLASS} button[aria-pressed='true']`]: {
      outline: "1px solid",
      outlineOffset: "-1px",
    },
  },
  [`.${TOOLBAR_CLASS} button`]: {
    padding: "0.125rem 0.5rem",
    borderRadius: "var(--orz-radius-item)",
    color: "var(--orz-muted-foreground)",
    fontWeight: "500",
    cursor: "pointer",
    transition:
      "background-color var(--orz-duration-state), box-shadow var(--orz-duration-state)",
  },
  [`.${TOOLBAR_CLASS} button:hover`]: {
    backgroundColor: "var(--orz-color-highlight)",
    color: "var(--orz-foreground)",
  },
  // Held, or the form that is on: sunk into the float, as a pressed key is.
  [`.${TOOLBAR_CLASS} button:active, .${TOOLBAR_CLASS} button[aria-pressed='true']`]:
    {
      backgroundColor: "var(--orz-color-pressed)",
      color: "var(--orz-foreground)",
      boxShadow: "var(--orz-shadow-pressed)",
    },
  [`.${TOOLBAR_CLASS} button:focus-visible`]: {
    outline: "var(--orz-focus-width) var(--orz-focus-style) var(--orz-ring)",
    outlineOffset: "calc(-1 * var(--orz-focus-width))",
  },
});

/**
 * A toolbar element, `role="toolbar"`, wearing the shared class and its own.
 * Its part's class is what a finger needs of it (editor-toolbar.base.css), as
 * the theme reaches no `touch` variant.
 */
export function createToolbarDom(
  className: string,
  label: string,
): HTMLDivElement {
  const dom = document.createElement("div");
  dom.className = `${TOOLBAR_CLASS} ${className} ${partClass("editor-toolbar")}`;
  setSlot(dom, "editor-toolbar");
  dom.setAttribute("role", "toolbar");
  dom.setAttribute("aria-label", label);
  return dom;
}

/** A toolbar button, out of the tab order until the toolbar picks one. */
export function toolbarButton(label: string): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  setSlot(element, "editor-toolbar-button");
  element.className = partClass("editor-toolbar-button");
  element.textContent = label;
  element.tabIndex = -1;
  return element;
}

/** The toolbar's buttons a reader can reach, in order. */
export function visibleButtons(dom: HTMLElement): HTMLButtonElement[] {
  return [...dom.querySelectorAll<HTMLButtonElement>("button")].filter(
    (b) => !b.hidden,
  );
}

/**
 * Mouse and keys for a toolbar: the editor keeps focus (and its caret)
 * while the mouse is used; ←/→ move between the visible buttons; Escape and
 * Mod-. go back to the text; focus leaving for anywhere but the toolbar or
 * the text dismisses it.
 */
export function wireToolbar(
  view: EditorView,
  dom: HTMLElement,
  { onReturn, onDismiss }: { onReturn: () => void; onDismiss: () => void },
): void {
  dom.addEventListener("mousedown", (event) => event.preventDefault());
  dom.addEventListener("keydown", (event) => {
    const visible = visibleButtons(dom);
    const index = visible.indexOf(document.activeElement as HTMLButtonElement);
    const mod = event.metaKey || event.ctrlKey;
    const way = arrowAlong(event.key, dom);
    if (event.key === "Escape" || (mod && event.key === ".")) {
      event.preventDefault();
      onReturn();
    } else if (way !== undefined && !isShortcut(event)) {
      event.preventDefault();
      const step = way === "on" ? 1 : -1;
      visible[(index + step + visible.length) % visible.length]?.focus();
    }
  });
  dom.addEventListener("focusout", (event) => {
    const next = event.relatedTarget as Node | null;
    if (next !== null && (dom.contains(next) || view.contentDOM.contains(next)))
      return;
    onDismiss();
  });
}
