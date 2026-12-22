import {
  ember,
  glacier,
  Header,
  PageSample,
  sampleCustomThemes,
  sampleTerminalThemes,
  TerminalPane,
} from "@orz/fixtures/themes.tsx";
import { builtinThemes, type CustomTheme } from "@orz/themes";
import { Button } from "@orz/ui/components/button";
import {
  type CustomThemeKind,
  ThemeEditor,
} from "@orz/ui/components/theme-editor";
import { ThemeMenu } from "@orz/ui/components/theme-menu";
import { PortalContainerContext } from "@orz/ui/lib/portal-container";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { PaletteIcon } from "lucide-react";
import { useState } from "react";
import { fireEvent, fn, within } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withOwnStore } from "./decorators.tsx";

/** A page with both menus and a button, each opening the editor through the args. */
const editorPage: Decorator = (Story, context) => {
  const updateArgs = argsUpdater(context);
  const customize = (themeId: string | undefined, kind: "ui" | "terminal") =>
    updateArgs({ open: true, themeId, kind });
  return (
    <div className="grid max-w-2xl gap-4">
      <Header>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            updateArgs({ open: true, themeId: undefined, kind: undefined })
          }
        >
          <PaletteIcon />
          Custom themes
        </Button>
        <ThemeMenu onCustomize={customize} />
      </Header>
      <PageSample />
      <TerminalPane onCustomize={customize} />
      <Story />
    </div>
  );
};

/** The same page with a terminal pane alone, for a store with no UI slot. */
const terminalPage: Decorator = (Story, context) => {
  const updateArgs = argsUpdater(context);
  const customize = (themeId: string | undefined, kind: "ui" | "terminal") =>
    updateArgs({ open: true, themeId, kind });
  return (
    <div className="grid max-w-2xl gap-4">
      <TerminalPane onCustomize={customize} />
      <Story />
    </div>
  );
};

/**
 * Both slots, seeded with custom themes of both kinds that are not
 * persisted, so a reload starts over; the pick is kept under a storage key
 * of the story's own. Each menu opens the editor on its own slot's kind.
 */
const BOTH = {
  storageKey: "orz-storybook-theme-editor",
  themes: builtinThemes,
  terminalThemes: [...builtinThemes, ember, glacier],
  persistCustomThemes: false,
};
// The page inside the store, so its menus read the story's own store.
const bothSlots = [
  editorPage,
  withOwnStore(BOTH, (s) =>
    s.setCustomThemes([...sampleCustomThemes, ...sampleTerminalThemes]),
  ),
];

/**
 * Edits the store's custom themes in a panel docked to the right, while the
 * page previews the draft. Save adds the theme to `ThemeMenu`'s Custom group
 * and picks it; Import… and Export carry themes between apps as JSON. A store
 * with a terminal slot also edits terminal themes, made of terminal colours
 * alone.
 */
const meta = {
  title: "ui/ThemeEditor",
  component: ThemeEditor,
  args: { open: false, onOpenChange: fn() },
  argTypes: {
    open: { control: "boolean" },
    themeId: { control: "text" },
    kind: { control: "inline-radio", options: ["ui", "terminal"] },
  },
  parameters: {
    guidelines: "/guidelines/foundations/theming/",
    layout: "padded",
    // Each story paints the page from a store of its own; in one docs page
    // they would repaint each other.
    docs: { story: { inline: false, iframeHeight: 720 } },
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <ThemeEditor
        {...args}
        onOpenChange={(open) => {
          args.onOpenChange(open);
          if (!open)
            updateArgs({ open: false, themeId: undefined, kind: undefined });
        }}
      />
    );
  },
} satisfies Meta<typeof ThemeEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Closed until "Custom themes" or a `ThemeMenu`'s "Custom themes…" and edit
 * buttons open it.
 */
export const Playground: Story = {
  decorators: bothSlots,
};

/** Open on Paper & Ink: Solarized and Dracula AMOLED with a few overrides. */
export const EditingTheme: Story = {
  args: { open: true, themeId: "custom-paper-ink" },
  decorators: bothSlots,
};

/**
 * Open on Driftwood, whose base this app does not have: the store keeps it
 * out of the menus, and the editor offers to repair it.
 */
export const MissingBase: Story = {
  args: { open: true, themeId: "custom-driftwood" },
  decorators: bothSlots,
};

/**
 * Both slots, opened as the terminal menu's "Custom themes…" opens it: a new
 * terminal theme copied from what the terminal shows. The list groups the
 * two kinds, and + New asks which one to make.
 */
export const BothSlots: Story = {
  args: { open: true, kind: "terminal" },
  decorators: bothSlots,
};

/**
 * A store with a terminal slot only: the editor makes terminal themes, each
 * side None, based on a palette, or fully custom. Ember dusk is based on
 * Ember with two colours changed; Moss is fully custom.
 */
export const TerminalOnly: Story = {
  decorators: [
    terminalPage,
    withOwnStore(
      {
        storageKey: "orz-storybook-theme-editor-terminal",
        terminalThemes: [...builtinThemes, ember, glacier],
        persistCustomThemes: false,
      },
      (s) => s.setCustomThemes(sampleTerminalThemes),
    ),
  ],
};

/**
 * A UI theme of the matrices' own: one side based on Default, with colours of its own in a pair,
 * a single row and both strips, and muted text too faint for its ground.
 */
const FOG: CustomTheme = {
  id: "custom-fog",
  label: "Fog",
  light: {
    base: { theme: "default" },
    tokens: {
      "muted-foreground": "oklch(0.72 0.02 250)",
      warning: "oklch(0.7 0.15 70)",
      "chart-2": "oklch(0.62 0.14 165)",
      "tag-red": "oklch(0.6 0.19 25)",
    },
  },
};

// Both slots and every sample theme, under a storage key of the matrices' own, so a pick saved
// in another story never changes what a new theme copies here.
const matrixStore = [
  withOwnStore(
    { ...BOTH, storageKey: "orz-storybook-theme-editor-matrix" },
    (s) =>
      s.setCustomThemes([...sampleCustomThemes, FOG, ...sampleTerminalThemes]),
  ),
];

/** An editor in a matrix: its box's name, which the play finds it by, and what it opens on. */
interface Opened {
  label: string;
  themeId?: string;
  kind?: CustomThemeKind;
}

/**
 * Editors side by side, each sheet held in a box of its own, two to a row from `sm` up: at the
 * desktop size each box is wider than the sheet's cap, which it then shows.
 */
function sideBySide(editors: readonly Opened[]): NonNullable<Story["render"]> {
  return function Render(args) {
    const [grid, setGrid] = useState<HTMLDivElement | null>(null);
    return (
      <div ref={setGrid} className="grid gap-4 sm:grid-cols-2">
        {editors.map(({ label, themeId, kind }, i) => (
          <section
            key={label}
            aria-label={label}
            className="h-[36rem] [contain:layout]"
          >
            {grid !== null && (
              <PortalContainerContext value={grid.children[i] as HTMLElement}>
                <ThemeEditor {...args} themeId={themeId} kind={kind} />
              </PortalContainerContext>
            )}
          </section>
        ))}
      </div>
    );
  };
}

/** The box a matrix's play works in, by its name. */
const boxOf = (canvasElement: HTMLElement, label: string) =>
  within(canvasElement.querySelector(`[aria-label="${label}"]`) as HTMLElement);

// Each sheet is modal, and the last one opened takes the pointer and the focus from the others,
// whose content it hides from the accessibility tree: a play sends each control the one event
// it answers to, which moves no focus (a tab's Enter, not its mouse down, which focuses it), and
// finds the controls among the hidden.
const HIDDEN = { hidden: true } as const;
const ENTER = { key: "Enter" } as const;

/**
 * Every panel of the form and every state its token rows draw, an editor each: Fog's based side,
 * groups open and closed, overridden and inherited rows and strip cells, and a pair below 4.5:1;
 * Harbor's fully custom side; Driftwood, whose base is missing, flagged in the pick; Paper & Ink's
 * Terminal tab, the light side's terminal following its base, the ANSI strips open; Harbor's,
 * based on a palette, with no base to follow; a new terminal theme's form; Moss's Dark tab, the
 * light side serving both; and Harbor with neither side, which cannot be saved.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { open: true },
  decorators: matrixStore,
  render: sideBySide([
    { label: "Fog", themeId: "custom-fog" },
    { label: "Harbor", themeId: "custom-harbor" },
    { label: "Driftwood", themeId: "custom-driftwood" },
    { label: "Paper & Ink on its Terminal tab", themeId: "custom-paper-ink" },
    { label: "Harbor on its Terminal tab", themeId: "custom-harbor" },
    { label: "A new terminal theme", kind: "terminal" },
    { label: "Moss on its Dark tab", themeId: "custom-moss" },
    { label: "Harbor with neither side", themeId: "custom-harbor" },
  ]),
  play: async ({ canvasElement }) => {
    const box = (label: string) => boxOf(canvasElement, label);

    const paperInk = box("Paper & Ink on its Terminal tab");
    fireEvent.keyDown(
      await paperInk.findByRole("tab", { name: /^Terminal/, ...HIDDEN }),
      ENTER,
    );
    const terminalOf = await paperInk.findByRole("radiogroup", {
      name: "Terminal of",
      ...HIDDEN,
    });
    fireEvent.click(
      within(terminalOf).getByRole("radio", { name: "Light side", ...HIDDEN }),
    );
    await within(terminalOf).findByRole("radio", {
      name: "Light side",
      checked: true,
      ...HIDDEN,
    });
    fireEvent.click(
      await paperInk.findByRole("button", { name: /^ANSI colours/, ...HIDDEN }),
    );
    await paperInk.findByRole("button", {
      name: /^ANSI colours/,
      expanded: true,
      ...HIDDEN,
    });

    const harbor = box("Harbor on its Terminal tab");
    fireEvent.keyDown(
      await harbor.findByRole("tab", { name: /^Terminal/, ...HIDDEN }),
      ENTER,
    );
    await harbor.findByRole("radiogroup", {
      name: "Terminal colours",
      ...HIDDEN,
    });

    const fresh = box("A new terminal theme");
    fireEvent.keyDown(
      await fresh.findByRole("tab", { name: /^Light/, ...HIDDEN }),
      ENTER,
    );
    await fresh.findByRole("tab", {
      name: /^Light/,
      selected: true,
      ...HIDDEN,
    });

    const moss = box("Moss on its Dark tab");
    fireEvent.keyDown(
      await moss.findByRole("tab", { name: /^Dark/, ...HIDDEN }),
      ENTER,
    );
    await moss.findByRole("tab", { name: /^Dark/, selected: true, ...HIDDEN });

    // Last: an editor with nothing to show previews nothing, so the page is left in the store's
    // own pick rather than in whichever draft previewed last.
    const bare = box("Harbor with neither side");
    fireEvent.keyDown(
      await bare.findByRole("tab", { name: /^Dark/, ...HIDDEN }),
      ENTER,
    );
    fireEvent.click(
      within(
        await bare.findByRole("radiogroup", { name: "Dark side", ...HIDDEN }),
      ).getByRole("radio", { name: "None", ...HIDDEN }),
    );
    await bare.findByRole("alert", HIDDEN);
  },
};

/**
 * The matrix on a phone: each sheet its box's full width, the controls at their touch sizes,
 * and the labels in a row with an (i) as tall as its hit area.
 */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: Matrix.args,
  decorators: matrixStore,
  render: Matrix.render,
  play: Matrix.play,
};

/**
 * The colour finder: a query that matches, its words marked and the field's own clear button
 * shown; one that matches nothing; Only overridden on a side that overrides nothing; and, beside
 * a name another theme has, Only overridden on a side that does.
 */
export const MatrixFind: Story = {
  tags: ["edge", "!autodocs"],
  args: { open: true },
  decorators: matrixStore,
  render: sideBySide([
    { label: "Paper & Ink finding prim", themeId: "custom-paper-ink" },
    { label: "Paper & Ink finding nothing", themeId: "custom-paper-ink" },
    { label: "A new theme with only overridden colours", kind: "ui" },
    { label: "Paper & Ink renamed Harbor", themeId: "custom-paper-ink" },
  ]),
  play: async ({ canvasElement }) => {
    const lightSide = async (label: string) => {
      const box = boxOf(canvasElement, label);
      fireEvent.keyDown(
        await box.findByRole("tab", { name: /^Light/, ...HIDDEN }),
        ENTER,
      );
      await box.findByRole("tab", {
        name: /^Light/,
        selected: true,
        ...HIDDEN,
      });
      return box;
    };
    const find = async (label: string, query: string) => {
      const box = await lightSide(label);
      fireEvent.change(
        box.getByRole("searchbox", { name: "Find a colour", ...HIDDEN }),
        { target: { value: query } },
      );
      return box;
    };
    const onlyOverridden = async (box: ReturnType<typeof within>) => {
      fireEvent.click(
        box.getByRole("switch", { name: "Only overridden", ...HIDDEN }),
      );
      await box.findByRole("switch", {
        name: "Only overridden",
        checked: true,
        ...HIDDEN,
      });
    };

    const prim = await find("Paper & Ink finding prim", "prim");
    await prim.findByRole("button", { name: "Clear", ...HIDDEN });

    const nothing = await find("Paper & Ink finding nothing", "zzz");
    await nothing.findByText("No colours match.");

    const fresh = await lightSide("A new theme with only overridden colours");
    await onlyOverridden(fresh);
    await fresh.findByText("No colours are overridden.");

    const renamed = await lightSide("Paper & Ink renamed Harbor");
    fireEvent.change(
      renamed.getByRole("textbox", { name: "Name", ...HIDDEN }),
      { target: { value: "Harbor" } },
    );
    await renamed.findByText('The theme "Harbor" already has this name.');
    await onlyOverridden(renamed);
  },
};

/**
 * A theme file whose entries come out one of each status: Sandbar as written, Harbor renamed
 * from a name taken here, Shoal rejected for having no side, and the terminal theme Kelp
 * adjusted for a colour this app does not know.
 */
const THEME_FILE = JSON.stringify(
  {
    format: "orz-themes",
    version: 1,
    themes: [
      {
        label: "Sandbar",
        light: {
          base: { theme: "solarized" },
          tokens: { primary: "oklch(0.55 0.12 200)" },
        },
      },
      { label: "Harbor", dark: { base: { theme: "nord" } } },
      { label: "Shoal" },
    ],
    terminalThemes: [
      {
        label: "Kelp",
        dark: {
          base: { theme: "ember" },
          tokens: { "ansi-green": "#5f9f4a", "sea-foam": "#7fd8c4" },
        },
      },
    ],
  },
  null,
  2,
);

/**
 * The panels in the form's place: an import listing a row of each status, one of them
 * unchecked and one rejected; an import of text that is not a theme file; and an export.
 */
export const MatrixPanels: Story = {
  tags: ["edge", "!autodocs"],
  args: { open: true },
  decorators: matrixStore,
  render: sideBySide([
    { label: "Importing a theme file", themeId: "custom-paper-ink" },
    { label: "Importing text that is not JSON", themeId: "custom-paper-ink" },
    { label: "Exporting Paper & Ink", themeId: "custom-paper-ink" },
  ]),
  play: async ({ canvasElement }) => {
    const paste = async (label: string, text: string) => {
      const box = boxOf(canvasElement, label);
      fireEvent.click(
        await box.findByRole("button", { name: "Import…", ...HIDDEN }),
      );
      fireEvent.change(
        await box.findByRole("textbox", { name: "Theme file", ...HIDDEN }),
        { target: { value: text } },
      );
      return box;
    };

    const file = await paste("Importing a theme file", THEME_FILE);
    fireEvent.click(
      await file.findByRole("checkbox", { name: "Sandbar", ...HIDDEN }),
    );
    await file.findByRole("button", { name: "Import 2", ...HIDDEN });

    const text = await paste(
      "Importing text that is not JSON",
      "Paper & Ink, but not as JSON",
    );
    await text.findByRole("alert", HIDDEN);

    // Last: the export panel takes the focus into its file, in the sheet that keeps the focus,
    // and a later move into another sheet would hand it back with the file's text selected.
    const exported = boxOf(canvasElement, "Exporting Paper & Ink");
    fireEvent.click(
      await exported.findByRole("button", { name: "Export", ...HIDDEN }),
    );
    await exported.findByRole("heading", {
      name: "Export Paper & Ink",
      ...HIDDEN,
    });
  },
};

/**
 * The custom-theme pick open on an edited theme: the list grouped by kind, the edited theme
 * highlighted with its unsaved mark, and Driftwood flagged for its missing base.
 */
export const MatrixThemeList: Story = {
  tags: ["edge", "!autodocs"],
  args: { open: true, themeId: "custom-paper-ink" },
  decorators: matrixStore,
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.type(
      await page.findByRole("textbox", { name: "Name" }),
      " draft",
    );
    await userEvent.click(page.getByRole("combobox", { name: "Custom theme" }));
    await page.findByRole("listbox");
  },
};
