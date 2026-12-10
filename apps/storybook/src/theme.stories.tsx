import { Header, OwnRoot, PageSample } from "@orz/fixtures/themes.tsx";
import {
  builtinThemes,
  type ColorScheme,
  defaultStyle,
  github,
  type Style,
  schemesOf,
  type Theme,
  TOKEN_NAMES,
  variantsOf,
  vs,
} from "@orz/themes";
import { Frame } from "@orz/ui/components/frame";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { Pane } from "@orz/ui/components/pane";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { ThemeMenu } from "@orz/ui/components/theme-menu";
import {
  createThemeStore,
  type ThemePref,
  ThemeProvider as ThemeProviderView,
  type ThemeStore,
  useStyle,
  useTerminalTheme,
  useTheme,
  useThemeSlots,
} from "@orz/ui/theme";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const USE_THEME = `import { useTheme } from "@orz/ui/theme";

const { theme, colorScheme, variant, pick, pref, themes, setPref, preview } = useTheme();
// theme.label, colorScheme ("light" | "dark"), variant, pick (mode and variant as picked): what is shown,
// a preview included; pref is the committed pick
setPref({ ...pref, ui: { theme: "dracula", mode: "dark" } });`;

const THEME_PROVIDER = `import { builtinThemes } from "@orz/themes";
import { ThemeMenu } from "@orz/ui/components/theme-menu";
import { createThemeStore, ThemeProvider } from "@orz/ui/theme";

// Once, at module load: the store paints <html> (or \`root\`) as soon as it exists.
const store = createThemeStore({ storageKey: "app-theme", themes: builtinThemes, terminalThemes: builtinThemes });

export function App() {
  return <ThemeProvider store={store}><ThemeMenu />…</ThemeProvider>;
}`;

const USE_THEME_SLOTS = `import { useThemeSlots } from "@orz/ui/theme";

const { ui, terminal } = useThemeSlots();
// createThemeStore({ themes }) → { ui: true, terminal: false }
// createThemeStore({ terminalThemes }) → { ui: false, terminal: true }
// outside any ThemeProvider → { ui: true, terminal: false }`;

const USE_STYLE = `import { builtinThemes, defaultStyle, type Style } from "@orz/themes";
import { createThemeStore, useStyle } from "@orz/ui/theme";
import "./compact.css"; // [data-style="compact"] { … }

// Offer only the styles whose stylesheets the app imports; the default style needs none.
const compact: Style = { id: "compact", label: "Compact" };
const store = createThemeStore({
  storageKey: "app-theme",
  themes: [...builtinThemes, ...compactThemes], // a theme lists its styles in \`styles\`
  styles: [defaultStyle, compact],
  defaultStyle: "default",
});
// Back to the theme last picked under compact, or compact's first theme.
store.setStyle("compact");

const { style, committed, styles, setStyle } = useStyle();
// style: what is shown, a hovered one included; committed: the pick`;

/** Pick a theme from the toolbar, or click a swatch below; this page follows it. */
const meta = {
  title: "ui/Foundations/Theme",
  parameters: {
    guidelines: "/guidelines/foundations/theming/",
    layout: "padded",
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function Swatch({ surface, accent }: { surface: string; accent: string }) {
  return (
    <span
      aria-hidden
      className="inline-flex size-6 shrink-0 overflow-hidden rounded-full border"
    >
      <span className="w-1/2" style={{ backgroundColor: surface }} />
      <span className="w-1/2" style={{ backgroundColor: accent }} />
    </span>
  );
}

export const Usage: Story = {
  parameters: { docs: { source: { code: USE_THEME, language: "tsx" } } },
  render: function Render() {
    const { pref, themes, theme, colorScheme, variant, setPref } = useTheme();
    const terminal = useTerminalTheme();
    const ui = pref.ui;
    return (
      <div className="grid gap-8">
        <section className="grid gap-3">
          <GroupHeading asChild>
            <h2>
              Active: {theme.label} ({colorScheme}
              {variant !== "default" ? `, ${variant}` : ""}
              {ui?.mode === "system" ? ", following the system" : ""}) ·
              terminal:{" "}
              {terminal.following
                ? "following"
                : `${terminal.theme.label} (${terminal.colorScheme})`}
            </h2>
          </GroupHeading>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
            {TOKEN_NAMES.map((token) => (
              <Frame key={token} className="flex items-center gap-2 p-1.5">
                <span
                  aria-hidden
                  className="size-8 shrink-0 rounded-sm border"
                  style={{ backgroundColor: `var(--${token})` }}
                />
                <code className="text-ui-sm">--{token}</code>
              </Frame>
            ))}
          </div>
        </section>
        <section className="grid gap-3">
          <GroupHeading asChild>
            <h2>All themes</h2>
          </GroupHeading>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2">
            {themes.map((t) => (
              <Frame key={t.id} className="grid content-start gap-2 p-2">
                <span className="grid">
                  <span className="text-ui">{t.label}</span>
                  <code className="text-muted-foreground text-ui-sm">
                    {t.id}
                  </code>
                </span>
                <SegmentedControl
                  aria-label={t.label}
                  value={ui?.theme === t.id ? `${colorScheme}:${variant}` : ""}
                  onValueChange={(key) => {
                    const [scheme, v] = key.split(":");
                    setPref({
                      ...pref,
                      ui: {
                        theme: t.id,
                        mode: scheme as ColorScheme,
                        ...(v === "default" ? {} : { variant: v }),
                      },
                    });
                  }}
                  className="flex flex-wrap"
                >
                  {schemesOf(t).flatMap((scheme: ColorScheme) =>
                    variantsOf(t)
                      .filter(
                        (v) =>
                          v.id === "default" ||
                          t[scheme]?.variants?.[v.id] !== undefined,
                      )
                      .map((v) => {
                        const palette = t[scheme];
                        const tokens = {
                          ...palette?.tokens,
                          ...(v.id === "default"
                            ? {}
                            : palette?.variants?.[v.id]?.tokens),
                        };
                        const name = `${palette?.label ?? scheme}${v.id === "default" ? "" : ` ${v.label}`}`;
                        return (
                          <SegmentedControlItem
                            key={`${scheme}:${v.id}`}
                            value={`${scheme}:${v.id}`}
                            title={`${t.label} ${name}`}
                          >
                            <Swatch
                              surface={tokens.background ?? ""}
                              accent={tokens.primary ?? ""}
                            />
                            {name}
                          </SegmentedControlItem>
                        );
                      }),
                  )}
                </SegmentedControl>
              </Frame>
            ))}
          </div>
        </section>
      </div>
    );
  },
};

/**
 * Every story here already sits under the toolbar's `ThemeProvider`
 * (`preview.tsx`); this one nests a provider over a store of its own, and the
 * nearest provider wins. `root` scopes the store's painting to a wrapper:
 * inside it the store's theme and style hold whatever the toolbar picks, a
 * menu opened there included.
 */
export const ThemeProvider: Story = {
  parameters: { docs: { source: { code: THEME_PROVIDER, language: "tsx" } } },
  render: function Render() {
    const ref = useRef<HTMLDivElement>(null);
    const [store, setStore] = useState<ThemeStore | null>(null);
    // A layout effect, so the box's first paint is already in its theme.
    useLayoutEffect(() => {
      // Storybook's jsxDecorator also calls this render as a plain function
      // and discards what it returns, so that copy's ref never attaches; a
      // store with no root would paint the whole page.
      const root = ref.current;
      if (!root) return;
      const own = createThemeStore({
        storageKey: "orz-storybook-theme-provider",
        persistPref: false,
        persistCustomThemes: false,
        root,
        themes: builtinThemes,
      });
      own.setPref({ ui: { theme: "dracula", mode: "dark" } });
      setStore(own);
      return () => own.dispose();
    }, []);
    return (
      // The wrapper is the root: a part's own look on it would answer to the
      // page around it, so the frame is drawn inside.
      <div ref={ref} className="rounded-frame">
        {store && (
          <ThemeProviderView store={store}>
            <Frame inset asChild>
              <Pane purpose="app" className="grid gap-4 p-4">
                <Header>
                  <ThemeMenu />
                </Header>
                <PageSample />
              </Pane>
            </Frame>
          </ThemeProviderView>
        )}
      </div>
    );
  },
};

/** A second style for the store below; no stylesheet here draws it. */
const bevel: Style = { id: "bevel", label: "Bevel" };
const bevelThemes: Theme[] = [vs, github].map((theme) => ({
  ...theme,
  id: `bevel-${theme.id}`,
  label: `Bevel ${theme.label}`,
  styles: ["bevel"],
}));

/** Reads `useStyle()` where it is rendered, as definition-list rows. */
function StyleReadout() {
  const { style, committed, styles } = useStyle();
  return (
    <dl className="grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1 text-ui">
      <dt>style</dt>
      <dd>
        <code>{style}</code>
      </dd>
      <dt>committed</dt>
      <dd>
        <code>{committed}</code>
      </dd>
      <dt>styles</dt>
      <dd>
        <code>{styles.map((s) => s.id).join(", ")}</code>
      </dd>
    </dl>
  );
}

/**
 * The style the UI is drawn in, beside the theme. With more than one style
 * offered, `ThemeMenu` shows a Style row; hovering a style previews it, and
 * the list holds that style's themes once it is picked.
 */
export const UseStyle: Story = {
  name: "useStyle",
  parameters: { docs: { source: { code: USE_STYLE, language: "tsx" } } },
  render: function Render() {
    const ref = useRef<HTMLDivElement>(null);
    const [store, setStore] = useState<ThemeStore | null>(null);
    useLayoutEffect(() => {
      // See ThemeProvider above: the discarded copy has no root to paint.
      const root = ref.current;
      if (!root) return;
      const own = createThemeStore({
        storageKey: "orz-storybook-use-style",
        persistPref: false,
        persistCustomThemes: false,
        root,
        themes: [...builtinThemes, ...bevelThemes],
        styles: [defaultStyle, bevel],
      });
      setStore(own);
      return () => own.dispose();
    }, []);
    return (
      // See ThemeProvider above: the frame is drawn inside the root.
      <div ref={ref} className="rounded-frame">
        {store && (
          <ThemeProviderView store={store}>
            <Frame inset asChild>
              <Pane purpose="app" className="grid gap-4 p-4">
                <Header>
                  <ThemeMenu />
                </Header>
                <StyleReadout />
              </Pane>
            </Frame>
          </ThemeProviderView>
        )}
      </div>
    );
  },
};

/** Reads `useThemeSlots()` where it is rendered, as a definition-list row. */
function Slots({ label }: { label: string }) {
  const s = useThemeSlots();
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <code>{JSON.stringify(s)}</code>
      </dd>
    </>
  );
}

/** Which slots the nearest store has, so a component can hide what it lacks. */
export const UseThemeSlots: Story = {
  name: "useThemeSlots",
  parameters: {
    docs: { source: { code: USE_THEME_SLOTS, language: "tsx" } },
  },
  render: function Render() {
    // Detached roots: neither store paints anything visible.
    const [stores] = useState(() => ({
      ui: createThemeStore({
        storageKey: "orz-storybook-slots-ui",
        persistPref: false,
        persistCustomThemes: false,
        root: document.createElement("div"),
        themes: builtinThemes,
      }),
      terminal: createThemeStore({
        storageKey: "orz-storybook-slots-terminal",
        persistPref: false,
        persistCustomThemes: false,
        root: document.createElement("div"),
        terminalThemes: builtinThemes,
      }),
    }));
    useEffect(
      () => () => {
        stores.ui.dispose();
        stores.terminal.dispose();
      },
      [stores],
    );
    return (
      <dl className="grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1 text-ui">
        <Slots label="The toolbar's store" />
        <ThemeProviderView store={stores.ui}>
          <Slots label="createThemeStore({ themes })" />
        </ThemeProviderView>
        <ThemeProviderView store={stores.terminal}>
          <Slots label="createThemeStore({ terminalThemes })" />
        </ThemeProviderView>
      </dl>
    );
  },
};

const OWN_ROOTS = `import { createThemeStore, ThemeProvider } from "@orz/ui/theme";

// One store per window, each on a wrapper of its own.
const store = createThemeStore({ storageKey: "tour-window", persistPref: false, root: wrapper, themes, styles });
store.setPref({ ui: { theme: "windows-standard", mode: "light" }, style: "raymond" });
<ThemeProvider store={store}>…</ThemeProvider>`;

/** The windows below, each in its own look; the second holds one more. */
const WINDOWS: { pref: ThemePref; inner?: ThemePref }[] = [
  { pref: { ui: { theme: "default", mode: "light" }, style: "default" } },
  {
    pref: { ui: { theme: "default", mode: "dark" }, style: "default" },
    inner: {
      ui: { theme: "windows-standard", mode: "light" },
      style: "raymond",
    },
  },
  {
    pref: {
      ui: { theme: "windows-standard", mode: "light" },
      style: "raymond",
    },
  },
];

/**
 * Windows with stores of their own under whatever the toolbar picks, one nested in another: each
 * draws in its own theme and style, a menu opened in it included. Pick dark or raymond in the
 * toolbar to see the page's look stop at each window's edge.
 */
export const OwnRoots: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { source: { code: OWN_ROOTS, language: "tsx" } } },
  render: () => (
    <div className="grid items-start gap-4 md:grid-cols-3">
      {WINDOWS.map(({ pref, inner }) => (
        <OwnRoot
          key={JSON.stringify(pref)}
          pref={pref}
          className="rounded-frame"
        >
          <Frame inset asChild>
            <Pane purpose="app" className="grid gap-4 p-4">
              <Header>
                <ThemeMenu />
              </Header>
              <PageSample />
              {inner && (
                <OwnRoot pref={inner} className="rounded-frame">
                  <Frame inset asChild>
                    <Pane purpose="app" className="grid gap-4 p-4">
                      <Header>
                        <ThemeMenu />
                      </Header>
                      <PageSample />
                    </Pane>
                  </Frame>
                </OwnRoot>
              )}
            </Pane>
          </Frame>
        </OwnRoot>
      ))}
    </div>
  ),
};
