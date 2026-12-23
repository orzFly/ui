"use client";

import "#base/file-drop.css";
import "#look/file-drop.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import type { PartState } from "../contract.ts";
import { partClass, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import {
  accepts,
  dragOf,
  register,
  subscribe,
  type ZoneOptions,
} from "./file-drop/store.ts";
import { useComposedRef } from "./overflow/util.ts";

type FileDropVariant = PartState<"file-drop">["variant"];

interface FileDropState {
  open: () => void;
  disabled: boolean;
}

const FileDropContext = React.createContext<FileDropState | null>(null);

type FileDropProps = React.ComponentProps<"div"> & {
  /**
   * The one file the zone takes, chosen, dropped or pasted. The latest
   * function given is called, so it needs no `useCallback`.
   */
  onFile: (file: File) => void;
  /**
   * The types it takes, as `<input accept>` writes them: a MIME type
   * (`image/png`), a wildcard (`image/*`) or an extension (`.json`), comma
   * separated, any case. The chooser, a drop and a paste all go by it.
   * Default: any file.
   */
  accept?: string;
  /**
   * A file chosen or dropped that `accept` turns away, for the app to say
   * why. A paste is refused only when the focus is in the zone: one made
   * with the pointer resting on it is left alone, and so is one into a
   * text field there that brings text along.
   */
  onReject?: (file: File) => void;
  /**
   * Takes nothing: its `FileDropTrigger` is disabled, a file dragged over it
   * cannot be let go, and a paste passes it by. Its other controls are the
   * app's to disable.
   */
  disabled?: boolean;
  /**
   * `field`, a group of controls in a form, is drawn 6px outside its box,
   * which the scroller around it must leave room for. `pane`, a region that
   * fills its box (a viewer, the whole window), is drawn on its edge, over
   * what it holds.
   */
  variant?: FileDropVariant;
  /**
   * Put the zone on the single child (a `main`, a `Pane`), which keeps its
   * own role; a `pane` usually is one.
   */
  asChild?: boolean;
};

/**
 * Takes one file, however it comes: chosen through its `FileDropTrigger`,
 * dropped on it, or pasted while the focus is inside it or the pointer rests
 * on it. While a file is dragged anywhere in its window, every zone there
 * draws itself as a place it can go (`data-drag="ready"`), and the one under
 * the pointer as taking it (`"over"`). A file let go outside every zone and
 * outside a text field is caught, rather than opened in place of the page.
 * Its window is the one it stands in: a zone portalled into a
 * Picture-in-Picture window answers a drag or a paste there, and a drag
 * there lights no zone in the main window.
 *
 * A `group` that adds no tab stop, named by `aria-labelledby` or
 * `aria-label`; the focus stays on the controls it holds.
 */
function FileDrop({
  onFile,
  accept,
  onReject,
  disabled = false,
  variant = "field",
  asChild = false,
  className,
  children,
  ref,
  ...props
}: FileDropProps) {
  const [element, setElement] = React.useState<HTMLElement | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const options = React.useRef<ZoneOptions>({
    accept,
    disabled,
    onFile,
    onReject,
  });
  // Read at each event rather than registered anew, so a change mid-drag
  // keeps the drag the store is following.
  React.useEffect(() => {
    options.current = { accept, disabled, onFile, onReject };
  });
  React.useEffect(
    () => (element ? register(element, options) : undefined),
    [element],
  );
  const drag = React.useSyncExternalStore(
    subscribe,
    () => dragOf(element, disabled),
    () => undefined,
  );
  const composedRef = useComposedRef<HTMLElement>(
    setElement,
    ref as React.Ref<HTMLElement> | undefined,
  );
  const context = React.useMemo<FileDropState>(
    () => ({ open: () => input.current?.click(), disabled }),
    [disabled],
  );

  const Comp = asChild ? Slot.Root : "div";
  return (
    <FileDropContext.Provider value={context}>
      <Comp
        role={asChild ? undefined : "group"}
        {...props}
        ref={composedRef}
        data-slot={slotOf("file-drop")}
        // How each copy of the package on the page tells a zone (file-drop/store.ts).
        data-file-drop=""
        data-drag={drag}
        data-disabled={disabled ? "" : undefined}
        className={clsx(partClass("file-drop", { variant }), className)}
      >
        <Slot.Slottable>{children}</Slot.Slottable>
        <span
          aria-hidden
          data-slot={slotOf("file-drop-highlight")}
          // The drag is drawn on a span of the zone's own, which carries the drag itself, so an
          // outer zone's drag never shows through an inner one.
          data-drag={drag}
          className={partClass("file-drop-highlight", { variant })}
        />
        <input
          ref={input}
          type="file"
          hidden
          tabIndex={-1}
          accept={accept}
          disabled={disabled}
          data-slot={slotOf("file-drop-input")}
          // Opened from the trigger; its click is no click on what holds the zone.
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            // The same file chosen again still fires a change.
            event.currentTarget.value = "";
            if (!file) return;
            if (accepts(accept, file)) onFile(file);
            // The chooser can be switched to any file.
            else onReject?.(file);
          }}
        />
      </Comp>
    </FileDropContext.Provider>
  );
}

type FileDropTriggerProps = React.ComponentProps<typeof Button>;

/**
 * Opens the chooser of the `FileDrop` it is in: an `outline` `Button`
 * unless given a `variant`, or with `asChild` the caller's own button (a
 * `ToolbarButton`, a menu item in a portal). Its words end in "…", since
 * it opens a dialog. Disabled with its zone.
 */
function FileDropTrigger({
  variant = "outline",
  asChild = false,
  disabled,
  onClick,
  ...props
}: FileDropTriggerProps) {
  const zone = React.useContext(FileDropContext);
  if (!zone) throw new Error("FileDropTrigger renders inside a FileDrop");
  const marks = {
    disabled: zone.disabled || disabled,
    onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(event);
      if (!event.defaultPrevented) zone.open();
    },
  };
  // The caller's button keeps its own look; Button's would draw over it.
  if (asChild) return <Slot.Root {...props} {...marks} />;
  return (
    // In a form it opens the chooser, never submits.
    <Button type="button" variant={variant} {...props} {...marks} />
  );
}

export {
  FileDrop,
  type FileDropProps,
  FileDropTrigger,
  type FileDropTriggerProps,
  type FileDropVariant,
};
