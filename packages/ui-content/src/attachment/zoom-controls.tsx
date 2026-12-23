import "#base/zoom-canvas.css";
import "#look/zoom-canvas.css";
import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import {
  ToolbarButton,
  ToolbarFocusable,
  ToolbarItem,
  useToolbar,
} from "@orz/ui/components/toolbar";
import { slotOf } from "@orz/ui/names";
import { ChevronDownIcon, MinusIcon, PlusIcon } from "lucide-react";
import { memo } from "react";
import { partClass } from "../names.ts";
import type { ImageLook } from "./image-look.ts";
import {
  actualAt,
  type Frame,
  fitView,
  isAtMax,
  isAtMin,
  type View,
} from "./image-zoom.ts";
import type { AtCentre } from "./use-zoom-pan.ts";

const READOUT = partClass("zoom-canvas-readout");
const MENU = partClass("zoom-canvas-menu");
const MENU_NAME = partClass("zoom-canvas-menu-name");
const MENU_VALUE = partClass("zoom-canvas-menu-value");
const MENU_KEY = partClass("zoom-canvas-menu-key");

export type ZoomControlsProps = {
  /** Null while there is nothing to zoom, which disables every control. */
  frame: Frame | null;
  view: View | null;
  /** From `useZoomPan`. */
  atCentre: AtCentre;
  /** From `useZoomPan`. */
  step(dir: 1 | -1): void;
  /** The background and scaling choices; leave out for a picture that has its own ground. */
  look?: ImageLook;
  onLookChange?(look: ImageLook): void;
};

/**
 * − 100%▾ + for the viewer's title bar, driving a `useZoomPan` canvas: three parts of the bar's
 * `Toolbar` at its size, going into its ⋯ from + leftward before Copy does, the readout a submenu
 * there. The readout opens fit and 100%, and the background and scaling choices when given a
 * `look`.
 */
export function ZoomControls({ frame, view, ...rest }: ZoomControlsProps) {
  const ready = frame !== null && view !== null;
  return (
    <ZoomBar
      percent={ready ? Math.round(view.z * 100) : null}
      canZoomOut={ready && !isAtMin(frame, view)}
      canZoomIn={ready && !isAtMax(frame, view)}
      {...rest}
    />
  );
}

type ZoomBarProps = Omit<ZoomControlsProps, "frame" | "view"> & {
  /** The readout; null while there is nothing to zoom. */
  percent: number | null;
  canZoomOut: boolean;
  canZoomIn: boolean;
};

// Memoised on what it draws rather than on the view: a wheel, pinch or drag
// hands over a new view every event, most of which leave the readout and
// both limits where they were, and the bar is dozens of components deep.
const ZoomBar = memo(function ZoomBar({
  percent,
  canZoomOut,
  canZoomIn,
  atCentre,
  step,
  look,
  onLookChange,
}: ZoomBarProps) {
  // The readout is a menu's trigger, which a toolbar's own command cannot
  // be, so it takes the bar's size itself, as the commands beside it do.
  const bar = useToolbar();
  const ready = percent !== null;
  const readout = ready ? `${percent}%` : "–";
  const items = (
    <ZoomMenuItems
      atCentre={atCentre}
      look={look}
      onLookChange={onLookChange}
    />
  );
  return (
    <>
      <ZoomStep dir={-1} disabled={!canZoomOut} step={step} />
      <ToolbarItem
        overflow={
          <DropdownMenuSub>
            <DropdownMenuSubTrigger disabled={!ready}>
              <span
                data-slot={slotOf("zoom-canvas-menu-name")}
                className={MENU_NAME}
              >
                Zoom
              </span>
              <span
                data-slot={slotOf("zoom-canvas-menu-value")}
                className={MENU_VALUE}
              >
                {readout}
              </span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className={MENU}>
              {items}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        }
      >
        <DropdownMenu>
          <ToolbarFocusable disabled={!ready}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size={bar?.size ?? "sm"}
                variant="ghost"
                disabled={!ready}
                aria-label="Zoom and display options"
                className={READOUT}
              >
                {readout}
                <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
          </ToolbarFocusable>
          <DropdownMenuContent align="end" className={MENU}>
            {items}
          </DropdownMenuContent>
        </DropdownMenu>
      </ToolbarItem>
      <ZoomStep dir={1} disabled={!canZoomIn} step={step} />
    </>
  );
});

// Memoised apart from the bar, so a readout that moves leaves − and + and
// their tooltips as they were.
const ZoomStep = memo(function ZoomStep({
  dir,
  disabled,
  step,
}: {
  dir: 1 | -1;
  disabled: boolean;
  step(dir: 1 | -1): void;
}) {
  return (
    <ToolbarButton
      aria-label={dir > 0 ? "Zoom in" : "Zoom out"}
      disabled={disabled}
      onClick={() => step(dir)}
    >
      {dir > 0 ? <PlusIcon /> : <MinusIcon />}
    </ToolbarButton>
  );
});

/** The readout's menu: on the bar a dropdown, in the ⋯ a submenu. */
function ZoomMenuItems({
  atCentre,
  look,
  onLookChange,
}: Pick<ZoomControlsProps, "atCentre" | "look" | "onLookChange">) {
  return (
    <>
      <DropdownMenuItem onSelect={() => atCentre((f) => fitView(f))}>
        Fit
        <DropdownMenuShortcut className={MENU_KEY}>0</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => atCentre(actualAt)}>
        100%
        <DropdownMenuShortcut className={MENU_KEY}>1</DropdownMenuShortcut>
      </DropdownMenuItem>
      {look !== undefined && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Background</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={look.background}
            onValueChange={(v) =>
              onLookChange?.({
                ...look,
                background: v as ImageLook["background"],
              })
            }
          >
            <DropdownMenuRadioItem value="black">Black</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="checker">
              Checkerboard
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Scaling</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={look.smoothing}
            onValueChange={(v) =>
              onLookChange?.({
                ...look,
                smoothing: v as ImageLook["smoothing"],
              })
            }
          >
            <DropdownMenuRadioItem value="smooth">Smooth</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="pixelated">
              Pixelated
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </>
      )}
    </>
  );
}
