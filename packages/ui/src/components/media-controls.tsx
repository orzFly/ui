import "#base/media-controls.css";
import "#look/media-controls.css";
import { clsx } from "clsx";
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
import { type PointerEvent, type RefObject, useRef, useState } from "react";
import { partClass, sel, slotOf } from "../names/index.ts";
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
  /** Ticks over the seek track; a press on one seeks to its time, and a drag from one drags the progress. */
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
  // A key seeks at once, and Radix reports its change after its commit, so a
  // change with no pointer down would hold the shown time from then on.
  const held = useRef(false);
  const slider = useRef<HTMLSpanElement>(null);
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
  const beside = [volume, pictureInPicture, fullscreen].filter(
    (key) => key !== undefined,
  ).length;
  // The widths the bar folds at grow with the keys beside the speed: one, as
  // an audio player or a recording has, or a video's three.
  const keys = beside > 1 ? "three" : "one";
  return (
    <TooltipProvider>
      <div
        // A recording runs from the left on any page, and ← and → seek along it.
        dir="ltr"
        data-slot={slotOf("media-controls")}
        className={clsx(partClass("media-controls", { keys }), className)}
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
        <span
          data-slot={slotOf("media-controls-time")}
          className={partClass("media-controls-time")}
        >
          {formatTime(shown, long)}
          {known && (
            <span
              data-slot={slotOf("media-controls-length")}
              className={partClass("media-controls-length")}
            >
              {` / ${formatTime(duration, long)}`}
            </span>
          )}
        </span>
        <div
          data-slot={slotOf("media-controls-seek")}
          className={partClass("media-controls-seek")}
        >
          <Slider
            ref={slider}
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
            onPointerDown={() => {
              held.current = true;
            }}
            onValueChange={([value]) => {
              if (held.current) setDragged(value ?? null);
            }}
            onValueCommit={([value]) => {
              setDragged(null);
              if (value === undefined) return;
              // The track rounds to its step, so the end itself is a step
              // short of the last frame unless snapped to.
              onSeek(value > duration - STEP ? duration : value);
            }}
            // A drag let go where it began, or cancelled, commits nothing.
            onLostPointerCapture={() => {
              held.current = false;
              setDragged(null);
            }}
            trackChildren={
              known && duration > 0
                ? buffered.map(([start, end]) => (
                    <span
                      key={`${start}-${end}`}
                      data-slot={slotOf("media-buffered")}
                      className={partClass("media-buffered")}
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
              <SeekMarker
                // biome-ignore lint/suspicious/noArrayIndexKey: markers are positional, and two may share a time and a label
                key={index}
                name={marker.label || `Marker ${index + 1}`}
                at={formatTime(marker.time, long)}
                place={Math.min(marker.time, duration) / duration}
                slider={slider}
                disabled={disabled}
                portal={portal}
                onPress={() => onSeek(marker.time)}
              />
            ))}
        </div>
        {volume !== undefined && (
          <VolumeControl volume={volume} disabled={disabled} portal={portal} />
        )}
        <Select
          value={String(speed)}
          disabled={disabled}
          onValueChange={(value) => onSpeed(Number(value))}
        >
          <SelectTrigger
            size="sm"
            aria-label="Speed"
            className={partClass("media-controls-speed")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent container={portal}>
            {speeds.map((s) => (
              <SelectItem
                key={s}
                value={String(s)}
                className={partClass("media-controls-speed-item")}
              >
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
              className={partClass("media-controls-pip")}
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
                data-slot={slotOf("media-more")}
                className={partClass("media-more")}
              >
                <EllipsisIcon />
              </Button>
            </CommandTooltip>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            container={portal}
            side="top"
            align="end"
            className={partClass("media-controls-more-menu")}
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

/** How far a press on a marker may stray, in px, before it is a drag. */
const PRESS_SLOP = 4;

/**
 * A tick on the seek track. Its hit area lies over the track and over the thumb, so a drag that
 * starts there is handed to the slider, which takes it from the pointer's place on.
 */
function SeekMarker({
  name,
  at,
  place,
  slider,
  disabled,
  portal,
  onPress,
}: {
  name: string;
  at: string;
  /** 0…1, along the track. */
  place: number;
  slider: RefObject<HTMLSpanElement | null>;
  disabled: boolean;
  portal?: HTMLElement | null;
  onPress: () => void;
}) {
  const press = useRef<{
    id: number;
    x: number;
    y: number;
    slop: number;
  } | null>(null);
  const handedOver = useRef(false);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    handedOver.current = false;
    if (event.button !== 0) return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    const thumb = slider.current
      ?.querySelector(sel("orz-slider-thumb"))
      ?.getBoundingClientRect();
    const onThumb =
      thumb !== undefined &&
      x >= thumb.left &&
      x <= thumb.right &&
      y >= thumb.top &&
      y <= thumb.bottom;
    // A mouse on the thumb itself is there to move it, by a pixel if need be;
    // a finger covers both, and never holds that still.
    const slop = onThumb && event.pointerType === "mouse" ? 0 : PRESS_SLOP;
    press.current = { id, x, y, slop };
    // A quick mouse leaves the marker between two events.
    event.currentTarget.setPointerCapture(id);
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const from = press.current;
    if (from === null || from.id !== event.pointerId) return;
    const { clientX, clientY } = event;
    if (Math.hypot(clientX - from.x, clientY - from.y) <= from.slop) return;
    press.current = null;
    handedOver.current = true;
    // The slider captures the pointer on a press, so the rest of the drag and
    // the release are its own.
    slider.current?.dispatchEvent(
      new window.PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        isPrimary: event.isPrimary,
        buttons: event.buttons,
        clientX,
        clientY,
      }),
    );
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-slot={slotOf("media-marker")}
          disabled={disabled}
          aria-label={`${name} at ${at}`}
          className={partClass("media-marker")}
          style={{ left: `${place * 100}%` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onLostPointerCapture={() => {
            press.current = null;
          }}
          onClick={(event) => {
            // A short drag by a finger ends in a click here too. A key's
            // click, whose detail is 0, never does.
            if (handedOver.current && event.detail > 0) return;
            onPress();
          }}
        />
      </TooltipTrigger>
      <TooltipContent container={portal}>
        {name}{" "}
        <span
          data-slot={slotOf("media-controls-marker-time")}
          className={partClass("media-controls-marker-time")}
        >
          {at}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

function VolumeControl({
  volume,
  disabled,
  portal,
}: {
  volume: NonNullable<MediaControlsProps["volume"]>;
  disabled: boolean;
  portal?: HTMLElement | null;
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
        data-slot={slotOf("media-volume")}
        className={partClass("media-volume")}
      >
        {mute}
        <Slider
          aria-label="Volume"
          className={partClass("media-controls-volume-slider")}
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
            data-slot={slotOf("media-volume-trigger")}
            className={partClass("media-volume-trigger")}
          >
            {silent ? <VolumeX /> : <Volume2 />}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          container={portal}
          side="top"
          align="center"
          // Not its slider's name, which is read right after it.
          aria-label="Sound"
          className={partClass("media-controls-volume-popover")}
        >
          <Slider
            aria-label="Volume"
            orientation="vertical"
            className={partClass("media-controls-volume-fader")}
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
