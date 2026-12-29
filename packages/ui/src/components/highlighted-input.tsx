import "#base/highlighted-input.css";
import "#look/highlighted-input.css";
import { clsx } from "clsx";
import type { ComponentProps, ReactNode, RefObject } from "react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { mergeRefs } from "../lib/utils.ts";
import { partClass, slotOf } from "../names/index.ts";

/** Where the caret is: an offset in the string. */
export type CaretPosition = { caret: number };

/**
 * A one-line input that shows its own text through a mirror layer, so the
 * text can be coloured while the input keeps being an input (T-262).
 *
 * The border and background belong to the wrapper; the mirror draws the
 * coloured text inside it; the input lies on top with no background and no
 * text colour, contributing only its caret and its selection, whose fill
 * covers the mirror and whose text colour draws the selected text over it,
 * as any selection on the page is drawn. That order is
 * what keeps native selection, undo, IME composition, autofill and every
 * keyboard behaviour intact — a `contenteditable` or an array of chips would
 * have to reimplement all of them, and Chinese composition is exactly where
 * such reimplementations fail.
 *
 * This component does not know what a qualifier is. It takes the string and a
 * function that draws it, and reports where the caret is; what the colours
 * mean belongs to the caller. What is coloured is mostly a query or code, in
 * no dictionary, so the browser neither checks its spelling nor corrects it, nor
 * does a phone's keyboard begin it with a capital; a field of prose, a note with
 * tags in it, asks for `spellCheck`, `autoCorrect` and `autoCapitalize` back.
 *
 * While an IME is composing, the two layers trade places: the input's own
 * text becomes visible and the mirror keeps only its backgrounds. Pre-commit
 * text — the underlined candidate an IME shows before it is chosen — is drawn
 * by the browser inside the input, and a transparent input would swallow it.
 * For anyone typing Chinese, Japanese or Korean this is the common path, not
 * an edge.
 */
export function HighlightedInput({
  value,
  onValueChange,
  render,
  onCaretChange,
  inputRef,
  padding,
  className,
  dir = value === "" ? undefined : "auto",
  ref,
  ...rest
}: Omit<ComponentProps<"input">, "value" | "onChange" | "children"> & {
  value: string;
  onValueChange: (next: string) => void;
  /**
   * The same characters as `value`, in spans. Never a different string, and no span with width
   * of its own (padding, a border, a font), or the caret stands beside its character.
   */
  render: (value: string) => ReactNode;
  /** Where the caret is, after anything that could have moved it. */
  onCaretChange?: (position: CaretPosition) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  /**
   * Extra padding, applied to both layers so they keep measuring alike. By left and right, turned
   * under `from-right:`: a start and an end would be those of what is typed, not of the page.
   */
  padding?: string;
}) {
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  // The caller's `ref` reaches the input as well as the one read here.
  const refs = useMemo(() => mergeRefs(input, ref), [input, ref]);
  const [scroll, setScroll] = useState(0);
  const [composing, setComposing] = useState(false);
  const reported = useRef<CaretPosition>({ caret: 0 });

  const report = () => {
    const el = input.current;
    if (el === null) return;
    setScroll(el.scrollLeft);
    const caret = el.selectionStart ?? el.value.length;
    // Only on a real change: this also runs after every render, and handing
    // the caller a fresh object each time would spin it.
    if (reported.current.caret === caret) return;
    reported.current = { caret };
    onCaretChange?.(reported.current);
  };

  // No dependency list, deliberately: the browser moves `scrollLeft` as the
  // value and the caret change, and the render that follows was queued
  // before it did. `report` bails when nothing actually moved.
  //
  // Except where neither can have moved: a box nobody is typing in, holding
  // the value it held last time. Reading `scrollLeft` forces a layout of the
  // whole page, and a search box in an app's header re-renders with every
  // query its suggestions watch landing. A blur that scrolls the text back is
  // a scroll event, which reports on its own.
  const reportedValue = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (
      value === reportedValue.current &&
      document.activeElement !== input.current
    ) {
      return;
    }
    reportedValue.current = value;
    report();
  });

  return (
    <div
      data-slot={slotOf("highlighted-input")}
      className={clsx(partClass("highlighted-input"), className)}
    >
      <div
        aria-hidden
        dir={dir}
        data-slot={slotOf("highlighted-input-mirror")}
        data-composing={composing ? "" : undefined}
        className={clsx(partClass("highlighted-input-mirror"), padding)}
      >
        <div
          data-slot={slotOf("highlighted-input-clip")}
          className={partClass("highlighted-input-clip")}
        >
          <span
            data-slot={slotOf("highlighted-input-text")}
            className={partClass("highlighted-input-text")}
            style={{ transform: `translateX(${-scroll}px)` }}
          >
            {render(value)}
          </span>
        </div>
      </div>
      <input
        data-slot={slotOf("highlighted-input-field")}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...rest}
        dir={dir}
        data-composing={composing ? "" : undefined}
        ref={refs}
        value={value}
        onChange={(e) => {
          onValueChange(e.target.value);
          report();
        }}
        onScroll={(e) => {
          report();
          rest.onScroll?.(e);
        }}
        onSelect={(e) => {
          report();
          rest.onSelect?.(e);
        }}
        onKeyUp={(e) => {
          report();
          rest.onKeyUp?.(e);
        }}
        onClick={(e) => {
          report();
          rest.onClick?.(e);
        }}
        onFocus={(e) => {
          report();
          rest.onFocus?.(e);
        }}
        onCompositionStart={(e) => {
          setComposing(true);
          rest.onCompositionStart?.(e);
        }}
        onCompositionEnd={(e) => {
          setComposing(false);
          rest.onCompositionEnd?.(e);
        }}
        className={clsx(partClass("highlighted-input-field"), padding)}
      />
    </div>
  );
}
