import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  FilterMenu,
  type FilterMenuRowState,
  type FilterMenuSection,
} from "@orz/ui/components/filter-menu";
import { MatchedText, matchText } from "@orz/ui/components/matched-text";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { SelectButton } from "@orz/ui/components/select";
import { Toolbar, ToolbarMenuButton } from "@orz/ui/components/toolbar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  AnchorIcon,
  type LucideIcon,
  PlusIcon,
  UserCheckIcon,
  UserIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { expect, fn, waitFor, within } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withRtl } from "./decorators.tsx";

interface Place {
  id: string;
  label: string;
  region?: string;
  disabled?: boolean;
  action?: boolean;
  /** Drawn before the label in the matrices' rows. */
  icon?: LucideIcon;
  /** Drawn after the label in the matrices' rows. */
  count?: number;
}

const CITIES: Place[] = [
  { id: "lisbon", label: "Lisbon", region: "Europe" },
  { id: "malmo", label: "Malmö", region: "Europe" },
  { id: "reykjavik", label: "Reykjavík", region: "Europe" },
  { id: "zurich", label: "Zürich", region: "Europe" },
  { id: "bogota", label: "Bogotá", region: "Americas" },
  { id: "montreal", label: "Montréal", region: "Americas" },
  { id: "sao-paulo", label: "São Paulo", region: "Americas" },
  { id: "valparaiso", label: "Valparaíso", region: "Americas", disabled: true },
  { id: "hanoi", label: "Hà Nội", region: "Asia" },
  { id: "kyoto", label: "Kyōto", region: "Asia" },
  { id: "osaka", label: "Ōsaka", region: "Asia" },
  { id: "seoul", label: "Seoul", region: "Asia" },
];

const BY_REGION: FilterMenuSection<Place>[] = [
  "Europe",
  "Americas",
  "Asia",
].map((region) => ({
  id: region,
  label: region,
  rows: CITIES.filter((c) => c.region === region),
}));

const DISTRICTS: Record<string, string[]> = {
  lisbon: ["Alfama", "Baixa", "Belém"],
  zurich: ["Altstadt", "Wiedikon"],
  "sao-paulo": ["Liberdade", "Pinheiros", "Vila Madalena"],
  kyoto: ["Gion", "Arashiyama", "Higashiyama"],
  seoul: ["Jongno", "Mapo"],
};

function districtsOf(city: Place): Place[] | undefined {
  return DISTRICTS[city.id]?.map((label) => ({
    id: `${city.id}/${label}`,
    label,
  }));
}

const STOPS: Record<string, string[]> = {
  Europe: [
    "Amsterdam",
    "Athína",
    "Barcelona",
    "Berlin",
    "Bruxelles",
    "Budapest",
    "České Budějovice",
    "Dublin",
    "Göteborg",
    "Kraków",
    "Lisbon",
    "Ljubljana",
    "Malmö",
    "Porto",
    "Praha",
    "Reykjavík",
    "Rīga",
    "Sevilla",
    "Tallinn",
    "Wien",
    "Zürich",
  ],
  Americas: [
    "Bogotá",
    "Buenos Aires",
    "Cusco",
    "Halifax",
    "La Paz",
    "Medellín",
    "Mérida",
    "Montréal",
    "Oaxaca",
    "Québec",
    "Santiago",
    "São Paulo",
    "Valparaíso",
  ],
  Asia: ["Đà Lạt", "Hà Nội", "Huế", "Kyōto", "Ōsaka", "Seoul", "Tainan"],
};

const REGIONS: Place[] = [
  { id: "anywhere", label: "Anywhere" },
  ...Object.keys(STOPS).map((region) => ({ id: region, label: region })),
];

function stopsOf(row: Place, query: string): Place[] | undefined {
  return STOPS[row.id]
    ?.filter((label) => matchText(label, query))
    .map((label) => ({ id: `${row.id}/${label}`, label, region: row.id }));
}

/** The trigger's text for a picked id: `kyoto`, or `kyoto/Gion` inside a submenu. */
function labelOf(id: string, added: readonly Place[] = []): string {
  const [head = "", tail] = id.split("/");
  const label =
    [...CITIES, ...REGIONS, ...added].find((row) => row.id === head)?.label ??
    head;
  return tail ? `${label} › ${tail}` : label;
}

/** `text` is `label`, folded as the filter folds it: `malmo` is `Malmö`. */
function sameName(label: string, text: string): boolean {
  const range = matchText(label, text);
  return range !== null && range.start === 0 && range.end === label.length;
}

/** A region's row in `StayingOpen`: it narrows the list to the region rather than picking. */
const REGION_ROWS: Place[] = ["Europe", "Americas", "Asia"].map((region) => ({
  id: `in:${region}`,
  label: `${region}…`,
  region,
  action: true,
}));

/** `Europe: lis` is the cities of Europe filtered by `lis`. */
function inRegion(query: string): { region: string; rest: string } | null {
  const match = /^(Europe|Americas|Asia):\s*(.*)$/.exec(query);
  return match ? { region: match[1] ?? "", rest: match[2] ?? "" } : null;
}

/** `sections`, each keeping the rows `query` finds, as a caller filters them. */
function filterSections(
  sections: readonly FilterMenuSection<Place>[],
  query: string,
): FilterMenuSection<Place>[] {
  return sections.map((section) => ({
    ...section,
    rows: section.rows.filter((row) => matchText(row.label, query)),
  }));
}

/** A `getSubmenu` over a row's id and the labels of the rows its submenu holds. */
function submenuFrom(map: Readonly<Record<string, readonly string[]>>) {
  return (row: Place, query: string): Place[] | undefined =>
    map[row.id]
      ?.filter((label) => matchText(label, query))
      .map((label) => ({ id: `${row.id}/${label}`, label }));
}

/** A row in the matrices: its icon, its label with the query marked, its count. */
function matrixRow(row: Place, state: FilterMenuRowState) {
  const Icon = row.action ? PlusIcon : row.icon;
  return (
    <>
      {Icon && <Icon aria-hidden />}
      <MatchedText text={row.label} query={state.query} />
      {row.count !== undefined && (
        <Badge variant="secondary" className="ml-auto">
          {row.count}
        </Badge>
      )}
    </>
  );
}

// The matrices' rows. A label stands once in a story, so the style probe tells
// the rows apart by name.
const TOWNS: FilterMenuSection<Place>[] = [
  {
    id: "coast",
    label: "Coast",
    rows: [
      { id: "porto", label: "Porto", icon: AnchorIcon, count: 4 },
      { id: "bordeaux", label: "Bordeaux", disabled: true },
      { id: "goteborg", label: "Göteborg" },
    ],
  },
  {
    id: "inland",
    label: "Inland",
    rows: [
      { id: "toledo", label: "Toledo" },
      { id: "oxford", label: "Oxford" },
    ],
  },
  {
    id: "more",
    rows: [{ id: "add-town", label: "Add a town…", action: true }],
  },
];

const EUROPE: FilterMenuSection<Place>[] = [
  {
    id: "europe",
    label: "Europe",
    rows: [
      { id: "lisbon", label: "Lisbon", icon: AnchorIcon },
      { id: "malmo", label: "Malmö", count: 2 },
      { id: "reykjavik", label: "Reykjavík" },
      { id: "zurich", label: "Zürich", disabled: true },
    ],
  },
];
const AMERICAS = BY_REGION.filter((section) => section.id === "Americas");
const ASIA = BY_REGION.filter((section) => section.id === "Asia");

const LABELS: FilterMenuSection<Place>[] = [
  {
    id: "labels",
    rows: [
      { id: "docs", label: "docs" },
      { id: "bug", label: "bug", count: 12 },
      { id: "design", label: "design" },
      { id: "perf", label: "perf", disabled: true },
      { id: "changelog", label: "Changelog" },
      { id: "new-label", label: "New label…", action: true },
    ],
  },
];

const TEAMS: FilterMenuSection<Place>[] = [
  {
    id: "teams",
    rows: [
      { id: "frontend", label: "Frontend" },
      { id: "platform", label: "Platform" },
      { id: "research", label: "Research", count: 3 },
    ],
  },
];
const teamMembers = submenuFrom({
  frontend: ["Ana", "Bram"],
  platform: ["Chloé", "Dmitri"],
});

const PROJECTS: FilterMenuSection<Place>[] = [
  {
    id: "projects",
    rows: [
      { id: "atlas", label: "Atlas" },
      { id: "borealis", label: "Borealis" },
      { id: "comet", label: "Comet" },
    ],
  },
];
const projectParts = submenuFrom({
  atlas: ["Atlas API", "Atlas web"],
  borealis: ["Borealis docs"],
});

const BOARDS: FilterMenuSection<Place>[] = [
  {
    id: "boards",
    rows: [
      { id: "roadmap", label: "Roadmap" },
      { id: "backlog", label: "Backlog" },
      { id: "archive", label: "Archive" },
    ],
  },
];
const boardColumns = submenuFrom({
  roadmap: ["Q1", "Q2", "Q3"],
  backlog: ["Bugs", "Chores"],
});

const ROUTES: FilterMenuSection<Place>[] = [
  {
    id: "routes",
    rows: [
      { id: "harbour", label: "Harbour line" },
      { id: "market", label: "Market loop" },
      { id: "ring", label: "Ring road" },
    ],
  },
];

const DEPOTS: FilterMenuSection<Place>[] = [
  {
    id: "depots",
    rows: [
      { id: "north", label: "North depot" },
      { id: "south", label: "South depot" },
    ],
  },
];

const ASSIGNEES: FilterMenuSection<Place>[] = [
  {
    id: "assignees",
    rows: [
      { id: "anyone", label: "Anyone" },
      { id: "alice", label: "Alice" },
      { id: "newcomer", label: "Newcomer" },
    ],
  },
];

const REVIEWERS: FilterMenuSection<Place>[] = [
  {
    id: "reviewers",
    rows: [
      { id: "no-review", label: "No review" },
      { id: "bot-one", label: "bot-one" },
      { id: "claude-agent", label: "claude-agent" },
    ],
  },
];

const STAYING_OPEN_SOURCE = `import { FilterMenu } from "@orz/ui/components/filter-menu";
import { MatchedText } from "@orz/ui/components/matched-text";
import { SelectButton } from "@orz/ui/components/select";

<FilterMenu
  query={query}
  onQueryChange={setQuery}
  // A row per region (\`Europe…\`, marked \`action\`), then the cities;
  // under \`Europe: \` only Europe's.
  sections={sections}
  selectedId={city}
  onSelect={(row, event) => {
    if (row.action) {
      // Narrows the list rather than picking: the menu stays open.
      event.preventDefault();
      setQuery(\`\${row.region}: \`);
      return;
    }
    setCity(row.id);
  }}
  renderRow={(row) => <MatchedText text={row.label} query={needle} />}
  inputLabel="Filter cities"
  placeholder="Filter cities…"
  listLabel="Cities"
>
  <SelectButton>{label}</SelectButton>
</FilterMenu>`;

const LINKS_SOURCE = `import { FilterMenu } from "@orz/ui/components/filter-menu";
import { MatchedText } from "@orz/ui/components/matched-text";
import { SelectButton } from "@orz/ui/components/select";

<FilterMenu
  query={query}
  onQueryChange={setQuery}
  sections={sections}
  selectedId={city}
  onSelect={(row) => setCity(row.id)}
  // Or a router's link: (row) => <Link to="/cities/$id" params={{ id: row.id }} />
  rowLink={(row) => \`#\${row.id}\`}
  renderRow={(row, state) => <MatchedText text={row.label} query={state.query} />}
  inputLabel="Filter cities"
  placeholder="Filter cities…"
  listLabel="Cities"
>
  <SelectButton>{label}</SelectButton>
</FilterMenu>`;

const meta = {
  title: "ui/FilterMenu",
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  component: FilterMenu,
  args: {
    query: "",
    onQueryChange: fn(),
    onSelect: fn(),
    onHighlight: fn(),
    sections: BY_REGION,
    selectedId: "kyoto",
    renderRow: (row, state) =>
      row.action ? (
        <>
          <PlusIcon aria-hidden />
          <span>{row.label}</span>
        </>
      ) : (
        <MatchedText text={row.label} query={state.query} />
      ),
    inputLabel: "Filter cities",
    placeholder: "Filter cities…",
    listLabel: "Cities",
    className: "w-64",
    // Required by the type; the render puts a trigger showing the pick here.
    children: <SelectButton>City</SelectButton>,
  },
  argTypes: {
    query: { control: false },
    sections: { control: false },
    renderRow: { control: false },
    children: { control: false },
    getSubmenu: { control: false },
    submenuFilter: { control: false },
    submenuLabel: { control: false },
    rowLink: { control: false },
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    const [query, setQuery] = useState("");
    // Under multiple selection, cities added by the `Add “…”` row.
    const [added, setAdded] = useState<Place[]>([]);
    const multiple = args.selection === "multiple";
    const selectedIds = args.selectedIds ?? [];
    // The menu takes its sections already filtered for the query.
    const sections = useMemo(() => {
      const last = args.sections.length - 1;
      const filtered = args.sections.map((s, i) => ({
        ...s,
        rows: [...s.rows, ...(i === last ? added : [])].filter((r) =>
          matchText(r.label, query),
        ),
      }));
      const typed = query.trim();
      const known = [...CITIES, ...added].some((c) => sameName(c.label, typed));
      if (!multiple || typed === "" || known) return filtered;
      const add = { id: "add", label: `Add “${typed}”`, action: true };
      return [...filtered, { id: "add", rows: [add] }];
    }, [args.sections, query, added, multiple]);
    return (
      <FilterMenu
        {...args}
        query={query}
        onQueryChange={(q) => {
          setQuery(q);
          args.onQueryChange(q);
        }}
        sections={sections}
        onSelect={(row, event) => {
          args.onSelect?.(row, event);
          if (!multiple) {
            // An undefined arg is dropped, so a plain city clears the submenu pick.
            updateArgs({
              selectedId: row.id.split("/")[0],
              selectedSubmenuId: args.getSubmenu ? row.id : undefined,
            });
          } else if (row.action) {
            const label = query.trim();
            const city = { id: `added:${label}`, label };
            setAdded((cities) => [...cities, city]);
            updateArgs({ selectedIds: [...selectedIds, city.id] });
            setQuery("");
          } else {
            updateArgs({
              selectedIds: event.selected
                ? [...selectedIds, row.id]
                : selectedIds.filter((id) => id !== row.id),
              mixedIds: event.mixed
                ? [...(args.mixedIds ?? []), row.id]
                : args.mixedIds?.filter((id) => id !== row.id),
            });
          }
        }}
      >
        <SelectButton className="w-48" placeholder="Cities">
          {multiple
            ? selectedIds.map((id) => labelOf(id, added)).join(", ")
            : labelOf(args.selectedSubmenuId ?? args.selectedId ?? "")}
        </SelectButton>
      </FilterMenu>
    );
  },
} satisfies Meta<typeof FilterMenu<Place>>;

export default meta;
// Typed from the row type: the meta's generic `component` would type rows as
// `FilterMenuRow`, without the labels the args read.
type Story = StoryObj<typeof FilterMenu<Place>>;

/**
 * Sections with labels; try `sao`, `kyo` or `zur`, diacritics folded. With
 * the toolbar's pointer at coarse it opens as on a phone, the focus on the
 * list and the filter box left for a tap.
 */
export const Playground: Story = {};

/** One unlabelled section: the shape a plain select-like list takes. */
export const Plain: Story = {
  args: { sections: [{ id: "all", rows: CITIES }] },
};

/**
 * A city picks itself; its districts open beside it on hover or →, and ← or
 * Escape come back. The pointer may cut across other cities on its way in.
 */
export const WithSubmenus: Story = {
  args: {
    selectedSubmenuId: "kyoto/Gion",
    getSubmenu: districtsOf,
    submenuLabel: (row) => `${row.label} districts`,
  },
};

/**
 * With `openSubmenuOn="click"` a highlight only highlights: a city's
 * districts open from its chevron, or on →, and close once the highlight
 * moves to another city, ← or Escape.
 */
export const SubmenusOnClick: Story = {
  args: { ...WithSubmenus.args, openSubmenuOn: "click" },
};

/**
 * With `submenus="inline"` a city's districts open under it, in the list,
 * from its ▾ or →, and close the same way; ← from a district goes back to
 * its city. Kyōto's are open as the menu opens, Gion being the pick.
 */
export const SubmenusInline: Story = {
  args: { ...WithSubmenus.args, submenus: "inline" },
};

/**
 * A region picks the whole region; its submenu lists the stops in it, with a
 * filter box of its own. The box takes the keys once the pointer enters the
 * submenu, or on → from the menu's box; ← at its start or Escape hand them
 * back.
 */
export const WithSearchableSubmenus: Story = {
  args: {
    sections: [{ id: "regions", rows: REGIONS }],
    selectedId: "anywhere",
    selectedSubmenuId: "anywhere",
    getSubmenu: stopsOf,
    submenuFilter: (row) => ({ placeholder: `Filter ${row.label}…` }),
    submenuLabel: (row) => `Stops in ${row.label}`,
    inputLabel: "Filter regions",
    placeholder: "Filter regions…",
    listLabel: "Regions",
    className: "w-56",
  },
};

/**
 * Each city is a place with a page of its own, so each row is its link: a
 * middle or modified click opens it in a new tab and leaves the menu open,
 * and the row drags onto the bookmarks bar.
 */
export const WithLinks: Story = {
  args: {
    rowLink: (row) => `#${row.id}`,
  },
  parameters: { docs: { source: { code: LINKS_SOURCE, language: "tsx" } } },
};

/**
 * Each city on or off by itself, the menu open throughout. A name that is no
 * city yet gets an `Add “…”` row, an `action`, which adds it checked.
 */
export const Multiple: Story = {
  args: {
    selection: "multiple",
    selectedIds: ["lisbon", "kyoto"],
    selectedId: undefined,
    sections: [{ id: "all", rows: CITIES }],
  },
};

/**
 * Cities on only some of the things being edited are partly picked. A pick
 * makes one picked, the next unpicked, and the next partly picked again.
 */
export const Mixed: Story = {
  args: {
    selection: "multiple",
    selectedIds: ["kyoto"],
    mixedIds: ["lisbon", "seoul", "sao-paulo"],
    selectedId: undefined,
    sections: [{ id: "all", rows: CITIES }],
  },
};

/**
 * A region's row narrows the list to its cities rather than picking: its
 * `onSelect` prevents the default, so the menu stays open, and writes
 * `Europe: ` into the box. A city picks and closes as ever.
 */
export const StayingOpen: Story = {
  parameters: {
    docs: { source: { code: STAYING_OPEN_SOURCE, language: "tsx" } },
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    const [query, setQuery] = useState("");
    const scope = inRegion(query);
    const needle = scope ? scope.rest : query;
    const sections = useMemo(() => {
      const within = inRegion(query);
      const cities = args.sections
        .filter((s) => !within || s.id === within.region)
        .map((s) => ({
          ...s,
          rows: s.rows.filter((r) =>
            matchText(r.label, within ? within.rest : query),
          ),
        }));
      if (within) return cities;
      const regions = REGION_ROWS.filter((r) => matchText(r.label, query));
      return [{ id: "regions", rows: regions }, ...cities];
    }, [args.sections, query]);
    return (
      <FilterMenu
        {...args}
        query={query}
        onQueryChange={(q) => {
          setQuery(q);
          args.onQueryChange(q);
        }}
        sections={sections}
        renderRow={(row) => <MatchedText text={row.label} query={needle} />}
        onSelect={(row, event) => {
          args.onSelect?.(row, event);
          if (row.action) {
            event.preventDefault();
            setQuery(`${row.region}: `);
            return;
          }
          updateArgs({ selectedId: row.id });
        }}
      >
        <SelectButton className="w-48">
          {labelOf(args.selectedId ?? "")}
        </SelectButton>
      </FilterMenu>
    );
  },
};

/**
 * The cities come from a server, a second after each question: on opening,
 * and once typing rests. Until they are in, the list is `loading`: its
 * placeholder rows fade in after half a second, and a screen reader hears
 * `loadingLabel` where it would hear the count.
 */
export const Loading: Story = {
  args: {
    sections: [{ id: "all", rows: CITIES }],
    loadingLabel: "Looking up cities…",
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    const [query, setQuery] = useState("");
    // Each opening and each query asks again; `answered` is the last one in.
    const [asked, setAsked] = useState(0);
    const [answered, setAnswered] = useState(-1);
    useEffect(() => {
      const timer = setTimeout(() => setAnswered(asked), 1000);
      return () => clearTimeout(timer);
    }, [asked]);
    const loading = answered !== asked;
    const sections = useMemo(
      () =>
        args.sections.map((s) => ({
          ...s,
          rows: loading ? [] : s.rows.filter((r) => matchText(r.label, query)),
        })),
      [args.sections, query, loading],
    );
    return (
      <FilterMenu
        {...args}
        query={query}
        onQueryChange={(q) => {
          setQuery(q);
          setAsked((n) => n + 1);
          args.onQueryChange(q);
        }}
        sections={sections}
        loading={loading}
        onSelect={(row, event) => {
          args.onSelect?.(row, event);
          updateArgs({ selectedId: row.id });
        }}
      >
        <SelectButton className="w-48">
          {labelOf(args.selectedId ?? "")}
        </SelectButton>
      </FilterMenu>
    );
  },
};

/**
 * On a phone: a sheet from the bottom edge titled by its list, the focus on
 * the list and the filter box left for a tap. A city's › opens its
 * districts in the same sheet, ‹ leading back.
 */
export const OnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: { ...WithSubmenus.args, defaultOpen: true },
};

/**
 * Every row of a single pick, four menus held open side by side: labelled
 * sections with a filter typed, its first hit highlighted and each hit
 * marked, the picked row checked, a row disabled, one with an icon and a
 * count, and an action; submenus beside, the picked row's check in its half
 * before the ›, and one with a submenu disabled; submenus on a click, their ›
 * a key and the picked plain row's check past the keys' room; and submenus in
 * place, one group open under its ▴ with the pick checked and highlighted in
 * it, one closed under its ▾.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [towns, setTowns] = useState("");
    const [europe, setEurope] = useState("");
    const [americas, setAmericas] = useState("");
    const [asia, setAsia] = useState("");
    return (
      <div className="flex items-start gap-4">
        <FilterMenu
          open
          query={towns}
          onQueryChange={setTowns}
          sections={filterSections(TOWNS, towns)}
          renderRow={matrixRow}
          selectedId="oxford"
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter towns"
          placeholder="Filter towns…"
          listLabel="Towns"
          className="w-64"
        >
          <SelectButton className="w-64">Oxford</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          query={europe}
          onQueryChange={setEurope}
          sections={filterSections(EUROPE, europe)}
          renderRow={matrixRow}
          getSubmenu={districtsOf}
          submenuLabel={(row) => `${row.label} districts`}
          selectedId="lisbon"
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter European cities"
          placeholder="Filter cities…"
          listLabel="European cities"
          className="w-64"
        >
          <SelectButton className="w-64">Lisbon</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          openSubmenuOn="click"
          query={americas}
          onQueryChange={setAmericas}
          sections={filterSections(AMERICAS, americas)}
          renderRow={matrixRow}
          getSubmenu={districtsOf}
          submenuLabel={(row) => `${row.label} districts`}
          selectedId="montreal"
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter American cities"
          placeholder="Filter cities…"
          listLabel="American cities"
          className="w-64"
        >
          <SelectButton className="w-64">Montréal</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          submenus="inline"
          query={asia}
          onQueryChange={setAsia}
          sections={filterSections(ASIA, asia)}
          renderRow={matrixRow}
          getSubmenu={districtsOf}
          selectedId="kyoto"
          selectedSubmenuId="kyoto/Gion"
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter Asian cities"
          placeholder="Filter cities…"
          listLabel="Asian cities"
          className="w-64"
        >
          <SelectButton className="w-64">Kyōto › Gion</SelectButton>
        </FilterMenu>
      </div>
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    (await body.findByRole("combobox", { name: "Filter towns" })).focus();
    await userEvent.keyboard("o");
    await body.findByRole("option", { name: /^Porto/, selected: true });
  },
};

/** `Matrix` in a part of the page read from the right, and what it opens with it. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  parameters: Matrix.parameters,
  render: Matrix.render,
  play: Matrix.play,
  decorators: [withRtl],
};

/**
 * Every row of a multiple pick, three menus held open side by side: boxes
 * checked, partly checked and not, one highlighted, one disabled and checked,
 * a link row and an action without a box, and a count; submenus beside, the
 * boxes in the rows' halves before the ›; and submenus in place, the group
 * holding picks open and highlighted, the other closed.
 */
export const MatrixMultiple: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [labels, setLabels] = useState("");
    const [teams, setTeams] = useState("");
    const [projects, setProjects] = useState("");
    return (
      <div className="flex items-start gap-4">
        <FilterMenu
          open
          selection="multiple"
          selectedIds={["bug", "perf"]}
          mixedIds={["design"]}
          query={labels}
          onQueryChange={setLabels}
          sections={filterSections(LABELS, labels)}
          renderRow={matrixRow}
          rowLink={(row) => (row.id === "changelog" ? "#changelog" : undefined)}
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter labels"
          placeholder="Filter labels…"
          listLabel="Labels"
          className="w-64"
        >
          <SelectButton className="w-64">bug, perf</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          selection="multiple"
          selectedIds={["frontend", "frontend/Ana"]}
          mixedIds={["platform"]}
          query={teams}
          onQueryChange={setTeams}
          sections={filterSections(TEAMS, teams)}
          renderRow={matrixRow}
          getSubmenu={teamMembers}
          submenuLabel={(row) => `${row.label} members`}
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter teams"
          placeholder="Filter teams…"
          listLabel="Teams"
          className="w-64"
        >
          <SelectButton className="w-64">Frontend, Ana</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          selection="multiple"
          submenus="inline"
          selectedIds={["atlas/Atlas API", "comet"]}
          mixedIds={["atlas/Atlas web"]}
          query={projects}
          onQueryChange={setProjects}
          sections={filterSections(PROJECTS, projects)}
          renderRow={matrixRow}
          getSubmenu={projectParts}
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter projects"
          placeholder="Filter projects…"
          listLabel="Projects"
          className="w-64"
        >
          <SelectButton className="w-64">Atlas API, Comet</SelectButton>
        </FilterMenu>
      </div>
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    (await body.findByRole("combobox", { name: "Filter labels" })).focus();
    await userEvent.keyboard("{ArrowDown}");
    (await body.findByRole("combobox", { name: "Filter projects" })).focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(
        body.getByRole("treeitem", { name: "Atlas" }).dataset.highlighted,
      ).toBe(""),
    );
  },
};

/**
 * What a list holds besides rows, four menus held open side by side: nothing
 * to pick, under a control in the header and over a link in the footer; a
 * filter typed that finds nothing; rows given while more load, the
 * placeholders after them; and nothing yet under a multiple pick, the
 * placeholders alone.
 */
export const MatrixStates: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [stations, setStations] = useState("");
    const [routes, setRoutes] = useState("");
    const [depots, setDepots] = useState("");
    const [drivers, setDrivers] = useState("");
    return (
      <div className="flex items-start gap-4">
        <FilterMenu
          open
          query={stations}
          onQueryChange={setStations}
          sections={[]}
          renderRow={matrixRow}
          header={
            <SegmentedControl
              aria-label="Station scope"
              defaultValue="all"
              className="mx-2 mt-2 mb-1"
            >
              <SegmentedControlItem value="all">All</SegmentedControlItem>
              <SegmentedControlItem value="mine">Mine</SegmentedControlItem>
            </SegmentedControl>
          }
          footer={
            <Button asChild variant="ghost" size="sm" className="m-1">
              <a href="#stations">Manage stations</a>
            </Button>
          }
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter stations"
          placeholder="Filter stations…"
          listLabel="Stations"
          className="w-64"
        >
          <SelectButton className="w-64">Any station</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          query={routes}
          onQueryChange={setRoutes}
          sections={filterSections(ROUTES, routes)}
          renderRow={matrixRow}
          selectedId="harbour"
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter routes"
          placeholder="Filter routes…"
          listLabel="Routes"
          className="w-64"
        >
          <SelectButton className="w-64">Harbour line</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          loading
          query={depots}
          onQueryChange={setDepots}
          sections={filterSections(DEPOTS, depots)}
          renderRow={matrixRow}
          selectedId="north"
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter depots"
          placeholder="Filter depots…"
          listLabel="Depots"
          loadingLabel="Looking up depots…"
          className="w-64"
        >
          <SelectButton className="w-64">North depot</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          loading
          selection="multiple"
          selectedIds={[]}
          query={drivers}
          onQueryChange={setDrivers}
          sections={[]}
          renderRow={matrixRow}
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter drivers"
          placeholder="Filter drivers…"
          listLabel="Drivers"
          loadingLabel="Looking up drivers…"
          className="w-64"
        >
          <SelectButton className="w-64">Any driver</SelectButton>
        </FilterMenu>
      </div>
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    (await body.findByRole("combobox", { name: "Filter routes" })).focus();
    await userEvent.keyboard("zz");
    await body.findByText('No matches for "zz"');
  },
};

/**
 * Submenus open beside their menus, one at each edge of the window: under a
 * single pick, opened by moving the highlight onto Europe, its stops to the
 * right under a filter box of their own, the first highlighted and the pick
 * checked; under a multiple pick, opened from Roadmap's key, which stays held,
 * its columns flipped to the left for want of room, the first highlighted and
 * not checked, the others checked and partly checked.
 */
export const MatrixSubmenus: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [regions, setRegions] = useState("");
    const [boards, setBoards] = useState("");
    return (
      <div className="flex items-start justify-between">
        <FilterMenu
          open
          query={regions}
          onQueryChange={setRegions}
          sections={[
            {
              id: "regions",
              rows: REGIONS.filter((row) => matchText(row.label, regions)),
            },
          ]}
          renderRow={matrixRow}
          getSubmenu={stopsOf}
          submenuFilter={(row) => ({ placeholder: `Filter ${row.label}…` })}
          submenuLabel={(row) => `Stops in ${row.label}`}
          selectedId="anywhere"
          selectedSubmenuId="Europe/Budapest"
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter regions"
          placeholder="Filter regions…"
          listLabel="Regions"
          className="w-64"
        >
          <SelectButton className="w-64">Anywhere</SelectButton>
        </FilterMenu>
        <FilterMenu
          open
          selection="multiple"
          openSubmenuOn="click"
          selectedIds={["roadmap/Q2", "backlog"]}
          mixedIds={["roadmap/Q3"]}
          query={boards}
          onQueryChange={setBoards}
          sections={filterSections(BOARDS, boards)}
          renderRow={matrixRow}
          getSubmenu={boardColumns}
          submenuLabel={(row) => `${row.label} columns`}
          onSelect={args.onSelect}
          onHighlight={args.onHighlight}
          inputLabel="Filter boards"
          placeholder="Filter boards…"
          listLabel="Boards"
          className="w-64"
        >
          <SelectButton className="w-64">Q2, Backlog</SelectButton>
        </FilterMenu>
      </div>
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    (await body.findByRole("combobox", { name: "Filter regions" })).focus();
    await userEvent.keyboard("{ArrowDown}");
    const stops = await body.findByRole("combobox", {
      name: "Filter Stops in Europe",
    });
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(stops).toHaveFocus());
    (await body.findByRole("combobox", { name: "Filter boards" })).focus();
    await userEvent.keyboard("{ArrowDown}{ArrowRight}");
    await body.findByRole("listbox", { name: "Roadmap columns" });
  },
};

/**
 * A window too narrow for a submenu on either side, under a fine pointer:
 * Europe's stops open below its row, and their own box, typed in, finds none
 * of them, the empty row in their place.
 */
export const MatrixSubmenuBelow: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "fine",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { docs: { story: { inline: false } } },
  args: WithSearchableSubmenus.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    // Opened here rather than by `open`: the menu takes a sheet or a surface
    // as it opens, and the pointer this story sets reaches the page only
    // once it has drawn.
    await userEvent.click(
      await canvas.findByRole("button", { name: "Anywhere" }),
    );
    (await body.findByRole("combobox", { name: "Filter regions" })).focus();
    await userEvent.keyboard("{ArrowDown}");
    const stops = await body.findByRole("combobox", {
      name: "Filter Stops in Europe",
    });
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(stops).toHaveFocus());
    await userEvent.keyboard("zz");
    await body.findByText('No matches for "zz"');
  },
};

/**
 * On a phone, Kyōto's › tapped: its districts take the menu's place in the
 * sheet, the pick checked, under a title bar whose ‹ leads back.
 */
export const MatrixSubmenuOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { docs: { story: { inline: false } } },
  args: OnAPhone.args,
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    const kyoto = await body.findByRole("option", { name: "Kyōto" });
    const key = kyoto.querySelector<HTMLElement>(
      '[data-slot="filter-menu-submenu-trigger"]',
    );
    if (key) await userEvent.click(key);
    await body.findByRole("listbox", { name: "Kyōto districts" });
  },
};

/**
 * On toolbars: a menu whose trigger stands on the bar, set away from its
 * default and held open under it, and one folded into a narrow bar's ⋯,
 * opened from its row there against the ⋯.
 */
export const MatrixOnAToolbar: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [assignee, setAssignee] = useState("");
    const [reviewer, setReviewer] = useState("");
    return (
      <div className="flex items-start gap-8">
        <Toolbar aria-label="Task filters" className="w-96">
          <FilterMenu
            open
            query={assignee}
            onQueryChange={setAssignee}
            sections={filterSections(ASSIGNEES, assignee)}
            renderRow={matrixRow}
            selectedId="alice"
            onSelect={args.onSelect}
            onHighlight={args.onHighlight}
            inputLabel="Filter assignees"
            placeholder="Filter assignees…"
            listLabel="Assignee"
            toolbarActive
            toolbarValue="Alice"
          >
            <ToolbarMenuButton
              icon={<UserIcon />}
              label="Assignee"
              value="Alice"
            />
          </FilterMenu>
        </Toolbar>
        <Toolbar
          aria-label="Review filters"
          overflowLabel="More filters"
          className="w-10"
        >
          <FilterMenu
            query={reviewer}
            onQueryChange={setReviewer}
            sections={filterSections(REVIEWERS, reviewer)}
            renderRow={matrixRow}
            selectedId="bot-one"
            onSelect={args.onSelect}
            onHighlight={args.onHighlight}
            inputLabel="Filter reviewers"
            placeholder="Filter reviewers…"
            listLabel="Reviewer"
            toolbarValue="bot-one"
          >
            <ToolbarMenuButton
              icon={<UserCheckIcon />}
              label="Reviewer"
              value="bot-one"
            />
          </FilterMenu>
        </Toolbar>
      </div>
    );
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    // The ⋯ stays out of reach until the bar is measured and folds the menu.
    await userEvent.click(
      await canvas.findByRole("button", { name: /^More filters/ }),
    );
    await userEvent.click(
      await body.findByRole("menuitem", { name: /^Reviewer/ }),
    );
    await body.findByRole("dialog", { name: "Reviewer" });
  },
};
