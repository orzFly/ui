import {
  EllipsisIcon,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useState } from "react";
import { cn } from "../lib/utils.ts";
import { Button } from "./button.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select.tsx";
import { Slider } from "./slider.tsx";
import { CommandTooltip } from "./toolbar/command.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip.tsx";

export const MEDIA_SPEEDS = [0.5, 1, 1.5, 2, 4] as const;

/** Seconds per step of the seek track, an arrow key's worth. */
const STEP = 0.1;

/**
 * Where the bar folds, so full screen never runs off its end: first the
 * volume to one key, then the speed and picture in picture into a ⋯, then the
 * length after the time. Each pair renders both forms and a container query
 * shows one, so the bar never measures itself and the first paint is already
 * right; the hidden one is display: none, out of the tab order and the
 * accessibility tree. The widths are what the bar needs with an hour-long
 * duration, wider on touch, where every key keeps its touch room, and grow
 * with the keys beside the speed: one, as an audio player or a recording has,
 * or a video's volume, picture in picture and full screen.
 */
const FOLDS = {
  one: {
    volumeWide:
      "@max-[24rem]/media-controls:hidden touch:@max-[24.75rem]/media-controls:hidden",
    volumeKey:
      "hidden @max-[24rem]/media-controls:inline-flex touch:@max-[24.75rem]/media-controls:inline-flex",
    inline:
      "@max-[19rem]/media-controls:hidden touch:@max-[20.5rem]/media-controls:hidden",
    folded:
      "hidden @max-[19rem]/media-controls:inline-flex touch:@max-[20.5rem]/media-controls:inline-flex",
    length:
      "@max-[17rem]/media-controls:hidden touch:@max-[19.5rem]/media-controls:hidden",
  },
  three: {
    volumeWide:
      "@max-[27rem]/media-controls:hidden touch:@max-[30.5rem]/media-controls:hidden",
    volumeKey:
      "hidden @max-[27rem]/media-controls:inline-flex touch:@max-[30.5rem]/media-controls:inline-flex",
    inline:
      "@max-[23rem]/media-controls:hidden touch:@max-[26.5rem]/media-controls:hidden",
    folded:
      "hidden @max-[23rem]/media-controls:inline-flex touch:@max-[26.5rem]/media-controls:inline-flex",
    length:
      "@max-[19rem]/media-controls:hidden touch:@max-[22rem]/media-controls:hidden",
  },
} as const;

type Folds = (typeof FOLDS)[keyof typeof FOLDS];

const pad = (n: number) => String(n).padStart(2, "0");

/** `m:ss`, or `h:mm:ss` when `long` — the duration reaches an hour — so both sides line up. */
export function formatTime(seconds: number, long = seconds >= 3600): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return long ? `${h}:${pad(m)}:${pad(s)}` : `${h * 60 + m}:${pad(s)}`;
}

/** A time in words for a screen reader, which reads `0:42` badly: "42 seconds", "1 hour 2 minutes 5 seconds". */
function spokenTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const parts = [
    [Math.floor(total / 3600), "hour"],
    [Math.floor((total % 3600) / 60), "minute"],
    [total % 60, "second"],
  ] as const;
  const said = parts
    .filter(([n]) => n > 0)
    .map(([n, unit]) => `${n} ${unit}${n === 1 ? "" : "s"}`);
  return said.length > 0 ? said.join(" ") : "0 seconds";
}

const volumeText = (level: number) => `${Math.round(level * 100)}%`;

export type MediaMarker = { time: number; label: string };

export type MediaControlsProps = {
  playing: boolean;
  time: number;
  /** Seconds. Not finite while the media does not know it yet: the track is disabled, the time shows alone, in its own width. */
  duration: number;
  speed: number;
  onToggle: () => void;
  onSeek: (time: number) => void;
  onSpeed: (speed: number) => void;
  disabled?: boolean;
  /** Where the popovers, the speed list, the ⋯ menu and the tooltips portal: the frame, while it fills the screen. */
  portal?: HTMLElement | null;
  /** Ticks over the seek track; each seeks to its time. */
  markers?: readonly MediaMarker[];
  /** Loaded ranges in seconds, shaded behind the played range. */
  buffered?: readonly (readonly [start: number, end: number])[];
  /** Absent: no volume control. */
  volume?: {
    /** 0…1. */
    level: number;
    muted: boolean;
    onLevel: (level: number) => void;
    onMute: () => void;
  };
  /** Absent: no full screen button. */
  fullscreen?: { active: boolean; onToggle: () => void };
  /** Absent: no picture-in-picture button. */
  pictureInPicture?: { active: boolean; onToggle: () => void };
  className?: string;
};

/**
 * The control bar under a media frame: play, time, seek, volume, speed, picture-in-picture and
 * full screen. It holds no media of its own; the player passes the values in and acts on the
 * callbacks. Narrow, it folds rather than run past its end: the volume to one key, then the speed
 * and picture-in-picture into a ⋯ before full screen, then the length after the time.
 */
export function MediaControls({
  playing,
  time,
  duration,
  speed,
  onToggle,
  onSeek,
  onSpeed,
  disabled = false,
  portal,
  markers = [],
  buffered = [],
  volume,
  fullscreen,
  pictureInPicture,
  className,
}: MediaControlsProps) {
  // Dragging moves only the shown time; the player seeks once, on release.
  const [dragged, setDragged] = useState<number | null>(null);
  const known = Number.isFinite(duration) && duration >= 0;
  const shown = known ? Math.min(dragged ?? time, duration) : time;
  // h:mm:ss is forced only to line up with a known duration of an hour or
  // more; a time shown alone, a live stream's, takes its own width.
  const long = known ? duration >= 3600 : shown >= 3600;
  const speeds = MEDIA_SPEEDS.includes(speed as (typeof MEDIA_SPEEDS)[number])
    ? MEDIA_SPEEDS
    : [...MEDIA_SPEEDS, speed].sort((a, b) => a - b);
  const play = playing ? "Pause" : "Play";
  const screenName = fullscreen?.active ? "Exit full screen" : "Full screen";
  const keys = [volume, pictureInPicture, fullscreen].filter(
    (key) => key !== undefined,
  ).length;
  const folds = keys > 1 ? FOLDS.three : FOLDS.one;
  return (
    <TooltipProvider>
      <div
        data-slot="media-controls"
        // A raised grey band along the player's foot, as a block's header
        // is along its top: a key's colour stepped from the card under it,
        // in the page's hue as every key is (theme.css, --color-key).
        // What stands on it steps its keys from the band rather than that
        // card, so a command under the pointer still rises out of it. Play
        // is the one primary action, the time played in ink and the length
        // after it quieter. On touch as tall as a hit area, since the player
        // around the bar clips; its end buttons' own margins leave the room
        // at its sides.
        className={cn(
          "@container/media-controls flex items-center gap-2 border-t border-border bg-key px-2 py-1 text-foreground text-ui-sm shadow-lid [--media-band:oklch(from_var(--card)_calc(l_+_var(--step-key))_var(--ground-c,c)_var(--ground-h,h))] *:[--card:var(--media-band)] touch:min-h-touch",
          className,
        )}
      >
        <CommandTooltip enabled text={play} container={portal}>
          <Button
            type="button"
            size="icon-sm"
            disabled={disabled}
            aria-label={play}
            onClick={onToggle}
          >
            {playing ? <Pause /> : <Play />}
          </Button>
        </CommandTooltip>
        <span data-slot="media-controls-time" className="shrink-0 tabular-nums">
          {formatTime(shown, long)}
          {known && (
            <span
              data-slot="media-controls-length"
              className={cn("text-muted-foreground", folds.length)}
            >
              {` / ${formatTime(duration, long)}`}
            </span>
          )}
        </span>
        <div
          data-slot="media-controls-seek"
          className="relative mx-1 flex min-w-16 flex-1 items-center"
        >
          <Slider
            aria-label="Seek"
            min={0}
            max={known ? Math.max(duration, STEP) : STEP}
            step={STEP}
            value={[known ? shown : 0]}
            valueText={
              known
                ? (value) => `${spokenTime(value)} of ${spokenTime(duration)}`
                : undefined
            }
            disabled={disabled || !known}
            onValueChange={([value]) => setDragged(value ?? null)}
            onValueCommit={([value]) => {
              setDragged(null);
              if (value === undefined) return;
              // The track rounds to its step, so the end itself is a step
              // short of the last frame unless snapped to.
              onSeek(value > duration - STEP ? duration : value);
            }}
            trackChildren={
              known && duration > 0
                ? buffered.map(([start, end]) => (
                    <span
                      key={`${start}-${end}`}
                      data-slot="media-buffered"
                      className="absolute inset-y-0 bg-primary/25"
                      style={{
                        left: `${(Math.min(start, duration) / duration) * 100}%`,
                        width: `${((Math.min(end, duration) - Math.min(start, duration)) / duration) * 100}%`,
                      }}
                    />
                  ))
                : undefined
            }
          />
          {known &&
            duration > 0 &&
            markers.map((marker, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: markers are positional, and two may share a time and a label
              <Tooltip key={index}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    data-slot="media-marker"
                    disabled={disabled}
                    aria-label={`${marker.label || `Marker ${index + 1}`} at ${formatTime(marker.time, long)}`}
                    className="absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/55 outline-none after:absolute after:-inset-x-2.75 after:-inset-y-1.5 hover:bg-foreground focus-visible:focus-ring disabled:pointer-events-none touch:hit-area"
                    style={{
                      left: `${(Math.min(marker.time, duration) / duration) * 100}%`,
                    }}
                    onClick={() => onSeek(marker.time)}
                  />
                </TooltipTrigger>
                <TooltipContent container={portal}>
                  {marker.label || `Marker ${index + 1}`}{" "}
                  <span
                    data-slot="media-controls-marker-time"
                    className="tabular-nums opacity-70"
                  >
                    {formatTime(marker.time, long)}
                  </span>
                </TooltipContent>
              </Tooltip>
            ))}
        </div>
        {volume !== undefined && (
          <VolumeControl
            volume={volume}
            disabled={disabled}
            portal={portal}
            folds={folds}
          />
        )}
        <Select
          value={String(speed)}
          disabled={disabled}
          onValueChange={(value) => onSpeed(Number(value))}
        >
          <SelectTrigger
            size="sm"
            aria-label="Speed"
            className={cn(
              // On touch a field's height and 16px text, as every trigger's: said again here,
              // as these classes would otherwise hold over the trigger's touch look.
              "h-control-sm px-2 text-ui-sm tabular-nums touch:h-field-touch touch:text-base",
              folds.inline,
            )}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent container={portal}>
            {speeds.map((s) => (
              <SelectItem key={s} value={String(s)} className="text-ui-sm">
                {s}×
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {pictureInPicture !== undefined && (
          <CommandTooltip enabled text="Picture in picture" container={portal}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={disabled}
              aria-label="Picture in picture"
              aria-pressed={pictureInPicture.active}
              className={folds.inline}
              onClick={pictureInPicture.onToggle}
            >
              <PictureInPicture2 />
            </Button>
          </CommandTooltip>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <CommandTooltip enabled text="More controls" container={portal}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled}
                aria-label="More controls"
                data-slot="media-more"
                className={folds.folded}
              >
                <EllipsisIcon />
              </Button>
            </CommandTooltip>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            container={portal}
            side="top"
            align="end"
            className="w-auto min-w-44"
          >
            <DropdownMenuLabel>Speed</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              aria-label="Speed"
              value={String(speed)}
              onValueChange={(value) => onSpeed(Number(value))}
            >
              {speeds.map((s) => (
                <DropdownMenuRadioItem key={s} value={String(s)}>
                  {s}×
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            {pictureInPicture !== undefined && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={pictureInPicture.active}
                  onCheckedChange={() => pictureInPicture.onToggle()}
                >
                  Picture in picture
                </DropdownMenuCheckboxItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {fullscreen !== undefined && (
          <CommandTooltip enabled text={screenName} container={portal}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={disabled}
              aria-label={screenName}
              onClick={fullscreen.onToggle}
            >
              {fullscreen.active ? <Minimize /> : <Maximize />}
            </Button>
          </CommandTooltip>
        )}
      </div>
    </TooltipProvider>
  );
}

function VolumeControl({
  volume,
  disabled,
  portal,
  folds,
}: {
  volume: NonNullable<MediaControlsProps["volume"]>;
  disabled: boolean;
  portal?: HTMLElement | null;
  folds: Folds;
}) {
  const silent = volume.muted || volume.level === 0;
  const level = volume.muted ? 0 : volume.level;
  const mute = (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      disabled={disabled}
      aria-label={volume.muted ? "Unmute" : "Mute"}
      onClick={volume.onMute}
    >
      {silent ? <VolumeX /> : <Volume2 />}
    </Button>
  );
  const onValueChange = ([value]: number[]) => {
    if (value !== undefined) volume.onLevel(value);
  };
  return (
    <>
      <div
        data-slot="media-volume"
        className={cn("flex shrink-0 items-center gap-1", folds.volumeWide)}
      >
        {mute}
        <Slider
          aria-label="Volume"
          className="w-16"
          min={0}
          max={1}
          step={0.05}
          value={[level]}
          valueText={volumeText}
          disabled={disabled}
          onValueChange={onValueChange}
        />
      </div>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            aria-label="Volume"
            data-slot="media-volume-trigger"
            className={folds.volumeKey}
          >
            {silent ? <VolumeX /> : <Volume2 />}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          container={portal}
          side="top"
          align="center"
          className="flex w-auto flex-col items-center gap-2 p-2"
        >
          <Slider
            aria-label="Volume"
            orientation="vertical"
            className="data-vertical:h-24 data-vertical:min-h-0"
            min={0}
            max={1}
            step={0.05}
            value={[level]}
            valueText={volumeText}
            disabled={disabled}
            onValueChange={onValueChange}
          />
          {mute}
        </PopoverContent>
      </Popover>
    </>
  );
}
