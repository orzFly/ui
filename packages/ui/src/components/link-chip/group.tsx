import "#base/link-chip.css";
import "#look/link-chip.css";
import * as React from "react";

import { isRtl } from "../../lib/direction.ts";
import { partClass, sel, slotOf } from "../../names/index.ts";
import {
  type Piece,
  type Placement,
  place,
  samePlacement,
  visibleEnds,
} from "./place.ts";

const GROUND = partClass("link-chip-ground");

const at = ({ start, top, width, height }: Piece) =>
  ({
    "--orz-link-chip-start": `${start}px`,
    "--orz-link-chip-top": `${top}px`,
    "--orz-link-chip-width": `${width}px`,
    "--orz-link-chip-height": `${height}px`,
  }) as React.CSSProperties;

/**
 * A chip and the action at its end. The two share one ground, drawn here rather than by the chip:
 * two that meet show a line where they do, at a scale that puts their edges between pixels. A chip
 * broken over lines has one for each, the last line's with the action.
 *
 * Nothing is measured until the pointer or the focus comes: an action waits for either to show.
 */
export function LinkChipGroup({
  boxed,
  action,
  children,
}: {
  boxed: boolean;
  action: React.ReactNode;
  /** The chip, one element. */
  children: React.ReactNode;
}) {
  const end = React.useRef<HTMLSpanElement>(null);
  const [placement, setPlacement] = React.useState<Placement | null>(null);
  const put = (next: Placement | null) =>
    setPlacement((now) => (samePlacement(now, next) ? now : next));

  const measure = (group: HTMLElement) => {
    const chip = group.firstElementChild;
    const mark = end.current;
    const control = mark?.querySelector<HTMLElement>(
      sel("orz-link-chip-action"),
    );
    if (!chip || !mark || !control) return put(null);
    put(
      place({
        pieces: [...chip.getClientRects()],
        mark: mark.getBoundingClientRect(),
        action: control.offsetWidth,
        within: visibleEnds(group),
        rtl: isRtl(group),
      }),
    );
  };

  const pieces = placement?.pieces ?? [];
  const last = pieces.at(-1);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it is no control: it measures the two inside it, which are
    <span
      data-slot={slotOf("link-chip-group")}
      data-boxed={boxed ? "" : undefined}
      data-placed={placement ? "" : undefined}
      data-tucked={placement?.tucked ? "" : undefined}
      data-broken={pieces.length > 1 ? "" : undefined}
      className={partClass("link-chip-group")}
      onPointerEnter={(event) => {
        const group = event.currentTarget;
        // A button held as the pointer comes is a reader selecting text: an
        // action over the words would hide where the selection ends.
        if (event.buttons === 0) measure(group);
        // Not one the reader is at, or whose menu the press opened: React tells
        // of a pointer coming to the menu here too.
        else if (
          !group.matches(":focus-within") &&
          !group.querySelector('[aria-expanded="true"]')
        )
          put(null);
      }}
      onFocus={(event) => measure(event.currentTarget)}
    >
      {children}
      <span
        ref={end}
        data-slot={slotOf("link-chip-end")}
        className={partClass("link-chip-end")}
        style={last && at(last)}
      >
        {!boxed && (
          <>
            {pieces.slice(0, -1).map((piece, line) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: a line has no name but its number
                key={line}
                aria-hidden
                data-slot={slotOf("link-chip-ground")}
                className={GROUND}
                style={at(piece)}
              />
            ))}
            <span
              key="end"
              aria-hidden
              data-end=""
              data-slot={slotOf("link-chip-ground")}
              className={GROUND}
            />
          </>
        )}
        {action}
      </span>
    </span>
  );
}
