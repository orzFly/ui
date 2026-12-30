import "#base/theme-editor.css";
import "#look/theme-editor.css";
import {
  type AnyCustomTheme,
  type ColorScheme,
  type CustomTerminalTheme,
  type CustomTheme,
  composeTerminalTheme,
  composeTheme,
  DEFAULT_VARIANT,
  isUiTheme,
  schemesOf,
  type TerminalTheme,
  type TerminalTokenName,
  type TerminalTokens,
  type Theme,
  type TokenName,
} from "@orz/themes";
import { type Dispatch, type ReactNode, useId, useRef, useState } from "react";
import { arrowAlong } from "../../lib/direction.ts";
import { isShortcut } from "../../lib/keyboard.ts";
import { partClass, slotOf } from "../../names/index.ts";
import { Button } from "../button.tsx";
import { FrameBar } from "../frame.tsx";
import { InfoPopover } from "../info-popover.tsx";
import { Input } from "../input.tsx";
import { Label } from "../label.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../select.tsx";
import { Switch } from "../switch.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../tabs.tsx";
import {
  type BasedSide,
  type BasedTerminal,
  canFollow,
  type DraftAction,
  fallbackBase,
  overrideCount,
  type SidePalette,
  sideMode,
  type TerminalBaseRef,
  type TerminalTarget,
  terminalMode,
  terminalOf,
  terminalOverrideCount,
} from "./draft.ts";
import { TokenList } from "./token-list.tsx";

export type EditorTab = ColorScheme | "terminal";

/** The Terminal tab's own state: "Same terminal for both sides" turned off, and which side it edits then. */
export interface TerminalView {
  split: boolean;
  side: ColorScheme;
}

/** A colour being dragged in a picker, not yet committed. */
export type PendingColour =
  | { kind: "ui"; scheme: ColorScheme; name: TokenName; value: string }
  | { kind: "terminal"; name: TerminalTokenName; value: string };

export interface ThemeFormProps {
  draft: CustomTheme;
  dispatch: Dispatch<DraftAction>;
  /** The draft composed against the base lists; null when no side resolves. */
  composed: Theme | null;
  /** The colours a side last showed, for detaching a side whose base is gone. */
  lastShown: (scheme: ColorScheme) => SidePalette | undefined;
  /** Base UI themes, custom ones excluded. */
  baseThemes: readonly Theme[];
  /** What a terminal can be based on: the terminal list, custom ones excluded. */
  palettes: readonly TerminalTheme[];
  /** Everything the draft composes against. */
  composeList: readonly TerminalTheme[];
  /** The committed UI pick's theme, the first choice of base for a side turned based. */
  committedTheme: string | undefined;
  nameError: string | null;
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  terminalView: TerminalView;
  onTerminalViewChange: (view: TerminalView) => void;
  /** Both sides exist, carry the same terminal, and the user has not split them. */
  shared: boolean;
  onPreview: (pending: PendingColour | null) => void;
}

const SCHEMES: readonly ColorScheme[] = ["light", "dark"];
const SCHEME_LABEL: Record<ColorScheme, string> = {
  light: "Light",
  dark: "Dark",
};
const AUTO_SCHEME = "auto";

const isBased = (side: CustomTheme[ColorScheme]): side is BasedSide =>
  side !== undefined && "base" in side;

/** `default` first, then the variants the palette for `scheme` defines. */
function paletteVariants(theme: TerminalTheme, scheme: ColorScheme) {
  const variants = theme[scheme]?.variants ?? {};
  return [
    { id: DEFAULT_VARIANT, label: "Default" },
    ...Object.entries(variants)
      .filter(([id]) => id !== DEFAULT_VARIANT)
      .map(([id, { label }]) => ({ id, label })),
  ];
}

const definesVariant = (
  theme: TerminalTheme,
  scheme: ColorScheme,
  variant: string | undefined,
) =>
  variant !== undefined &&
  Object.hasOwn(theme[scheme]?.variants ?? {}, variant);

/** The scheme a terminal base shows on `side` when it names none, as composition picks it. */
function ownScheme(palette: TerminalTheme, side: ColorScheme): ColorScheme {
  if (palette.light && palette.dark) return side;
  return palette.light ? "light" : "dark";
}

function terminalBase(
  theme: string,
  scheme: ColorScheme | undefined,
  variant: string | undefined,
): TerminalBaseRef {
  const base: TerminalBaseRef = { theme };
  if (scheme !== undefined) base.scheme = scheme;
  if (variant !== undefined && variant !== DEFAULT_VARIANT) {
    base.variant = variant;
  }
  return base;
}

const withCount = (label: string, count: number) =>
  count > 0 ? `${label} + ${count}` : label;

function sideSubtitle(
  draft: CustomTheme,
  scheme: ColorScheme,
  baseThemes: readonly Theme[],
): string {
  const side = draft[scheme];
  if (side === undefined) return "None";
  if (!isBased(side)) return "Fully custom";
  const label =
    baseThemes.find((t) => t.id === side.base.theme)?.label ?? side.base.theme;
  return withCount(label, overrideCount(draft, scheme));
}

function terminalSubtitle(
  draft: CustomTheme,
  composeList: readonly TerminalTheme[],
): string {
  const each = SCHEMES.filter((s) => draft[s] !== undefined).map((scheme) => {
    const terminal = draft[scheme]?.terminal;
    if (terminal === undefined) return "follows base";
    if (!("base" in terminal)) return "Fully custom";
    const label =
      composeList.find((t) => t.id === terminal.base.theme)?.label ??
      terminal.base.theme;
    return withCount(label, terminalOverrideCount(draft, scheme));
  });
  if (each.length === 0) return "None";
  return each.every((s) => s === each[0]) ? (each[0] as string) : "per side";
}

interface ModeOption<M extends string> {
  value: M;
  label: string;
  disabled?: boolean;
}

const STEPS: Record<string, number> = {
  on: 1,
  ArrowDown: 1,
  back: -1,
  ArrowUp: -1,
};

/**
 * A segmented radio group: one Tab stop, arrow keys move and select. Drawn as
 * a `SegmentedControl` is, its keys joined and the chosen one held down; a
 * radio group rather than one, as a form's choice.
 */
function ModeControl<M extends string>({
  label,
  info,
  value,
  options,
  onChange,
}: {
  label: string;
  /**
   * What the modes mean. Given, the label shows above the control and this
   * goes behind an (i) after it; an (i) beside the keys would take their room
   * and cut their words on a phone.
   */
  info?: ReactNode;
  value: M | null;
  options: ModeOption<M>[];
  onChange: (value: M) => void;
}) {
  const labelId = useId();
  const enabled = options.filter((o) => !o.disabled);
  const tabStop =
    enabled.find((o) => o.value === value)?.value ?? enabled[0]?.value;
  const group = (
    <div
      role="radiogroup"
      aria-label={info ? undefined : label}
      aria-labelledby={info ? labelId : undefined}
      data-slot={slotOf("theme-editor-mode")}
      className={partClass("theme-editor-mode")}
      onKeyDown={(event) => {
        if (isShortcut(event)) return;
        const step =
          STEPS[arrowAlong(event.key, event.currentTarget) ?? event.key];
        if (step === undefined || enabled.length === 0) return;
        event.preventDefault();
        const at = enabled.findIndex(
          (o) => o.value === (event.target as HTMLElement).dataset.value,
        );
        const next =
          enabled[(Math.max(at, 0) + step + enabled.length) % enabled.length];
        if (next === undefined) return;
        event.currentTarget
          .querySelector<HTMLElement>(`[data-value="${next.value}"]`)
          ?.focus();
        if (next.value !== value) onChange(next.value);
      }}
    >
      {options.map((option) => (
        // biome-ignore lint/a11y/useSemanticElements: a segmented control, not a list of native radios
        <button
          key={option.value}
          type="button"
          role="radio"
          data-slot={slotOf("theme-editor-mode-option")}
          data-value={option.value}
          aria-checked={option.value === value}
          tabIndex={option.value === tabStop ? 0 : -1}
          disabled={option.disabled}
          onClick={() => {
            if (option.value !== value) onChange(option.value);
          }}
          className={partClass("theme-editor-mode-option")}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
  if (!info) return group;
  return (
    <div
      data-slot={slotOf("theme-editor-field")}
      className={partClass("theme-editor-field")}
    >
      <div
        data-slot={slotOf("theme-editor-field-head")}
        className={partClass("theme-editor-field-head")}
      >
        <Label id={labelId} className={partClass("theme-editor-field-label")}>
          {label}
        </Label>
        <InfoPopover label={`About ${label.toLowerCase()}`}>{info}</InfoPopover>
      </div>
      {group}
    </div>
  );
}

function Field({
  label,
  info,
  children,
}: {
  label: string;
  /** What the field means, behind an (i) after its label. */
  info?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div
      data-slot={slotOf("theme-editor-field")}
      className={partClass("theme-editor-field")}
    >
      {/* On touch an (i) keeps the rest of its hit area above and below
          it, so its label's line is the touch spacing tall; the labels of
          the fields beside it take that height too, so their fields still
          line up (theme-editor.base.css). */}
      <div
        data-slot={slotOf("theme-editor-field-head")}
        className={partClass("theme-editor-field-head")}
      >
        <Label htmlFor={id} className={partClass("theme-editor-field-label")}>
          {label}
        </Label>
        {info && (
          <InfoPopover label={`About ${label.toLowerCase()}`}>
            {info}
          </InfoPopover>
        )}
      </div>
      {children(id)}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      data-slot={slotOf("theme-editor-notice")}
      className={partClass("theme-editor-notice")}
    >
      {children}
    </div>
  );
}

function NameField({
  draft,
  dispatch,
  nameError,
}: {
  draft: AnyCustomTheme;
  dispatch: Dispatch<DraftAction>;
  nameError: string | null;
}) {
  const nameId = useId();
  return (
    <div
      data-slot={slotOf("theme-editor-field")}
      className={partClass("theme-editor-field")}
    >
      <Label htmlFor={nameId} className={partClass("theme-editor-field-label")}>
        Name
      </Label>
      <Input
        id={nameId}
        value={draft.label}
        onChange={(event) =>
          dispatch({ type: "setLabel", label: event.target.value })
        }
        aria-invalid={nameError !== null || undefined}
        aria-describedby={nameError ? `${nameId}-error` : undefined}
        autoComplete="off"
      />
      {nameError && (
        <p
          id={`${nameId}-error`}
          data-slot={slotOf("theme-editor-error")}
          className={partClass("theme-editor-error")}
        >
          {nameError}
        </p>
      )}
    </div>
  );
}

/** Kept per tab, so a group the user opened stays open across tab switches. */
function useGroupProps() {
  const [openGroups, setOpenGroups] = useState<
    Record<string, Record<string, boolean>>
  >({});
  return (key: string): GroupProps => ({
    openGroups: openGroups[key] ?? {},
    onOpenGroupsChange: (next: Record<string, boolean>) =>
      setOpenGroups((all) => ({ ...all, [key]: next })),
  });
}

/** Name, the Light · Dark · Terminal tabs, and each tab's controls over the token list. */
export function ThemeForm(props: ThemeFormProps) {
  const {
    draft,
    dispatch,
    baseThemes,
    composeList,
    nameError,
    tab,
    onTabChange,
  } = props;
  const groupProps = useGroupProps();

  const tabs: { value: EditorTab; label: string; subtitle: string }[] = [
    ...SCHEMES.map((scheme) => ({
      value: scheme,
      label: SCHEME_LABEL[scheme],
      subtitle: sideSubtitle(draft, scheme, baseThemes),
    })),
    {
      value: "terminal",
      label: "Terminal",
      subtitle: terminalSubtitle(draft, composeList),
    },
  ];

  return (
    <div
      data-slot={slotOf("theme-editor-form")}
      className={partClass("theme-editor-form")}
    >
      <NameField draft={draft} dispatch={dispatch} nameError={nameError} />
      {/* Each side's palette is a panel of its own, the set framed with its
          strip, as any tabs and their panels are. */}
      <Tabs
        variant="framed"
        value={tab}
        onValueChange={(v) => onTabChange(v as EditorTab)}
      >
        <FrameBar aria-label="Palettes">
          <TabsList className={partClass("theme-editor-palettes")}>
            {tabs.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                // An even share of the strip, free to shrink, but on touch
                // no narrower than the touch spacing a tab keeps there
                // (theme-editor.css).
                className={partClass("theme-editor-palette-tab")}
              >
                {t.label}
                <span
                  data-slot={slotOf("theme-editor-palette-summary")}
                  className={partClass("theme-editor-palette-summary")}
                >
                  {t.subtitle}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </FrameBar>
        {SCHEMES.map((scheme) => (
          <TabsContent
            key={scheme}
            value={scheme}
            className={partClass("theme-editor-palette")}
          >
            <SideTab {...props} scheme={scheme} groups={groupProps(scheme)} />
          </TabsContent>
        ))}
        <TabsContent
          value="terminal"
          className={partClass("theme-editor-palette")}
        >
          <TerminalTab {...props} groupProps={groupProps} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

type GroupProps = {
  openGroups: Record<string, boolean>;
  onOpenGroupsChange: (next: Record<string, boolean>) => void;
};

function SideTab({
  draft,
  dispatch,
  composed,
  lastShown,
  baseThemes,
  composeList,
  committedTheme,
  onPreview,
  scheme,
  groups,
}: ThemeFormProps & { scheme: ColorScheme; groups: GroupProps }) {
  const mode = sideMode(draft, scheme);
  const side = draft[scheme];
  const shown = composed?.[scheme];
  const baseSelect = useRef<HTMLButtonElement>(null);

  const setMode = (next: "none" | "based" | "detached") => {
    if (next === "none") {
      dispatch({ type: "setSideMode", scheme, mode: "none" });
      return;
    }
    const base = fallbackBase(scheme, committedTheme, baseThemes);
    let resolved: SidePalette | undefined = shown ?? lastShown(scheme);
    if (resolved === undefined && base !== undefined) {
      // From None: the colours the side would show based on the fallback.
      resolved = composeTheme(
        { id: draft.id, label: "-", [scheme]: { base } },
        composeList,
      )?.[scheme];
    }
    dispatch({ type: "setSideMode", scheme, mode: next, base, resolved });
  };

  const bases = baseThemes.filter((t) => t[scheme] !== undefined);
  const based = isBased(side) ? side : undefined;
  const base = based && bases.find((t) => t.id === based.base.theme);
  const overrides = overrideCount(draft, scheme);
  const kept = lastShown(scheme);

  return (
    <>
      <ModeControl
        label={`${SCHEME_LABEL[scheme]} side`}
        value={mode}
        onChange={setMode}
        options={[
          { value: "none", label: "None" },
          { value: "based", label: "Based on a theme" },
          { value: "detached", label: "Fully custom" },
        ]}
      />
      {mode === "none" && (
        <p
          data-slot={slotOf("theme-editor-note")}
          className={partClass("theme-editor-note")}
        >
          This theme has no {scheme} palette. Choose a mode above to add one.
        </p>
      )}
      {based && (
        <>
          <div
            data-slot={slotOf("theme-editor-fields")}
            className={partClass("theme-editor-fields")}
          >
            <Field
              label="Base theme"
              info={
                base && (
                  <>
                    Colours you change override <em>{base.label}</em>; the rest
                    keep following it.
                  </>
                )
              }
            >
              {(id) => (
                <Select
                  value={base ? base.id : ""}
                  onValueChange={(theme) => {
                    const next = bases.find((t) => t.id === theme);
                    if (next === undefined) return;
                    const variant = based.base.variant;
                    dispatch({
                      type: "setBase",
                      scheme,
                      base: definesVariant(next, scheme, variant)
                        ? { theme, variant }
                        : { theme },
                    });
                  }}
                >
                  <SelectTrigger
                    id={id}
                    ref={baseSelect}
                    className={partClass("theme-editor-field-select")}
                  >
                    <SelectValue placeholder="Choose a theme" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {bases.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="Variant">
              {(id) => (
                <Select
                  value={based.base.variant ?? DEFAULT_VARIANT}
                  disabled={!base}
                  onValueChange={(variant) =>
                    dispatch({
                      type: "setVariant",
                      scheme,
                      variant:
                        variant === DEFAULT_VARIANT ? undefined : variant,
                    })
                  }
                >
                  <SelectTrigger
                    id={id}
                    className={partClass("theme-editor-field-select")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {(base
                      ? paletteVariants(base, scheme)
                      : [{ id: DEFAULT_VARIANT, label: "Default" }]
                    ).map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          </div>
          {base ? (
            <div
              data-slot={slotOf("theme-editor-end-actions")}
              className={partClass("theme-editor-end-actions")}
            >
              <Button
                type="button"
                variant="outline"
                disabled={overrides === 0}
                onClick={() => dispatch({ type: "resetAll", scheme })}
              >
                Reset all ({overrides})
              </Button>
            </div>
          ) : (
            <Notice>
              <p>
                Base <em>{based.base.theme}</em> is no longer available.
              </p>
              <div
                data-slot={slotOf("theme-editor-notice-actions")}
                className={partClass("theme-editor-notice-actions")}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => baseSelect.current?.focus()}
                >
                  Choose another
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={kept === undefined}
                  onClick={() =>
                    dispatch({
                      type: "setSideMode",
                      scheme,
                      mode: "detached",
                      resolved: kept,
                    })
                  }
                >
                  Keep as fully custom
                </Button>
              </div>
            </Notice>
          )}
        </>
      )}
      {shown && (
        <TokenList
          kind="ui"
          draft={draft}
          dispatch={dispatch}
          scheme={scheme}
          values={shown.tokens}
          onPreview={(name, value) =>
            onPreview(
              value === null ? null : { kind: "ui", scheme, name, value },
            )
          }
          {...groups}
        />
      )}
    </>
  );
}

function TerminalTab({
  draft,
  dispatch,
  composed,
  palettes,
  composeList,
  terminalView,
  onTerminalViewChange,
  shared,
  onPreview,
  groupProps,
}: ThemeFormProps & { groupProps: (key: string) => GroupProps }) {
  const sides = SCHEMES.filter((s) => draft[s] !== undefined);
  const switchId = useId();
  const [first] = sides;
  if (first === undefined) {
    return (
      <p
        data-slot={slotOf("theme-editor-note")}
        className={partClass("theme-editor-note")}
      >
        Add a light or a dark side first; each side carries its terminal
        colours.
      </p>
    );
  }
  const both = sides.length === 2;
  const target: TerminalTarget = shared
    ? "both"
    : both
      ? terminalView.side
      : first;
  // A shared terminal is equal on both sides, so the first one answers.
  const source: ColorScheme = target === "both" ? first : target;
  const mode = terminalMode(draft, source);
  const followable = canFollow(draft, target);
  const values = composed?.[source]?.terminal;

  const fallback = (): TerminalBaseRef | undefined => {
    const side = draft[source];
    if (isBased(side) && composeList.some((t) => t.id === side.base.theme)) {
      return terminalBase(side.base.theme, undefined, side.base.variant);
    }
    const palette = palettes.find((t) => t[source]) ?? palettes[0];
    return palette && { theme: palette.id };
  };

  return (
    <>
      {both && (
        <div
          data-slot={slotOf("theme-editor-share")}
          className={partClass("theme-editor-share")}
        >
          <Switch
            id={switchId}
            checked={shared}
            onCheckedChange={(on) => {
              onTerminalViewChange({ ...terminalView, split: !on });
              if (on) {
                dispatch({
                  type: "shareTerminal",
                  from: terminalView.side,
                  resolved: composed?.[terminalView.side]?.terminal,
                });
              }
            }}
          />
          <Label
            htmlFor={switchId}
            className={partClass("theme-editor-share-label")}
          >
            Same terminal for both sides
          </Label>
        </div>
      )}
      {both && !shared && (
        <ModeControl
          label="Terminal of"
          value={terminalView.side}
          onChange={(side) => onTerminalViewChange({ ...terminalView, side })}
          options={SCHEMES.map((s) => ({
            value: s,
            label: `${SCHEME_LABEL[s]} side`,
          }))}
        />
      )}
      <ModeControl
        label="Terminal colours"
        info={
          <>
            <strong>Follow the base</strong> shows the base theme's own terminal
            colours; a colour you change pins it on top of them.
          </>
        }
        value={mode}
        onChange={(next) =>
          dispatch({
            type: "setTerminalMode",
            target,
            mode: next,
            resolved: values,
            base: next === "based" ? fallback() : undefined,
          })
        }
        options={[
          { value: "follow", label: "Follow the base", disabled: !followable },
          { value: "based", label: "Based on a palette" },
          { value: "detached", label: "Fully custom" },
        ]}
      />
      {mode === "based" && (
        <TerminalBaseControls
          draft={draft}
          dispatch={dispatch}
          palettes={palettes}
          composeList={composeList}
          target={target}
          source={source}
        />
      )}
      {values && (
        <TokenList
          key={target}
          kind="terminal"
          draft={draft}
          dispatch={dispatch}
          target={target}
          values={values}
          onPreview={(name, value) =>
            onPreview(value === null ? null : { kind: "terminal", name, value })
          }
          {...groupProps(`terminal-${target}`)}
        />
      )}
    </>
  );
}

function TerminalBaseControls({
  draft,
  dispatch,
  palettes,
  composeList,
  target,
  source,
  kept,
}: {
  draft: AnyCustomTheme;
  dispatch: Dispatch<DraftAction>;
  palettes: readonly TerminalTheme[];
  composeList: readonly TerminalTheme[];
  target: TerminalTarget;
  source: ColorScheme;
  /** The colours a terminal theme's side last showed; offers to keep them when the palette is gone. */
  kept?: TerminalTokens | null;
}) {
  const paletteSelect = useRef<HTMLButtonElement>(null);
  const terminal = terminalOf(draft, source) as BasedTerminal;
  const { base } = terminal;
  const palette = composeList.find((t) => t.id === base.theme);
  const options =
    palette && !palettes.includes(palette) ? [...palettes, palette] : palettes;
  const groups = [
    { label: "Themes", themes: options.filter((t) => isUiTheme(t)) },
    {
      label: "Terminal-only themes",
      themes: options.filter((t) => !isUiTheme(t)),
    },
  ].filter((g) => g.themes.length > 0);
  const schemes = palette ? schemesOf(palette) : [];
  // The scheme whose variants are listed: the named one, else what the
  // edited side shows.
  const shownScheme = palette
    ? (base.scheme ?? ownScheme(palette, source))
    : source;
  const overrides = terminalOverrideCount(draft, source);

  const choosePalette = (id: string) => {
    const next = composeList.find((t) => t.id === id);
    if (next === undefined) return;
    const scheme =
      base.scheme !== undefined && next[base.scheme] ? base.scheme : undefined;
    const variantScheme = scheme ?? ownScheme(next, source);
    const variant = definesVariant(next, variantScheme, base.variant)
      ? base.variant
      : undefined;
    dispatch({
      type: "setTerminalBase",
      target,
      base: terminalBase(id, scheme, variant),
    });
  };

  const chooseScheme = (value: string) => {
    const scheme =
      value === AUTO_SCHEME || (target !== "both" && value === source)
        ? undefined
        : (value as ColorScheme);
    dispatch({
      type: "setTerminalBase",
      target,
      base: terminalBase(base.theme, scheme, base.variant),
    });
  };

  return (
    <>
      <div
        data-slot={slotOf("theme-editor-fields")}
        className={partClass("theme-editor-fields")}
      >
        <Field
          label="Palette"
          info={
            palette && (
              <>
                Colours you change override <em>{palette.label}</em>; the rest
                keep following it.
              </>
            )
          }
        >
          {(id) => (
            <Select
              value={palette ? palette.id : ""}
              onValueChange={choosePalette}
            >
              <SelectTrigger
                id={id}
                ref={paletteSelect}
                className={partClass("theme-editor-field-select")}
              >
                <SelectValue placeholder="Choose a palette" />
              </SelectTrigger>
              <SelectContent position="popper">
                {groups.map((g) => (
                  <SelectGroup key={g.label}>
                    <SelectLabel>{g.label}</SelectLabel>
                    {g.themes.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        {schemes.length > 1 && (
          <Field label="Scheme">
            {(id) => (
              <Select
                value={
                  base.scheme ?? (target === "both" ? AUTO_SCHEME : source)
                }
                onValueChange={chooseScheme}
              >
                <SelectTrigger
                  id={id}
                  className={partClass("theme-editor-field-select")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {target === "both" && (
                    <SelectItem value={AUTO_SCHEME}>Each side's own</SelectItem>
                  )}
                  {schemes.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SCHEME_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
        <Field label="Variant">
          {(id) => (
            <Select
              value={base.variant ?? DEFAULT_VARIANT}
              disabled={!palette}
              onValueChange={(variant) =>
                dispatch({
                  type: "setTerminalVariant",
                  target,
                  variant: variant === DEFAULT_VARIANT ? undefined : variant,
                })
              }
            >
              <SelectTrigger
                id={id}
                className={partClass("theme-editor-field-select")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {(palette
                  ? paletteVariants(palette, shownScheme)
                  : [{ id: DEFAULT_VARIANT, label: "Default" }]
                ).map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      </div>
      {palette ? (
        <div
          data-slot={slotOf("theme-editor-end-actions")}
          className={partClass("theme-editor-end-actions")}
        >
          <Button
            type="button"
            variant="outline"
            disabled={overrides === 0}
            onClick={() => dispatch({ type: "resetAllTerminal", target })}
          >
            Reset all ({overrides})
          </Button>
        </div>
      ) : (
        <Notice>
          {kept === undefined ? (
            <p>
              Palette <em>{base.theme}</em> is no longer available. Choose
              another.
            </p>
          ) : (
            <>
              <p>
                Base <em>{base.theme}</em> is no longer available.
              </p>
              <div
                data-slot={slotOf("theme-editor-notice-actions")}
                className={partClass("theme-editor-notice-actions")}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => paletteSelect.current?.focus()}
                >
                  Choose another
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={kept === null}
                  onClick={() =>
                    dispatch({
                      type: "setTerminalMode",
                      target,
                      mode: "detached",
                      resolved: kept ?? undefined,
                    })
                  }
                >
                  Keep as fully custom
                </Button>
              </div>
            </>
          )}
        </Notice>
      )}
    </>
  );
}

function terminalSideSubtitle(
  draft: CustomTerminalTheme,
  scheme: ColorScheme,
  composeList: readonly TerminalTheme[],
): string {
  const side = draft[scheme];
  if (side === undefined) return "None";
  if (!("base" in side)) return "Fully custom";
  const label =
    composeList.find((t) => t.id === side.base.theme)?.label ?? side.base.theme;
  return withCount(label, terminalOverrideCount(draft, scheme));
}

export interface TerminalThemeFormProps {
  draft: CustomTerminalTheme;
  dispatch: Dispatch<DraftAction>;
  /** The draft composed against the base lists; null when no side resolves. */
  composed: TerminalTheme | null;
  /** The colours a side last showed, for detaching a side whose palette is gone. */
  lastShown: (scheme: ColorScheme) => TerminalTokens | undefined;
  /** What a side can be based on: the terminal list, custom ones excluded. */
  palettes: readonly TerminalTheme[];
  /** Everything the draft composes against. */
  composeList: readonly TerminalTheme[];
  nameError: string | null;
  tab: ColorScheme;
  onTabChange: (tab: ColorScheme) => void;
  onPreview: (pending: PendingColour | null) => void;
}

/**
 * A terminal theme's form: Name, and Light · Dark tabs whose sides are
 * terminal palettes. No Terminal tab, no Follow the base (there is no UI
 * base), no Same terminal for both sides (one side serves both modes).
 */
export function TerminalThemeForm(props: TerminalThemeFormProps) {
  const { draft, dispatch, composeList, nameError, tab, onTabChange } = props;
  const groupProps = useGroupProps();
  return (
    <div
      data-slot={slotOf("theme-editor-form")}
      className={partClass("theme-editor-form")}
    >
      <NameField draft={draft} dispatch={dispatch} nameError={nameError} />
      <Tabs
        variant="framed"
        value={tab}
        onValueChange={(v) => onTabChange(v as ColorScheme)}
      >
        <FrameBar aria-label="Palettes">
          <TabsList className={partClass("theme-editor-palettes")}>
            {SCHEMES.map((scheme) => (
              <TabsTrigger
                key={scheme}
                value={scheme}
                // An even share of the strip, free to shrink, but on touch
                // no narrower than the touch spacing a tab keeps there
                // (theme-editor.css).
                className={partClass("theme-editor-palette-tab")}
              >
                {SCHEME_LABEL[scheme]}
                <span
                  data-slot={slotOf("theme-editor-palette-summary")}
                  className={partClass("theme-editor-palette-summary")}
                >
                  {terminalSideSubtitle(draft, scheme, composeList)}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </FrameBar>
        {SCHEMES.map((scheme) => (
          <TabsContent
            key={scheme}
            value={scheme}
            className={partClass("theme-editor-palette")}
          >
            <TerminalSideTab
              {...props}
              scheme={scheme}
              groups={groupProps(scheme)}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function TerminalSideTab({
  draft,
  dispatch,
  composed,
  lastShown,
  palettes,
  composeList,
  onPreview,
  scheme,
  groups,
}: TerminalThemeFormProps & { scheme: ColorScheme; groups: GroupProps }) {
  const mode = sideMode(draft, scheme);
  const values = draft[scheme] && composed?.[scheme]?.terminal;
  const other = scheme === "light" ? "dark" : "light";

  const setMode = (next: "none" | "based" | "detached") => {
    if (next === "none") {
      dispatch({ type: "setTerminalMode", target: scheme, mode: "none" });
      return;
    }
    const palette = palettes.find((t) => t[scheme]) ?? palettes[0];
    const base = palette && { theme: palette.id };
    let resolved = values || lastShown(scheme);
    if (resolved === undefined && base !== undefined) {
      // From None: the colours the side would show based on the fallback.
      resolved = composeTerminalTheme(
        { id: draft.id, kind: "terminal", label: "-", [scheme]: { base } },
        composeList,
      )?.[scheme]?.terminal;
    }
    dispatch({
      type: "setTerminalMode",
      target: scheme,
      mode: next,
      base,
      resolved,
    });
  };

  return (
    <>
      <ModeControl
        label={`${SCHEME_LABEL[scheme]} side`}
        value={mode}
        onChange={setMode}
        options={[
          { value: "none", label: "None" },
          { value: "based", label: "Based on a palette" },
          { value: "detached", label: "Fully custom" },
        ]}
      />
      {mode === "none" && (
        <p
          data-slot={slotOf("theme-editor-note")}
          className={partClass("theme-editor-note")}
        >
          This theme has no {scheme} palette.{" "}
          {draft[other]
            ? `The ${other} side serves both modes; choose a mode above to add a ${scheme} one.`
            : "Choose a mode above to add one."}
        </p>
      )}
      {mode === "based" && (
        <TerminalBaseControls
          draft={draft}
          dispatch={dispatch}
          palettes={palettes}
          composeList={composeList}
          target={scheme}
          source={scheme}
          kept={lastShown(scheme) ?? null}
        />
      )}
      {values && (
        <TokenList
          kind="terminal"
          draft={draft}
          dispatch={dispatch}
          target={scheme}
          values={values}
          onPreview={(name, value) =>
            onPreview(value === null ? null : { kind: "terminal", name, value })
          }
          {...groups}
        />
      )}
    </>
  );
}
