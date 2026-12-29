import "#base/theme-menu.css";
import "#look/theme-menu.css";
import {
  AMOLED_VARIANT,
  type ColorScheme,
  isUiTheme,
  resolvePalette,
  resolveTerminal,
  schemesOf,
  type TerminalTheme,
  type Theme,
  variantsOf,
} from "@orz/themes";
import {
  type LucideIcon,
  type LucideProps,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  PencilIcon,
  SquareTerminalIcon,
  SunIcon,
} from "lucide-react";
import {
  forwardRef,
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cls, partClass, slotOf } from "../names/index.ts";
import {
  type ThemeMode,
  type ThemePick,
  type ThemePreview,
  useTerminalTheme,
  useTheme,
  useThemeSlots,
} from "../theme/index.ts";
import {
  pickForTheme,
  pickForVariant,
  previewForVariant,
  schemesDefining,
} from "../theme/picks.ts";
import { fitPick } from "../theme/pref.ts";
import { Button, buttonVariants } from "./button.tsx";
import { DropdownMenuCheckboxItem } from "./dropdown-menu.tsx";
import { PageSkinContext } from "./filter-menu/hold-skin.ts";
import {
  FilterMenu,
  type FilterMenuHandle,
  type FilterMenuSection,
} from "./filter-menu.tsx";
import { MatchedText, matchText } from "./matched-text.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
  SegmentedControlMenu,
} from "./segmented-control.tsx";

export interface ThemeMenuProps {
  /**
   * Replaces the trigger button. Gets the icon the default trigger would show (it follows the mode
   * for the UI slot) and the menu's accessible name ("Theme" or "Terminal theme"). The element goes
   * through Radix's `PopoverTrigger asChild`, so it must accept a ref and spread the props it is
   * given onto a DOM element.
   */
  trigger?: (info: { Icon: LucideIcon; label: string }) => ReactElement;
  /** Which pick the menu edits. Default "ui". Renders nothing when the store lacks the slot. */
  slot?: "ui" | "terminal";
  /**
   * Present: a "Custom themes…" row (id undefined) and an edit mark on custom rows (their id), a
   * pointer's shortcut: the keys reach a custom theme through the Custom themes… row.
   * `slot` is this menu's slot, so a new theme opened from the terminal menu is a terminal theme.
   */
  onCustomize?: (id: string | undefined, slot: "ui" | "terminal") => void;
}

interface Variant {
  id: string;
  label: string;
}

interface Row {
  id: string;
  kind: "follow" | "theme" | "variant" | "customize";
  theme?: TerminalTheme;
  variant?: Variant;
  /** A variant row a query found on its own, labelled with its theme. */
  flat?: boolean;
}

/** What the pointer rests on: a row, or one of its marks, which shows that side. */
interface Target {
  row: Row;
  side?: ColorScheme;
}

// A highlight rests this long before the page repaints, so sweeping across
// rows repaints once.
const SETTLE_MS = 80;
// The first preview waits for the pointer to rest on one place this long, so
// passing over the menu on the way to a pick repaints nothing.
const DWELL_MS = 500;
// Off the list this long, the page shows the commit again; crossing the
// menu's own header and back keeps the preview.
const LEAVE_MS = 300;
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Asked as a preview is worked out, never while rendering: a server draws the menu too. */
function systemScheme(): ColorScheme {
  const dark =
    typeof window.matchMedia !== "function" ||
    window.matchMedia(DARK_QUERY).matches;
  return dark ? "dark" : "light";
}
const FOLLOW_LABEL = "Same as UI";
const CUSTOMIZE_LABEL = "Custom themes…";
const AMOLED_LABEL = "Use AMOLED";

/**
 * The moon filled, as a mode drawn in AMOLED shows it. An attribute, not a
 * look's rule: the fill is all that tells AMOLED from Dark on a trigger whose
 * only words are its label, so it holds with the look turned off and on a
 * caller's own trigger. A caller's own `fill` still wins, as its class did.
 */
const FilledMoonIcon = forwardRef<SVGSVGElement, LucideProps>(
  function FilledMoonIcon(props, ref) {
    return <MoonIcon ref={ref} fill="currentColor" {...props} />;
  },
);

const modesOf = (
  amoled: boolean,
): { mode: ThemeMode; label: string; Icon: LucideIcon }[] => [
  { mode: "system", label: "Auto", Icon: MonitorIcon },
  { mode: "light", label: "Light", Icon: SunIcon },
  amoled
    ? { mode: "dark", label: "AMOLED", Icon: FilledMoonIcon }
    : { mode: "dark", label: "Dark", Icon: MoonIcon },
];

/** True when `query` starts `keyword`, so `dar` finds the dark palettes. */
const keyword = (word: string, query: string) =>
  // Three letters at least, or `d` and `l` would turn into palette filters.
  query.length >= 3 && matchText(word, query)?.start === 0;

/** The palette label a query hit when the theme's own label did not. */
function paletteHit(theme: TerminalTheme, query: string): string | undefined {
  if (query === "" || matchText(theme.label, query)) return undefined;
  return schemesOf(theme)
    .map((scheme) => theme[scheme]?.label)
    .find((label) => label !== undefined && matchText(label, query));
}

/**
 * The default variant's name, when that alone is what a query hit of the theme. Its row is the
 * theme's own: what a query finds lists no second one for it.
 */
function defaultHit(theme: TerminalTheme, query: string): string | undefined {
  const label = theme.defaultVariantLabel;
  return query !== "" &&
    label !== undefined &&
    matchText(label, query) &&
    !matchText(theme.label, query) &&
    paletteHit(theme, query) === undefined
    ? label
    : undefined;
}

/** The variants a menu offers: AMOLED is part of the pick, under the modes. */
const menuVariantsOf = (theme: TerminalTheme) =>
  variantsOf(theme).filter((v) => v.id !== AMOLED_VARIANT);

/**
 * A theme's swatch, as its row in the theme menu draws it: a slice per scheme
 * it paints (light, dark), on its background with a dot of its primary.
 * Hidden from a screen reader; the theme's name beside it says which.
 */
export function ThemeSwatch({
  theme,
  variant,
}: {
  theme: Theme;
  /** One of the theme's variants, drawn in place of its own palette. */
  variant?: string;
}) {
  return (
    <span
      aria-hidden
      data-slot={slotOf("theme-menu-swatch")}
      className={partClass("theme-menu-swatch")}
    >
      {schemesOf(theme).map((scheme) => {
        const palette = resolvePalette(theme, scheme, variant);
        return (
          <span
            key={scheme}
            data-slot={slotOf("theme-menu-swatch-scheme")}
            className={partClass("theme-menu-swatch-scheme")}
            style={{ backgroundColor: palette?.tokens.background }}
          >
            <span
              data-slot={slotOf("theme-menu-swatch-dot")}
              className={partClass("theme-menu-swatch-dot")}
              style={{ backgroundColor: palette?.tokens.primary }}
            />
          </span>
        );
      })}
    </span>
  );
}

const ANSI = ["red", "green", "yellow", "blue", "magenta", "cyan"] as const;

function TerminalSwatch({
  theme,
  variant,
}: {
  theme: TerminalTheme;
  variant?: string;
}) {
  const defining = schemesDefining(theme, variant ?? "default");
  const scheme: ColorScheme = defining.includes("dark")
    ? "dark"
    : (defining[0] ?? schemesOf(theme)[0] ?? "dark");
  const terminal = resolveTerminal(theme, scheme, variant)?.terminal;
  return (
    <span
      aria-hidden
      data-slot={slotOf("theme-menu-terminal-swatch")}
      className={partClass("theme-menu-terminal-swatch")}
      style={{ backgroundColor: terminal?.["terminal-background"] }}
    >
      {ANSI.map((name) => (
        <span
          key={name}
          data-slot={slotOf("theme-menu-terminal-swatch-chip")}
          className={partClass("theme-menu-terminal-swatch-chip")}
          style={{ backgroundColor: terminal?.[`ansi-${name}`] }}
        />
      ))}
    </span>
  );
}

/**
 * A custom row's ✎: a ghost icon button's look but no button, as QueryBox's
 * history × is, and for its reasons. An option's children are presentational,
 * so a button there would be read as nothing and nest one control in another;
 * the keys reach the theme through Custom themes…. How it sits in its row and
 * when it shows are its attached part's (css/theme-menu.css).
 */
const EDIT = buttonVariants({
  variant: "ghost",
  size: "icon-xs",
  className: cls("orz-theme-menu-edit"),
});

/**
 * ☀ and ☾ for the sides a row has, a missing one faded, the moon filled under
 * Use AMOLED. Pointing at a side's mark previews that side; the row is the
 * option, so they are neither read out nor a stop of their own.
 */
function SchemeMarks({
  schemes,
  amoled,
  onSide,
}: {
  schemes: readonly ColorScheme[];
  amoled: boolean;
  /** The pointer came onto a side's mark (`undefined`: it left it). */
  onSide: (side: ColorScheme | undefined, pointerType: string) => void;
}) {
  const mark = (side: ColorScheme) => {
    const has = schemes.includes(side);
    const Icon =
      side === "light" ? SunIcon : amoled ? FilledMoonIcon : MoonIcon;
    const name = side === "light" ? "Light" : amoled ? "AMOLED" : "Dark";
    return (
      <span
        aria-hidden
        data-slot={slotOf("theme-menu-scheme-mark")}
        data-side={side}
        data-missing={has ? undefined : ""}
        title={has ? name : `No ${side} palette`}
        className={partClass("theme-menu-scheme-mark")}
        onPointerEnter={
          has ? (event) => onSide(side, event.pointerType) : undefined
        }
        onPointerLeave={
          has ? (event) => onSide(undefined, event.pointerType) : undefined
        }
      >
        <Icon aria-hidden />
      </span>
    );
  };
  return (
    <span
      data-slot={slotOf("theme-menu-marks")}
      className={partClass("theme-menu-marks")}
    >
      {mark("light")}
      {mark("dark")}
    </span>
  );
}

const subId = (theme: string, variant: string) => `sub:${theme}:${variant}`;
const keyOf = ({ row, side }: Target) => `${row.id}:${side ?? ""}`;

/**
 * Theme picker for one slot of the provider's store: a filter box, Auto /
 * Light / Dark with Use AMOLED behind the ▾, and the themes, a theme's
 * variants under it once its ▾ or → opens them. The picked theme's are open
 * as the menu opens. What the pointer rests on, a row or one of its ☀ ☾
 * marks, previews on the page; a pick commits it.
 */
export function ThemeMenu({
  slot = "ui",
  onCustomize,
  trigger,
}: ThemeMenuProps) {
  const slots = useThemeSlots();
  const ui = useTheme();
  const terminal = useTerminalTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const menu = useRef<FilterMenuHandle>(null);
  // The next preview, after a dwell or a settle; one at a time.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Idle until the pointer has rested once; previewing, a move repaints
  // after SETTLE_MS rather than DWELL_MS.
  const phase = useRef<"idle" | "waiting" | "previewing">("idle");
  // What the preview follows: the highlighted row, or a mark on it.
  const target = useRef<Target | null>(null);
  const mark = useRef<Target | null>(null);
  // Whether this menu has a preview showing, so closing or unmounting one
  // menu never clears another's.
  const previewing = useRef(false);

  const { pref, setPref, preview, prepare } = ui;
  const themes: readonly TerminalTheme[] =
    slot === "ui" ? ui.themes : terminal.themes;
  // The composed custom themes lead the list. Only that run counts: a stored
  // custom theme whose id a base theme took is left out of the list, and the
  // base theme must not show as custom.
  const customIds = useMemo(() => {
    const ids = new Set(ui.customThemes.map((c) => c.id));
    const leading = new Set<string>();
    for (const theme of themes) {
      if (!ids.has(theme.id) || leading.has(theme.id)) break;
      leading.add(theme.id);
    }
    return leading;
  }, [ui.customThemes, themes]);
  const committed = slot === "ui" ? pref.ui : pref.terminal;
  const following = slot === "terminal" && committed === undefined;
  // A first terminal pick starts from the UI's mode.
  const current: ThemePick = committed ??
    pref.ui ?? { theme: "", mode: "system" };
  const amoled = current.amoled === true;
  const committedTheme = following
    ? undefined
    : themes.find((t) => t.id === current.theme);
  // What shows: a theme with one side draws that side, and the mode asked for waits in the pick for
  // the next theme.
  const shownMode = committedTheme
    ? fitPick(current, committedTheme).mode
    : current.mode;
  const showFollow = slot === "terminal" && slots.ui;

  const cancelTimers = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    if (leaving.current !== null) clearTimeout(leaving.current);
    timer.current = null;
    leaving.current = null;
  };
  const show = (next: ThemePreview | null) => {
    if (next === null && !previewing.current) return;
    previewing.current = next !== null;
    preview(next);
  };
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
      if (leaving.current !== null) clearTimeout(leaving.current);
      showRef.current(null);
    },
    [],
  );

  const previewOf = (next: Target | null): ThemePreview | null => {
    const row = next?.row ?? null;
    if (row === null || row.kind === "customize") return null;
    if (row.kind === "follow") return { terminal: "follow" };
    const theme = row.theme as TerminalTheme;
    const pick =
      row.kind === "theme"
        ? pickForTheme(current, theme)
        : previewForVariant(
            current,
            theme,
            (row.variant as Variant).id,
            systemScheme(),
          );
    return { [slot]: next?.side ? { ...pick, mode: next.side } : pick };
  };

  /** Loads what `next` would show, ahead of the wait before it does: a theme's skin. */
  const ready = (next: Target | null) => {
    const asked = previewOf(next);
    if (asked !== null) prepare(asked);
  };

  /** Back to the commit with no preview pending, so the next waits its dwell again. */
  const goIdle = () => {
    cancelTimers();
    phase.current = "idle";
    target.current = null;
  };

  /** Shows `next` after `ms`, unless something else comes first. */
  const later = (ms: number, next: () => void) => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      next();
    }, ms);
  };

  /** The pointer rests on `next`: a dwell first, then a settle per move. */
  const pointAt = (next: Target) => {
    if (leaving.current !== null) clearTimeout(leaving.current);
    leaving.current = null;
    if (target.current && keyOf(target.current) === keyOf(next)) return;
    target.current = next;
    ready(next);
    if (phase.current === "previewing") {
      later(SETTLE_MS, () => show(previewOf(next)));
      return;
    }
    phase.current = "waiting";
    later(DWELL_MS, () => {
      phase.current = "previewing";
      show(previewOf(next));
    });
  };

  const onHighlight = (
    row: Row | null,
    { by }: { by: "pointer" | "keys" | "reset" },
  ) => {
    if (!open || by === "reset") {
      goIdle();
      show(null);
      return;
    }
    if (by === "keys") {
      if (leaving.current !== null) clearTimeout(leaving.current);
      leaving.current = null;
      phase.current = "previewing";
      const next = row && { row };
      target.current = next;
      ready(next);
      later(SETTLE_MS, () => show(previewOf(next)));
      return;
    }
    if (row !== null) {
      // The pointer may have come straight onto one of the row's marks.
      pointAt(mark.current?.row.id === row.id ? mark.current : { row });
      return;
    }
    // Off the list: nothing waits any more, and what shows goes once the
    // pointer has stayed away.
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    target.current = null;
    if (phase.current !== "previewing") {
      phase.current = "idle";
      return;
    }
    if (leaving.current !== null) clearTimeout(leaving.current);
    leaving.current = setTimeout(() => {
      leaving.current = null;
      phase.current = "idle";
      show(null);
    }, LEAVE_MS);
  };

  /** The pointer onto a side's mark of `row`, or off it back onto the row. */
  const onSide = (
    row: Row,
    side: ColorScheme | undefined,
    pointerType: string,
  ) => {
    // A touch has no hover to preview with.
    if (pointerType === "touch") return;
    mark.current = side === undefined ? null : { row, side };
    // A row not yet highlighted takes the pointer through FilterMenu next.
    if (target.current?.row.id !== row.id) return;
    pointAt({ row, side });
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      goIdle();
      show(null);
    }
  };

  const commit = (pick: ThemePick | undefined) => {
    goIdle();
    previewing.current = false;
    setPref({ ...pref, [slot]: pick });
  };

  const onSelect = (row: Row) => {
    goIdle();
    if (row.kind === "customize") {
      show(null);
      onCustomize?.(undefined, slot);
      return;
    }
    if (row.kind === "follow") return commit(undefined);
    const theme = row.theme as TerminalTheme;
    commit(
      row.kind === "theme"
        ? pickForTheme(current, theme)
        : pickForVariant(current, theme, (row.variant as Variant).id),
    );
  };

  /** A change in the header commits at once, the highlight back on the commit. */
  const commitHere = (pick: ThemePick) => {
    commit(pick);
    // Reports null, and setPref already showed the commit.
    menu.current?.resetHighlight();
  };

  const setMode = (mode: ThemeMode) => {
    if (committed === undefined) return;
    commitHere({ ...committed, mode });
  };

  const setAmoled = (on: boolean) => {
    if (committed === undefined) return;
    const next: ThemePick = { ...committed };
    if (on) next.amoled = true;
    else delete next.amoled;
    commitHere(next);
  };

  const variantRows = useMemo(() => {
    const out = new Map<string, Row[]>();
    for (const theme of themes) {
      const variants = menuVariantsOf(theme);
      if (variants.length < 2) continue;
      out.set(
        theme.id,
        variants.map((variant) => ({
          id: subId(theme.id, variant.id),
          kind: "variant",
          theme,
          variant,
        })),
      );
    }
    return out;
  }, [themes]);

  // Stable, so the menu works its groups out again only when they change.
  const getSubmenu = useCallback(
    (row: Row) =>
      row.kind === "theme" && row.theme
        ? variantRows.get(row.theme.id)
        : undefined,
    [variantRows],
  );

  const sections = useMemo((): FilterMenuSection<Row>[] => {
    const q = query.trim();
    const all = q === "";
    const themeRows = (list: readonly TerminalTheme[], group: string) =>
      list.flatMap((theme): Row[] => {
        const row: Row = { id: `theme:${theme.id}`, kind: "theme", theme };
        if (
          all ||
          keyword(group, q) ||
          matchText(theme.label, q) ||
          paletteHit(theme, q) !== undefined ||
          schemesOf(theme).some((scheme) => keyword(scheme, q))
        ) {
          return [row];
        }
        const variants = menuVariantsOf(theme)
          .filter((v) => v.id !== "default" && matchText(v.label, q))
          .map(
            (variant): Row => ({
              id: `variant:${theme.id}:${variant.id}`,
              kind: "variant",
              theme,
              variant,
              flat: true,
            }),
          );
        return defaultHit(theme, q) === undefined
          ? variants
          : [row, ...variants];
      });
    const custom = themes.filter((t) => customIds.has(t.id));
    const rest = themes.filter((t) => !customIds.has(t.id));
    const out: FilterMenuSection<Row>[] = [];
    if (showFollow && (all || keyword("follow", q) || keyword("same", q))) {
      out.push({ id: "follow", rows: [{ id: "follow", kind: "follow" }] });
    }
    out.push({
      id: "custom",
      label: "Custom",
      rows: themeRows(custom, "custom"),
    });
    if (slot === "ui") {
      out.push({ id: "themes", label: "Themes", rows: themeRows(rest, "") });
    } else {
      out.push({
        id: "themes",
        label: "Themes",
        rows: themeRows(rest.filter(isUiTheme), ""),
      });
      out.push({
        id: "terminal-only",
        label: "Terminal only",
        rows: themeRows(
          rest.filter((t) => !isUiTheme(t)),
          "terminal",
        ),
      });
    }
    if (onCustomize && (all || matchText(CUSTOMIZE_LABEL, q))) {
      out.push({
        id: "customize",
        rows: [{ id: "customize", kind: "customize" }],
      });
    }
    return out;
  }, [query, themes, customIds, showFollow, slot, onCustomize]);

  if (!slots[slot]) return null;

  const committedVariant = committed?.variant ?? "default";
  const flatSelected = `variant:${current.theme}:${committedVariant}`;
  const selectedId = following
    ? "follow"
    : sections.some((s) => s.rows.some((r) => r.id === flatSelected))
      ? flatSelected
      : `theme:${current.theme}`;

  const close = () => {
    setOpen(false);
    goIdle();
    show(null);
  };

  const marksOf = (row: Row, schemes: readonly ColorScheme[]) => (
    <SchemeMarks
      schemes={schemes}
      amoled={amoled}
      onSide={(side, pointerType) => onSide(row, side, pointerType)}
    />
  );

  const renderRow = (row: Row): ReactNode => {
    const Swatch = slot === "ui" ? ThemeSwatch : TerminalSwatch;
    if (row.kind === "customize") {
      return (
        <>
          <PaletteIcon
            aria-hidden
            data-slot={slotOf("theme-menu-customize-icon")}
            className={partClass("theme-menu-customize-icon")}
          />
          <span
            dir="auto"
            data-slot={slotOf("theme-menu-row-label")}
            className={partClass("theme-menu-row-label")}
          >
            {CUSTOMIZE_LABEL}
          </span>
        </>
      );
    }
    if (row.kind === "follow") {
      return (
        <>
          <Swatch theme={ui.theme} variant={ui.variant} />
          <span
            dir="auto"
            data-slot={slotOf("theme-menu-row-label")}
            className={partClass("theme-menu-row-label")}
          >
            <MatchedText text={FOLLOW_LABEL} query={query.trim()} />{" "}
            <span
              data-slot={slotOf("theme-menu-row-detail")}
              className={partClass("theme-menu-row-detail")}
            >
              ({ui.theme.label})
            </span>
          </span>
        </>
      );
    }
    const theme = row.theme as TerminalTheme;
    if (row.kind === "variant") {
      const variant = row.variant as Variant;
      return (
        <>
          <Swatch theme={theme as Theme} variant={variant.id} />
          <span
            dir="auto"
            data-slot={slotOf("theme-menu-row-label")}
            className={partClass("theme-menu-row-label")}
          >
            {row.flat && (
              <span
                data-slot={slotOf("theme-menu-row-detail")}
                className={partClass("theme-menu-row-detail")}
              >
                {theme.label}
                {" › "}
              </span>
            )}
            <MatchedText text={variant.label} query={query.trim()} />
          </span>
          {marksOf(row, schemesDefining(theme, variant.id))}
        </>
      );
    }
    const palette =
      paletteHit(theme, query.trim()) ?? defaultHit(theme, query.trim());
    return (
      <>
        <Swatch theme={theme as Theme} />
        <span
          data-slot={slotOf("theme-menu-row-label")}
          className={partClass("theme-menu-row-label")}
        >
          <MatchedText text={theme.label} query={query.trim()} />
          {palette && (
            <span
              data-slot={slotOf("theme-menu-row-detail")}
              className={partClass("theme-menu-row-detail")}
            >
              {" · "}
              <MatchedText text={palette} query={query.trim()} />
            </span>
          )}
        </span>
        {onCustomize && customIds.has(theme.id) && (
          <span
            aria-hidden
            data-slot={slotOf("theme-menu-edit")}
            title="Edit"
            className={EDIT}
            // Kept from the row, whose click would pick the theme.
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
              close();
              onCustomize(theme.id, slot);
            }}
          >
            <PencilIcon />
          </span>
        )}
        {marksOf(row, schemesOf(theme))}
      </>
    );
  };

  const schemes = committedTheme ? schemesOf(committedTheme) : [];
  const noSide = (side: ColorScheme) =>
    `${committedTheme?.label ?? "This theme"} has no ${side} palette`;
  const darkUsable = !following && schemes.includes("dark");
  const modes = (
    <SegmentedControl
      aria-label="Mode"
      value={following ? undefined : shownMode}
      onValueChange={(mode) => setMode(mode as ThemeMode)}
      className={cls("orz-theme-menu-modes")}
    >
      {modesOf(amoled).map(({ mode, label, Icon }) => {
        const usable =
          !following &&
          (mode === "system" ? schemes.length === 2 : schemes.includes(mode));
        const missing = schemes.includes("light") ? "dark" : "light";
        const title = following
          ? "Follows the UI theme"
          : usable
            ? undefined
            : noSide(missing);
        return (
          <SegmentedControlItem
            key={mode}
            value={mode}
            disabled={!usable}
            title={title}
            // Keeps focus, and so the keys, in the filter box.
            onMouseDown={(event) => event.preventDefault()}
          >
            <Icon aria-hidden />
            {label}
          </SegmentedControlItem>
        );
      })}
      <SegmentedControlMenu
        aria-label="Mode options"
        disabled={!darkUsable}
        onMouseDown={(event) => event.preventDefault()}
        title={
          following
            ? "Follows the UI theme"
            : darkUsable
              ? undefined
              : noSide("dark")
        }
      >
        <DropdownMenuCheckboxItem checked={amoled} onCheckedChange={setAmoled}>
          {AMOLED_LABEL}
        </DropdownMenuCheckboxItem>
      </SegmentedControlMenu>
    </SegmentedControl>
  );

  const Icon: LucideIcon =
    slot === "terminal"
      ? SquareTerminalIcon
      : shownMode === "system"
        ? MonitorIcon
        : shownMode === "dark"
          ? amoled
            ? FilledMoonIcon
            : MoonIcon
          : SunIcon;
  const label = slot === "ui" ? "Theme" : "Terminal theme";

  return (
    // A terminal theme changes no look.
    <PageSkinContext value={slot === "ui" ? ui.skin : undefined}>
      <FilterMenu<Row>
        ref={menu}
        open={open}
        onOpenChange={onOpenChange}
        query={query}
        onQueryChange={setQuery}
        sections={sections}
        renderRow={renderRow}
        selectedId={selectedId}
        onHighlight={onHighlight}
        onSelect={onSelect}
        getSubmenu={getSubmenu}
        submenus="inline"
        selectedSubmenuId={
          following ? undefined : subId(current.theme, committedVariant)
        }
        header={modes}
        placeholder={
          slot === "ui" ? "Filter themes…" : "Filter terminal themes…"
        }
        inputLabel={slot === "ui" ? "Filter themes" : "Filter terminal themes"}
        listLabel={slot === "ui" ? "Themes" : "Terminal themes"}
        empty={(q) => `No themes match "${q}"`}
        align="end"
        className={cls("orz-theme-menu-content")}
      >
        {trigger ? (
          trigger({ Icon, label })
        ) : (
          <Button variant="ghost" size="icon" aria-label={label} title={label}>
            <Icon />
          </Button>
        )}
      </FilterMenu>
    </PageSkinContext>
  );
}
