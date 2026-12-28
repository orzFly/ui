import {
  ember,
  glacier,
  Header,
  PageSample,
  sampleCustomThemes,
  TerminalPane,
} from "@orz/fixtures/themes.tsx";
import { builtinThemes, type CustomTheme } from "@orz/themes";
import { ThemeEditor } from "@orz/ui/components/theme-editor";
import {
  ThemeMenu,
  ThemeSwatch as ThemeSwatchView,
} from "@orz/ui/components/theme-menu";
import type { ThemePref } from "@orz/ui/theme";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, waitFor, within } from "storybook/test";
import { withOwnStore } from "./decorators.tsx";

/** The story in a page header over a sample page, with a terminal pane if asked. */
function menuPage(terminal: boolean): Decorator {
  return (Story) => (
    <div className="grid max-w-2xl gap-4">
      <Header>
        <Story />
      </Header>
      <PageSample />
      {terminal && <TerminalPane />}
    </div>
  );
}

/**
 * Picks a theme for one slot of the store: filter, Auto / Light / Dark with
 * Use AMOLED behind the ▾, and each theme's variants under it once its ▾
 * opens them, the picked theme's open already. Resting the pointer on a row,
 * or on its ☀ or ☾, previews it on the page.
 */
const meta = {
  title: "ui/ThemeMenu",
  component: ThemeMenu,
  argTypes: {
    slot: { control: "inline-radio", options: ["ui", "terminal"] },
    trigger: { control: false },
  },
  parameters: {
    guidelines: "/guidelines/foundations/theming/",
    // Each story but Playground paints the page from a store of its own; in
    // one docs page they would repaint each other.
    docs: { story: { inline: false, iframeHeight: 520 } },
  },
} satisfies Meta<typeof ThemeMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Drives the toolbar's store, so a pick here changes the whole preview. */
export const Playground: Story = {};

/**
 * Both slots: the UI picker in the header, and a terminal pane with a picker
 * of its own. "Same as UI" follows the page, previews included.
 */
export const UiAndTerminal: Story = {
  parameters: { layout: "padded" },
  decorators: [
    menuPage(true),
    withOwnStore({
      storageKey: "orz-storybook-theme-menu-slots",
      themes: builtinThemes,
      terminalThemes: [...builtinThemes, ember, glacier],
    }),
  ],
};

/**
 * Custom themes lead the list. "Custom themes…" opens the editor on a new
 * theme, and a row's ✎ opens it on that theme; Driftwood's base is
 * missing, so it is only reachable from the editor's own list.
 */
export const CustomThemes: Story = {
  parameters: { layout: "padded" },
  args: { onCustomize: fn() },
  decorators: [
    menuPage(false),
    withOwnStore(
      {
        storageKey: "orz-storybook-theme-menu-custom",
        themes: builtinThemes,
        persistCustomThemes: false,
      },
      (s) => s.setCustomThemes(sampleCustomThemes),
    ),
  ],
  render: function Render(args) {
    const [editing, setEditing] = useState<{ id?: string } | null>(null);
    return (
      <>
        <ThemeMenu
          {...args}
          onCustomize={(id, slot) => {
            args.onCustomize?.(id, slot);
            setEditing({ id });
          }}
        />
        <ThemeEditor
          open={editing !== null}
          themeId={editing?.id}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        />
      </>
    );
  },
};

const SWATCH_THEMES = ["default", "dracula", "nord"];

/**
 * A theme as the menu draws it, for an app to draw one the same way
 * elsewhere (a `QueryBox`'s theme values, say): a slice for each scheme the
 * theme paints, light and dark, on its background with a dot of its primary.
 * Dracula and Nord have no light palette, so theirs are whole. A screen reader
 * skips it; the name beside it says which theme it is.
 */
export const ThemeSwatch: Story = {
  parameters: {
    docs: {
      story: { inline: true },
      source: {
        code: `import { ThemeSwatch } from "@orz/ui/components/theme-menu";

<span className="flex items-center gap-2">
  <ThemeSwatch theme={theme} />
  {theme.label}
</span>`,
        language: "tsx",
      },
    },
  },
  render: () => (
    <div className="flex flex-wrap gap-4 text-ui">
      {builtinThemes
        .filter((theme) => SWATCH_THEMES.includes(theme.id))
        .map((theme) => (
          <span key={theme.id} className="flex items-center gap-2">
            <ThemeSwatchView theme={theme} />
            {theme.label}
          </span>
        ))}
    </div>
  ),
};

/**
 * A store of the story's own with both slots, wearing `pref` with `customs`
 * in it. The toolbar's light and dark never reach it, so a matrix story's
 * mode is its pref's.
 */
function withPref(
  name: string,
  pref: ThemePref,
  customs: readonly CustomTheme[] = [],
): Decorator {
  return withOwnStore(
    {
      storageKey: `orz-storybook-theme-menu-matrix-${name}`,
      themes: builtinThemes,
      terminalThemes: [...builtinThemes, ember, glacier],
      persistPref: false,
      persistCustomThemes: false,
    },
    (store) => {
      store.setCustomThemes(customs);
      store.setPref(pref);
    },
  );
}

type PlayContext = Parameters<NonNullable<Story["play"]>>[0];

/**
 * Opens the story's menu from its trigger, named `label`, as a click does, and
 * waits for its list. The highlight rests on the committed row, which
 * previews nothing.
 */
async function openMenu(
  { canvas, canvasElement, userEvent }: PlayContext,
  label = "Theme",
) {
  await userEvent.click(await canvas.findByRole("button", { name: label }));
  const body = within(canvasElement.ownerDocument.body);
  const menu = await body.findByRole("dialog", {
    name: label === "Theme" ? "Themes" : "Terminal themes",
  });
  // Not by its own name: it has none while it holds the focus, as on touch.
  await within(menu).findByRole("tree");
  return body;
}

/**
 * Waits for the page to show `theme`: a highlight the keys or a query moved
 * previews its row 80 ms on.
 */
const shows = ({ canvasElement }: PlayContext, theme: string) =>
  waitFor(() =>
    expect(canvasElement.ownerDocument.documentElement.dataset.theme).toBe(
      theme,
    ),
  );

/**
 * Custom themes leading the list, Paper & Ink picked dark in AMOLED: the ✎ up
 * on its highlighted row and down on Harbor's, the moons filled and the
 * AMOLED segment held, the ☀ of each dark-only theme faded beside a swatch
 * of one slice, and Custom themes… last.
 */
export const MatrixCustom: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "padded" },
  args: { onCustomize: fn() },
  decorators: [
    menuPage(false),
    withPref(
      "custom",
      { ui: { theme: "custom-paper-ink", mode: "dark", amoled: true } },
      sampleCustomThemes,
    ),
  ],
  play: async (context) => {
    await openMenu(context);
  },
};

/**
 * The picked theme's variants open in place under it, in light, its ▾
 * turned: the picked variant selected and highlighted, the dark-only ones
 * with their ☀ faded, each with a swatch of its own palettes.
 */
export const MatrixVariants: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "padded" },
  decorators: [
    menuPage(false),
    withPref("variants", { ui: { theme: "catppuccin", mode: "light" } }),
  ],
  play: async (context) => {
    await openMenu(context);
  },
};

/**
 * A theme with one side picked, so Auto and Light are off with a title
 * saying why; the keys have moved the highlight one row on, which previews
 * that row, leaving the picked one selected and unlit.
 */
export const MatrixOneSide: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "padded" },
  decorators: [
    menuPage(false),
    withPref("one-side", { ui: { theme: "dracula", mode: "dark" } }),
  ],
  play: async (context) => {
    const body = await openMenu(context);
    (await body.findByRole("combobox", { name: "Filter themes" })).focus();
    await context.userEvent.keyboard("{ArrowDown}");
    await shows(context, "nord");
  },
};

/**
 * The terminal slot following a light UI: Same as UI lit, with its terminal
 * swatch and the UI theme's name after it, every segment and the ▾ off, and
 * the terminal-only themes in a group of their own, one with its ☾ faded.
 */
export const MatrixTerminal: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "padded" },
  args: { slot: "terminal" },
  decorators: [
    menuPage(false),
    withPref("terminal", { ui: { theme: "github", mode: "light" } }),
  ],
  play: async (context) => {
    await openMenu(context, "Terminal theme");
  },
};

/**
 * A query, in dark, that finds a theme by its palette's name, shown after the
 * theme's, and a variant whose theme it misses, as a row of its own after
 * its theme's name, each hit marked. The first hit is highlighted and
 * previewed.
 */
export const MatrixFiltered: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "padded" },
  decorators: [
    menuPage(false),
    withPref("filtered", { ui: { theme: "nord", mode: "dark" } }),
  ],
  play: async (context) => {
    const body = await openMenu(context);
    (await body.findByRole("combobox", { name: "Filter themes" })).focus();
    await context.userEvent.keyboard("cha");
    // The testing library drops the spaces round a name's pieces, which a browser keeps.
    await body.findByRole("treeitem", { name: /^Prohibitorum ?› ?Matcha$/ });
    await shows(context, "catppuccin");
  },
};

/** A query that finds nothing, in light, its message in the list's place. */
export const MatrixEmpty: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "padded" },
  decorators: [
    menuPage(false),
    withPref("empty", { ui: { theme: "github", mode: "light" } }),
  ],
  play: async (context) => {
    const body = await openMenu(context);
    (await body.findByRole("combobox", { name: "Filter themes" })).focus();
    await context.userEvent.keyboard("zzz");
    await body.findByText('No themes match "zzz"');
    // "z" alone finds Solarized; the empty list takes back any preview of it.
    await shows(context, "github");
  },
};

/**
 * The mode run's ▾ opened from the keys under Use AMOLED, in light: the ▾
 * held, Use AMOLED checked and highlighted, the AMOLED segment unpressed and
 * the moons filled.
 */
export const MatrixAmoledOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "padded" },
  args: { onCustomize: fn() },
  decorators: [
    menuPage(false),
    withPref(
      "amoled",
      { ui: { theme: "custom-paper-ink", mode: "light", amoled: true } },
      sampleCustomThemes,
    ),
  ],
  play: async (context) => {
    const body = await openMenu(context);
    (await body.findByRole("button", { name: "Mode options" })).focus();
    await context.userEvent.keyboard("{Enter}");
    await body.findByRole("menuitemcheckbox", { name: "Use AMOLED" });
  },
};

/**
 * On a phone, in dark, a sheet from the bottom edge: the mode run in its
 * header, rows the touch size tall, and the ✎ on every custom row, with
 * nothing to hover.
 */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { layout: "padded" },
  args: { onCustomize: fn() },
  decorators: [
    menuPage(false),
    withPref(
      "phone",
      { ui: { theme: "custom-paper-ink", mode: "dark" } },
      sampleCustomThemes,
    ),
  ],
  play: async (context) => {
    await openMenu(context);
  },
};
