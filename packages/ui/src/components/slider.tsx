import { Slider as SliderPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "../lib/utils.ts";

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
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  onValueChange,
  trackChildren,
  valueText,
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

  return (
    // Under touch the whole bar takes a tap, through a hit area kept under
    // the thumb: a press on the thumb grabs it rather than jumping the value
    // to where the finger landed.
    // Under raymond it is a trackbar: a sunken channel with nothing filled
    // along it, and a raised upright thumb on the face; its focus rectangle
    // goes round the whole bar.
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col touch:isolate touch:hit-area touch:after:-z-10 raymond:has-focus-visible:focus-ring",
        className,
      )}
      onValueChange={(next) => {
        setMoved(next);
        onValueChange?.(next);
      }}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="relative grow overflow-hidden rounded-control border border-key-edge bg-well shadow-sunken data-horizontal:h-1.5 data-horizontal:w-full data-vertical:h-full data-vertical:w-1.5 raymond:rounded-none raymond:border-0 raymond:bg-transparent raymond:data-horizontal:h-1 raymond:data-vertical:w-1"
      >
        {trackChildren}
        <SliderPrimitive.Range
          data-slot="slider-range"
          className="absolute bg-primary select-none data-horizontal:h-full data-vertical:w-full raymond:bg-transparent"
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
            data-slot="slider-thumb"
            {...name}
            aria-valuetext={valueText?.(current, index)}
            // biome-ignore lint/suspicious/noArrayIndexKey: thumbs are positional, one per value
            key={index}
            // A fader's cap, a key as a button is: across the slot, grooved
            // where a finger takes it. It stands on the slot rather than in a
            // row, so it casts a drop where the rest keep their depth inside
            // their box. The slot is a well, edged as a key is; the run up to
            // the cap is the primary itself, as a switch that is on is.
            className="relative block h-4.5 w-2.5 shrink-0 rounded-control border border-key-edge bg-key bg-[linear-gradient(var(--input),var(--input))] bg-size-[1px_8px] bg-center bg-no-repeat shadow-raised [filter:drop-shadow(var(--shadow-lift))] transition-colors select-none after:absolute after:-inset-2 outline-none hover:bg-key-hover data-vertical:h-2.5 data-vertical:w-4.5 data-vertical:bg-size-[8px_1px] focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 touch:hit-area raymond:h-5 raymond:w-2.75 raymond:focus-visible:outline-none raymond:rounded-none raymond:border-0 raymond:bg-(--3d-face) raymond:shadow-raised raymond:ring-0 raymond:data-vertical:h-2.75 raymond:data-vertical:w-5"
          />
        );
      })}
    </SliderPrimitive.Root>
  );
}

export { Slider };
