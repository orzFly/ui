import "#base/slider.css";
import "#look/slider.css";
import { clsx } from "clsx";
import { Slider as SliderPrimitive } from "radix-ui";
import * as React from "react";
import {
  useGivenDirection,
  useStandingDirection,
} from "../lib/standing-direction.ts";
import { partClass, slotOf } from "../names/index.ts";
import { PlainKeys } from "./arrow-group/plain-keys.tsx";
import { useComposedRef } from "./overflow/util.ts";

/** Which of several thumbs this is, in the words Radix gives an unnamed one. */
function thumbPart(index: number, count: number) {
  if (count > 2) return `${index + 1} of ${count}`;
  if (count === 2) return index === 0 ? "minimum" : "maximum";
  return undefined;
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  orientation = "horizontal",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  onValueChange,
  onKeyDown,
  trackChildren,
  valueText,
  dir,
  ref,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** Drawn inside the track, under the range: a media bar's buffered ranges. */
  trackChildren?: React.ReactNode;
  /** The words a screen reader says for a thumb's value in place of the bare number: a time, a percentage. */
  valueText?: (value: number, index: number) => string;
}) {
  // Followed while uncontrolled too, so a thumb's value text keeps up with
  // it; with neither value given, Radix starts from one thumb at `min`.
  const [moved, setMoved] = React.useState(defaultValue);
  const values = value ?? moved ?? [min];
  const id = React.useId();

  // Radix places the range and the thumbs by it, from the left or from the right.
  const given = useGivenDirection(dir);
  const root = React.useRef<HTMLSpanElement>(null);
  const across = orientation === "horizontal" && given === undefined;
  const standing = useStandingDirection(across, () => root.current);
  const reads = given ?? (across ? standing : undefined);

  return (
    <SliderPrimitive.Root
      ref={useComposedRef(ref, root)}
      data-slot={slotOf("slider")}
      dir={reads}
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      orientation={orientation}
      className={clsx(partClass("slider", { orientation }), className)}
      onValueChange={(next) => {
        setMoved(next);
        onValueChange?.(next);
      }}
      {...props}
      asChild
    >
      {/* Its `dir` says it is drawn from the right, or as it was given: without one, a page read
          from the right has not been read yet (css/slider.base.css). */}
      <PlainKeys
        as="span"
        onAnyKeyDown={onKeyDown}
        dir={given ?? (reads === "rtl" ? reads : undefined)}
      >
        <SliderPrimitive.Track
          data-slot={slotOf("slider-track")}
          className={partClass("slider-track")}
        >
          {trackChildren}
          <SliderPrimitive.Range
            data-slot={slotOf("slider-range")}
            className={partClass("slider-range")}
          />
        </SliderPrimitive.Track>
        {values.map((current, index) => {
          // The thumb is what carries role="slider"; named on the root, it
          // would be announced without a name. Several thumbs sharing that
          // name could not be told apart, so each adds which one it is; under
          // aria-labelledby a thumb lists itself after the label, and its own
          // aria-label is read there.
          const part = thumbPart(index, values.length);
          const thumbId = `${id}-thumb-${index}`;
          const name =
            part === undefined
              ? { "aria-label": ariaLabel, "aria-labelledby": ariaLabelledBy }
              : ariaLabelledBy
                ? {
                    id: thumbId,
                    "aria-label": part,
                    "aria-labelledby": `${ariaLabelledBy} ${thumbId}`,
                  }
                : { "aria-label": ariaLabel && `${ariaLabel} ${part}` };
          return (
            <SliderPrimitive.Thumb
              data-slot={slotOf("slider-thumb")}
              {...name}
              aria-valuetext={valueText?.(current, index)}
              // biome-ignore lint/suspicious/noArrayIndexKey: thumbs are positional, one per value
              key={index}
              className={partClass("slider-thumb")}
            />
          );
        })}
      </PlainKeys>
    </SliderPrimitive.Root>
  );
}

export { Slider };
