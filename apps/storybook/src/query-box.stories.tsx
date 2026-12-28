import {
  type LabelOption,
  type MemberOption,
  PROVIDERS,
  QUALIFIERS,
} from "@orz/fixtures/query.ts";
import { TASKS } from "@orz/fixtures/tasks.ts";
import {
  type CommandDef,
  type CommandRegistry,
  type CompiledQuerySchema,
  type CompletionValue,
  createCommandRegistry,
  defineQuerySchema,
  type ValueProviders,
} from "@orz/query";
import { Avatar, AvatarBadge, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { Masthead } from "@orz/ui/components/masthead";
import {
  QueryBox,
  type RowSource,
  type ValueRowContent,
} from "@orz/ui/components/query-box";
import {
  type QueryHistoryEntry,
  useQueryHistory,
} from "@orz/ui/hooks/use-query-history";
import { isPlainClick } from "@orz/ui/lib/link";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import {
  BotIcon,
  CheckIcon,
  FolderIcon,
  SearchIcon,
  SquareDotIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { withRtl, withWidth } from "./decorators.tsx";

// Compiled once per mode at module load, as an app would: the schema is a
// static table, and a new object per render would defeat memoised parsing.
const SCHEMAS: Record<"plain" | "shell", CompiledQuerySchema> = {
  plain: defineQuerySchema({
    qualifiers: QUALIFIERS,
    braces: true,
    maxFilters: 8,
  }),
  shell: defineQuerySchema({
    qualifiers: QUALIFIERS,
    braces: true,
    maxFilters: 8,
    escapes: "shell",
  }),
};

// Newest first, as useQueryHistory keeps them; the times matter to nothing
// the box draws.
const INITIAL_HISTORY: readonly QueryHistoryEntry[] = [
  { q: "is:open label:{kind:bug,area:web}", t: 3 },
  { q: "assignee:@me -label:area:ui", t: 2 },
  { q: "flaky test", t: 1 },
];

// Written by hand: the story wires a schema, providers and a history into
// the box, and the generated snippet would print the compiled schema, Map
// and all.
const querySource = (
  shell: boolean,
) => `import { defineQuerySchema, type ValueProviders } from "@orz/query";
import { QueryBox } from "@orz/ui/components/query-box";
import { useQueryHistory } from "@orz/ui/hooks/use-query-history";

// Once, at module load: parsing is memoised per schema.
const schema = defineQuerySchema({ qualifiers: { is, label, assignee }, braces: true, maxFilters: 8${shell ? ', escapes: "shell"' : ""} });

const providers: ValueProviders = {
  label: { options: [{ value: "kind:bug" }, { value: "area:web" }] },
  member: { search: (prefix, signal) => searchMembers(prefix, signal) },
};

const [value, setValue] = useState("");
const history = useQueryHistory({ storageKey: "app:search-history", scope: project.id });

<QueryBox
  schema={schema}
  providers={providers}
  value={value}
  onValueChange={setValue}
  history={history}
  onSubmit={(query) => {
    history.record(query);
    search(query);
  }}
  renderSubmitRow={(query, option) => (
    <div {...option}>{query === "" ? "All issues" : \`Search for “\${query}”\`}</div>
  )}
  inputProps={{ "aria-label": "Search" }}
/>`;

const storedSource = `import { QueryBox } from "@orz/ui/components/query-box";
import { useQueryHistory } from "@orz/ui/hooks/use-query-history";

const [value, setValue] = useState("");
const history = useQueryHistory({ storageKey: "app:search-history", scope: "issues" });

<QueryBox
  schema={schema}
  providers={providers}
  value={value}
  onValueChange={setValue}
  history={history}
  queryHref={(query) => \`/issues?q=\${encodeURIComponent(query)}\`}
  onSubmit={(query) => {
    history.record(query);
    navigate(\`/issues?q=\${encodeURIComponent(query)}\`);
  }}
  renderSubmitRow={(query, option) => (
    <div {...option}>{query === "" ? "All issues" : \`Search for “\${query}”\`}</div>
  )}
  inputProps={{ "aria-label": "Search issues" }}
/>`;

// Written by hand: `renderValue`'s body is the story's point, and the
// generated snippet prints a function as `() => {}`.
const valueSource = `import { Avatar, AvatarBadge, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { QueryBox } from "@orz/ui/components/query-box";

// The options carry what the app draws them from; the member search answers
// \`@me\` too, with who that is. An agent's avatar wears a badge.
const agents = new Set(["bot-one", "claude-agent"]);
const providers: ValueProviders = {
  label: { options: labels.map(({ name, color }) => ({ value: name, color })) },
  member: { search: (prefix, signal) => searchMembers(prefix, signal) },
};

<QueryBox
  schema={schema}
  providers={providers}
  value={value}
  onValueChange={setValue}
  onSubmit={search}
  renderValue={({ option, spec }) => {
    if (spec.kind !== "named") return;
    if (spec.source === "label") {
      const { color } = option as LabelOption;
      return { body: <Badge variant="marker" color={color}>{option.value}</Badge> };
    }
    if (spec.source === "member" && "login" in option) {
      const { login } = option as MemberOption;
      return {
        leading: (
          <Avatar size="sm">
            <AvatarFallback>{login.slice(0, 1).toUpperCase()}</AvatarFallback>
            {agents.has(login) && (
              <AvatarBadge>
                <BotIcon />
              </AvatarBadge>
            )}
          </Avatar>
        ),
      };
    }
  }}
  renderSubmitRow={(query, option) => (
    <div {...option}>{query === "" ? "All issues" : \`Search for “\${query}”\`}</div>
  )}
  inputProps={{ "aria-label": "Search" }}
/>`;

/** Projects a word can name, as an issue reference begins with one. */
const PROJECTS = [
  { prefix: "ACC-", name: "Accounting" },
  { prefix: "OPS-", name: "Operations" },
  { prefix: "WEB-", name: "Website" },
];

// Written by hand: the story wires an app's source into the box, and the
// generated snippet would print its functions as `() => {}`.
const completingSource = `import { QueryBox, type RowSource } from "@orz/ui/components/query-box";

const word = /\\S*$/.exec(value)?.[0] ?? "";
const offered = word === "" ? [] : projects.filter((p) => p.prefix.toLowerCase().startsWith(word.toLowerCase()));

// A word the schema cannot complete: a project's prefix, written for the
// number that follows it.
const projectPrefixes: RowSource<Project> = {
  id: "project",
  matched: offered.length > 0,
  rows: offered,
  key: (project) => project.prefix,
  completes: true,
  apply: (project) => {
    const next = value.slice(0, value.length - word.length) + project.prefix;
    return { value: next, caret: next.length };
  },
  render: (project, option) => (
    <button type="button" {...option}>
      <FolderIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="truncate font-mono text-ui-sm">{project.prefix}</span>
      <span className="truncate text-muted-foreground text-ui-sm">{project.name}</span>
    </button>
  ),
};

<QueryBox
  schema={schema}
  providers={providers}
  value={value}
  onValueChange={setValue}
  sources={[projectPrefixes]}
  onSubmit={search}
  renderSubmitRow={(query, option) => <div {...option}>Search for “{query}”</div>}
  inputProps={{ "aria-label": "Search" }}
/>`;

/** Nothing to search, so no keys to complete: a box that only jumps. */
const NO_SYNTAX = defineQuerySchema({ qualifiers: {} });

/** A whole reference: a project's prefix and a card's number. */
const REFERENCE = /^([a-z]+-)(\d+)$/i;

/**
 * A row of the box that only jumps: a project's prefix it finishes, or, with
 * an `href`, a place it goes to, drawn as a link a plain click takes over.
 */
type Offer = { text: string; hint: string; href?: string; project: boolean };

// Written by hand: the story wires an app's sources and its refusals into
// the box, and the generated snippet would print its functions as `() => {}`.
const jumpsSource = `import { QueryBox, type RowSource } from "@orz/ui/components/query-box";
import { isPlainClick } from "@orz/ui/lib/link";

// Nothing to search here, so no keys to complete either.
const schema = defineQuerySchema({ qualifiers: {} });

// One row type for every source: a prefix to finish, or a place to go.
type Offer = { text: string; hint: string; href?: string };

// From the word typed: the project prefixes it begins (\`ac\`), and the
// places it names, a project (\`ACC-\`) or one card (\`ACC-12\`).
const finishing: Offer[] = prefixesBegunBy(value);
const places: Offer[] = placesNamedBy(value);

// Finishes a project's prefix: \`ac\` and Tab is \`ACC-\`.
const prefixes: RowSource<Offer> = {
  id: "prefix",
  matched: finishing.length > 0,
  rows: finishing,
  key: (offer) => offer.text,
  completes: true,
  apply: (offer) => ({ value: offer.text, caret: offer.text.length }),
  render: (offer, option) => <button type="button" {...option}>{offer.text}</button>,
};

// Goes to a project, with its newest cards, or to the one card a reference names.
const jumps: RowSource<Offer> = {
  id: "jump",
  matched: places.length > 0,
  rows: places,
  key: (jump) => jump.href ?? jump.text,
  render: (jump, option) => (
    <a
      {...option}
      href={jump.href}
      onClick={(event) => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        option.onClick();
      }}
    >
      {jump.text}
    </a>
  ),
};

<QueryBox
  schema={schema}
  providers={{}}
  value={value}
  onValueChange={setValue}
  sources={[prefixes, jumps]}
  busy={busy}
  onSubmit={(query, submission) => {
    if (submission.from === "row") return navigate(submission.row.href!);
    // A pasted reference is looked up first; any other text names nothing.
    if (!isReference(query)) return false;
    setBusy(true);
    lookUp(query).then((card) => navigate(card.href)).finally(() => setBusy(false));
  }}
  inputProps={{ "aria-label": "Go to", placeholder: "Go to…" }}
/>`;

/** How the story's issue list is sorted and laid out, as its commands set it. */
type Sort = "newest" | "oldest" | "updated";
type View = "list" | "board";
type ListCommand = { kind: "sort"; sort: Sort } | { kind: "view"; view: View };

const SORT_NAME: Record<Sort, string> = {
  newest: "Newest",
  oldest: "Oldest",
  updated: "Last updated",
};

/**
 * The list's commands, against how it stands now: each says the current
 * value, and one that would change nothing compiles to nothing, saying why.
 */
function listCommands(sort: Sort, view: View): CommandRegistry<ListCommand> {
  const viewCommand = (to: View): CommandDef<ListCommand> => ({
    name: to,
    detail: to === "list" ? "As a list" : "As a board",
    args: [],
    summarize: () => `as a ${to}`,
    compile: () => (to === view ? null : { kind: "view", view: to }),
    invalidReason: () => `Already a ${to}.`,
  });
  return createCommandRegistry<ListCommand>([
    {
      name: "sort",
      detail: SORT_NAME[sort],
      args: [
        {
          name: "order",
          value: { kind: "enum", values: ["newest", "oldest", "updated"] },
        },
      ],
      foundByValue: true,
      summarize: ([to]) => `sort by ${to}`,
      compile: ([to]) =>
        to === sort ? null : { kind: "sort", sort: to as Sort },
      invalidReason: ([to]) =>
        `Already sorted by ${SORT_NAME[to as Sort].toLowerCase()}.`,
    },
    {
      name: "view",
      detail: view === "list" ? "List" : "Board",
      args: [
        { name: "view", value: { kind: "enum", values: ["list", "board"] } },
      ],
      foundByValue: true,
      summarize: ([to]) => `as a ${to}`,
      compile: ([to]) =>
        to === view ? null : { kind: "view", view: to as View },
      invalidReason: ([to]) => `Already a ${to}.`,
    },
    viewCommand("list"),
    viewCommand("board"),
  ]);
}

// Written by hand: the story hands the box a command registry, which the
// generated snippet cannot print.
const commandsSource = `import { createCommandRegistry } from "@orz/query";
import { QueryBox } from "@orz/ui/components/query-box";

// Built against how the list stands, so each command says the current value
// and one that would change nothing compiles to nothing, saying why.
const commands = createCommandRegistry<ListCommand>([
  {
    name: "sort",
    detail: sortName[sort],
    args: [{ name: "order", value: { kind: "enum", values: ["newest", "oldest", "updated"] } }],
    foundByValue: true,
    summarize: ([to]) => \`sort by \${to}\`,
    compile: ([to]) => (to === sort ? null : { kind: "sort", sort: to }),
    invalidReason: ([to]) => \`Already sorted by \${to}.\`,
  },
  { name: "board", detail: "As a board", args: [], summarize: () => "as a board",
    compile: () => (view === "board" ? null : { kind: "view", view: "board" }) },
  // …
]);

<QueryBox
  schema={schema}
  providers={providers}
  value={value}
  onValueChange={setValue}
  history={history}
  commands={commands}
  commandsLabel="Commands"
  onCommand={(command, line) => {
    history.record(line);
    apply(command);
  }}
  onSubmit={(query) => {
    history.record(query);
    search(query);
  }}
  renderSubmitRow={(query, option) => <div {...option}>Search for “{query}”</div>}
  inputProps={{ "aria-label": "Search" }}
/>`;

/** A row that goes somewhere: a project, or an issue. */
type Place = { id: string; text: string; hint: string; href: string };

const PROJECT_PLACES: readonly Place[] = PROJECTS.map((project) => ({
  id: project.prefix,
  text: project.name,
  hint: project.prefix,
  href: `#${project.prefix}`,
}));
const ISSUE_PLACES: readonly Place[] = TASKS.map((task) => ({
  id: `T-${task.id}`,
  text: task.title,
  hint: `T-${task.id}`,
  href: `#T-${task.id}`,
}));

/** The places whose name has a word that each typed word begins. */
function placesFor(places: readonly Place[], value: string, most = 5) {
  const words = value.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return places
    .filter((place) => {
      const own = place.text.toLowerCase().split(/\W+/);
      return words.every((word) => own.some((w) => w.startsWith(word)));
    })
    .slice(0, most);
}

/** A source of places, drawn as links a plain click takes over. */
function placeSource(
  id: string,
  label: string | undefined,
  rows: readonly Place[],
): RowSource<Place> {
  return {
    id,
    ...(label === undefined ? {} : { label }),
    matched: rows.length > 0,
    rows,
    key: (place) => place.id,
    render: (place, option) => (
      <a
        {...option}
        href={place.href}
        onClick={(event) => {
          if (!isPlainClick(event)) return;
          event.preventDefault();
          option.onClick();
        }}
      >
        {id === "projects" ? (
          <FolderIcon
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
        ) : (
          <SquareDotIcon
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
        )}
        <span className="truncate">{place.text}</span>
        <span className="shrink-0 text-muted-foreground text-ui-sm">
          {place.hint}
        </span>
      </a>
    ),
  };
}

// Written by hand: the story wires an app's labelled sources into the box,
// and the generated snippet would print their functions as `() => {}`.
const groupsSource = `import { QueryBox, type RowSource } from "@orz/ui/components/query-box";

// Each source's rows sit under its label, a group a screen reader names.
const projects: RowSource<Place> = {
  id: "projects",
  label: "Projects",
  matched: projectRows.length > 0,
  rows: projectRows,
  key: (place) => place.id,
  render: (place, option) => <a {...option} href={place.href}>{place.text}</a>,
};
const issues: RowSource<Place> = { ...projects, id: "issues", label: "Issues", rows: issueRows };

<QueryBox
  schema={schema}
  providers={providers}
  value={value}
  onValueChange={setValue}
  sources={[projects, issues]}
  history={history}
  historyLabel="Recent"
  onSubmit={(query, submission) => {
    if (submission.from === "row") return navigate(submission.row.href);
    history.record(query);
    search(query);
  }}
  renderSubmitRow={(query, option) => <div {...option}>Search for “{query}”</div>}
  inputProps={{ "aria-label": "Search" }}
/>`;

// Written by hand: the story's search answers late, and the snippet shows
// how its state becomes the status line.
const statusSource = `import { QueryBox } from "@orz/ui/components/query-box";

// What the app's own search is doing, as a line in the panel: a screen
// reader hears it, and the count once typing rests, from a live region.
const status =
  value.trim() === "" ? undefined
  : search.loading && search.rows.length === 0 ? "Searching…"
  : search.rows.length === 0 ? \`Nothing matches “\${value.trim()}”.\`
  : undefined;

<QueryBox
  schema={schema}
  providers={{}}
  value={value}
  onValueChange={setValue}
  sources={[{ ...issues, rows: search.rows }]}
  status={status}
  countLabel={(n) => (n === 1 ? "1 issue" : \`\${n} issues\`)}
  onSubmit={(_, submission) => (submission.from === "row" ? navigate(submission.row.href) : false)}
  inputProps={{ "aria-label": "Go to an issue" }}
/>`;

// Written by hand: the story wires an app's sources into the box, and the
// generated snippet would print their functions as \`() => {}\`.
const highlightFirstSource = `import { QueryBox } from "@orz/ui/components/query-box";

// A box that only goes somewhere: no submit row, and Enter takes the first
// place while a word is typed.
<QueryBox
  schema={schema}
  providers={{}}
  value={value}
  onValueChange={setValue}
  sources={[projects, issues]}
  highlightFirst
  onSubmit={(_, submission) => (submission.from === "row" ? navigate(submission.row.href) : false)}
  inputProps={{ "aria-label": "Go to", placeholder: "Go to…" }}
/>`;

const inlineSource = `import { QueryBox } from "@orz/ui/components/query-box";

// In a sheet or a narrow pane: the panel sets in the flow below the box,
// as wide as it, and what holds the box scrolls it.
<QueryBox
  schema={schema}
  providers={providers}
  value={value}
  onValueChange={setValue}
  history={history}
  panel="inline"
  onSubmit={search}
  renderSubmitRow={(query, option) => <div {...option}>Search for “{query}”</div>}
  inputProps={{ "aria-label": "Search" }}
/>`;

const meta = {
  title: "ui/QueryBox",
  component: QueryBox,
  args: {
    schema: SCHEMAS.plain,
    providers: PROVIDERS,
    value: "",
    onValueChange: fn(),
    onSubmit: fn(),
    renderSubmitRow: (query, option) => (
      <div {...option}>
        <SearchIcon
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <span className="truncate">
          {query === "" ? "All issues" : `Search for “${query}”`}
        </span>
      </div>
    ),
    listAlign: "start",
    leading: (
      <SearchIcon className="size-3.5 text-muted-foreground" aria-hidden />
    ),
    inputProps: { "aria-label": "Search", placeholder: "Search…" },
    onCommand: fn(),
  },
  argTypes: {
    schema: { control: false },
    providers: { control: false },
    commands: { control: false },
    countLabel: { control: false },
    sources: { control: false },
    history: { control: false },
    queryHref: { control: false },
    renderSubmitRow: { control: false },
    renderValue: { control: false },
    leading: { control: false },
  },
  parameters: {
    docs: { source: { code: querySource(false), language: "tsx" } },
    guidelines: "/guidelines/patterns/search/",
  },
  decorators: [withWidth("max-w-xl")],
  // The text lives in state, not in the args: a late `updateArgs` would make
  // the caret jump. The effect still lets the `value` control drive it.
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    // Kept in memory, so the page opens on the same past queries every
    // time; StoredHistory keeps them for real.
    const [entries, setEntries] = useState(INITIAL_HISTORY);
    return (
      <QueryBox
        {...args}
        value={value}
        history={{
          entries,
          remove: (query) =>
            setEntries((all) => all.filter((e) => e.q !== query)),
        }}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        onSubmit={(query, submission) => {
          setValue(query);
          if (query !== "")
            setEntries((all) => [
              { q: query, t: Date.now() },
              ...all.filter((e) => e.q.toLowerCase() !== query.toLowerCase()),
            ]);
          args.onSubmit(query, submission);
        }}
      />
    );
  },
} satisfies Meta<typeof QueryBox>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Type `label:` for the label list, Tab to take the first offer, or arrow
 * down and press Enter. `assignee:` asks a slow search provider, so its rows
 * arrive after a short wait. Braces are on: `label:{kind:bug,area:` completes
 * inside the group. A value the schema does not know (`is:opne`,
 * `label:nope`) is underlined in a wave; `assignee:@me`, which stands for
 * whoever is signed in, is underlined in dots.
 *
 * Past queries come from `history`: an empty box lists them all; a typed
 * value offers those it begins above the submit row and those it is only
 * part of below, in whatever room the completions leave. Tab loads one into
 * the box, Enter submits it, and its × or Shift+Delete forgets it. Escape
 * closes the panel.
 *
 * A screen reader hears how many rows are offered once the typing rests:
 * `4 suggestions`, or `No suggestions` over the submit row alone.
 *
 * Switch to `ShellEscapes` to quote inside values: `label:'In Progress'`
 * or `label:a\,b` hold one value each.
 */
export const Playground: Story = {};

/**
 * Shell escaping, where quotes and backslashes inside a value are muted.
 * `escapes` sets how quotes and backslashes read: `plain` is todou's grammar,
 * `shell` reads words as a POSIX shell would.
 */
export const ShellEscapes: Story = {
  args: { schema: SCHEMAS.shell },
  parameters: {
    docs: { source: { code: querySource(true), language: "tsx" } },
  },
};

/**
 * A history `useQueryHistory` keeps in localStorage. Search a few times and
 * reload: the queries are still offered. Open this story in a second tab
 * and search there, and this one follows. Each past query is a link to its
 * results (`queryHref`), so a middle click opens them in a new tab.
 */
export const StoredHistory: Story = {
  parameters: {
    docs: { source: { code: storedSource, language: "tsx" } },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    const history = useQueryHistory({
      storageKey: "orz-storybook-query-history",
      scope: "issues",
    });
    return (
      <QueryBox
        {...args}
        value={value}
        history={history}
        queryHref={(query) => `#q=${encodeURIComponent(query)}`}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        onSubmit={(query, submission) => {
          history.record(query);
          setValue(query);
          args.onSubmit(query, submission);
        }}
      />
    );
  },
};

/** The members who are programs, whose avatar wears a bot. */
const AGENTS = new Set(["bot-one", "claude-agent"]);

/**
 * Values drawn as the app draws them elsewhere: type `label:` for each
 * label's chip, or `assignee:` for each member's avatar, an agent's wearing
 * an `AvatarBadge`. The member search restates `@me` with who that is, and
 * when it answers, `@me` gains its avatar in the place it already had rather
 * than appearing twice.
 */
export const RenderValue: Story = {
  args: {
    renderValue: ({ option, spec }) => {
      if (spec.kind !== "named") return;
      if (spec.source === "label") {
        const { color } = option as LabelOption;
        return {
          body: (
            <Badge variant="marker" color={color}>
              {option.value}
            </Badge>
          ),
        };
      }
      if (spec.source === "member" && "login" in option) {
        const { login } = option as MemberOption;
        return {
          leading: (
            <Avatar size="sm">
              <AvatarFallback>{login.slice(0, 1).toUpperCase()}</AvatarFallback>
              {AGENTS.has(login) && (
                <AvatarBadge>
                  <BotIcon />
                </AvatarBadge>
              )}
            </Avatar>
          ),
        };
      }
    },
  },
  parameters: {
    docs: { source: { code: valueSource, language: "tsx" } },
  },
};

/**
 * A word the schema knows nothing of, finished by the app: type `ac`, then
 * arrow onto `ACC-` and press Enter, click it, or press Tab. The box reads
 * `ACC-` with the caret after it, waiting for the number, and nothing is
 * submitted: the source `completes`, so its rows take `apply` as the
 * schema's own completions do.
 */
export const CompletingSource: Story = {
  parameters: {
    docs: { source: { code: completingSource, language: "tsx" } },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    const word = /\S*$/.exec(value)?.[0] ?? "";
    const typed = word.toLowerCase();
    const offered =
      typed === ""
        ? []
        : PROJECTS.filter((project) => {
            const prefix = project.prefix.toLowerCase();
            return prefix.startsWith(typed) && prefix !== typed;
          });
    return (
      <QueryBox
        {...args}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        sources={[
          {
            id: "project",
            matched: offered.length > 0,
            rows: offered,
            key: (project) => project.prefix,
            completes: true,
            apply: (project) => {
              const next =
                value.slice(0, value.length - word.length) + project.prefix;
              return { value: next, caret: next.length };
            },
            render: (project, option) => (
              <button type="button" {...option}>
                <FolderIcon
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <span className="truncate font-mono text-ui-sm">
                  {project.prefix}
                </span>
                <span className="truncate text-muted-foreground text-ui-sm">
                  {project.name}
                </span>
              </button>
            ),
          },
        ]}
      />
    );
  },
};

/**
 * A box with nothing to search, one that only goes places: no
 * `renderSubmitRow`, so no submit row, and a panel that opens only when it
 * has rows. Type `ac` for `ACC-` (Tab takes it), then `ACC-` for the
 * project and its newest cards, or `ACC-12` for that card. Text that names
 * nothing opens nothing, and Enter on it does nothing: `onSubmit` returns
 * `false`. Paste a whole reference and press Enter at once, and the input is
 * busy while it is looked up.
 */
export const JumpsOnly: Story = {
  args: {
    schema: NO_SYNTAX,
    providers: {},
    renderSubmitRow: undefined,
    inputProps: { "aria-label": "Go to", placeholder: "Go to…" },
  },
  parameters: {
    docs: { source: { code: jumpsSource, language: "tsx" } },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    const [busy, setBusy] = useState(false);
    const word = value.trim().toLowerCase();
    const finishing: Offer[] = PROJECTS.filter((each) => {
      const prefix = each.prefix.toLowerCase();
      return word !== "" && prefix.startsWith(word) && prefix !== word;
    }).map((each) => ({ text: each.prefix, hint: each.name, project: true }));
    const project = PROJECTS.find((each) => each.prefix.toLowerCase() === word);
    const reference = REFERENCE.exec(word);
    const named = PROJECTS.find(
      (each) => each.prefix.toLowerCase() === reference?.[1],
    );
    const card = TASKS.find((task) => task.id === Number(reference?.[2]));
    const cardJump = (prefix: string, task: (typeof TASKS)[number]): Offer => ({
      text: `${prefix}${task.id}`,
      hint: task.title,
      href: `#${prefix}${task.id}`,
      project: false,
    });
    const places: Offer[] =
      project !== undefined
        ? [
            {
              text: project.name,
              hint: project.prefix,
              href: `#${project.prefix}`,
              project: true,
            },
            ...TASKS.slice(0, 3).map((task) => cardJump(project.prefix, task)),
          ]
        : named !== undefined && card !== undefined
          ? [cardJump(named.prefix, card)]
          : [];
    // Where a jump lands is the app's; here the box empties, as a page left
    // behind would.
    const go = () => setValue("");
    return (
      <QueryBox
        {...args}
        value={value}
        busy={busy}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        sources={[
          {
            id: "prefix",
            matched: finishing.length > 0,
            rows: finishing,
            key: (each) => each.text,
            completes: true,
            apply: (each) => ({ value: each.text, caret: each.text.length }),
            render: (each, option) => (
              <button type="button" {...option}>
                <FolderIcon
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <span className="truncate font-mono text-ui-sm">
                  {each.text}
                </span>
                <span className="truncate text-muted-foreground text-ui-sm">
                  {each.hint}
                </span>
              </button>
            ),
          },
          {
            id: "jump",
            matched: places.length > 0,
            rows: places,
            key: (jump) => jump.href ?? jump.text,
            render: (jump, option) => {
              const Icon = jump.project ? FolderIcon : SquareDotIcon;
              return (
                <a
                  {...option}
                  href={jump.href}
                  onClick={(event) => {
                    if (!isPlainClick(event)) return;
                    event.preventDefault();
                    option.onClick();
                  }}
                >
                  <Icon
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <span
                    className={
                      jump.project
                        ? "truncate"
                        : "shrink-0 font-mono text-ui-sm"
                    }
                  >
                    {jump.text}
                  </span>
                  <span className="truncate text-muted-foreground text-ui-sm">
                    {jump.hint}
                  </span>
                </a>
              );
            },
          },
        ]}
        onSubmit={(query, submission) => {
          args.onSubmit(query, submission);
          if (submission.from !== "input") return go();
          // A pasted reference is looked up first; any other text names
          // nothing here, and Enter on it does nothing.
          if (!REFERENCE.test(query)) return false;
          setBusy(true);
          setTimeout(() => {
            setBusy(false);
            go();
          }, 800);
        }}
      />
    );
  },
};

/**
 * Slash commands beside the search. Type `/` for the commands, each with
 * what it is set to now; `/so` and Tab or Enter writes `/sort ` in, and
 * Enter on a value, or on `/board`, runs it and empties the box. Tab only
 * ever writes in. `/sort newest` while the list is already newest first,
 * `/sort nope`, `/srot`: Enter says in the panel why nothing ran. A word
 * names its commands too, with the slash or without: `oldest` and `/old`
 * offer `/sort oldest`. A command run is kept with the past queries, drawn
 * as a command.
 */
export const Commands: Story = {
  args: { commandsLabel: "Commands" },
  parameters: {
    docs: { source: { code: commandsSource, language: "tsx" } },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    const [sort, setSort] = useState<Sort>("newest");
    const [view, setView] = useState<View>("list");
    const commands = useMemo(() => listCommands(sort, view), [sort, view]);
    const [entries, setEntries] = useState<readonly QueryHistoryEntry[]>([
      { q: "/sort oldest", t: 2 },
      ...INITIAL_HISTORY.slice(0, 1),
    ]);
    const record = (q: string) =>
      setEntries((all) => [
        { q, t: Date.now() },
        ...all.filter((e) => e.q.toLowerCase() !== q.toLowerCase()),
      ]);
    return (
      <QueryBox
        {...args}
        value={value}
        commands={commands}
        history={{
          entries,
          remove: (query) =>
            setEntries((all) => all.filter((e) => e.q !== query)),
        }}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        onCommand={(command, line) => {
          if (command.kind === "sort") setSort(command.sort);
          else setView(command.view);
          record(line);
          args.onCommand?.(command, line);
        }}
        onSubmit={(query, submission) => {
          if (query !== "") record(query);
          args.onSubmit(query, submission);
        }}
      />
    );
  },
};

/**
 * Each source's rows under its own heading: type `re` for the projects and
 * the issues whose names it begins. The past queries it begins come last,
 * under `historyLabel`; an empty box lists them bare, as there is no other
 * group to tell them from. A screen reader hears each heading as the name
 * of its group.
 */
export const Groups: Story = {
  args: { historyLabel: "Recent" },
  parameters: {
    docs: { source: { code: groupsSource, language: "tsx" } },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    return (
      <QueryBox
        {...args}
        value={value}
        history={{
          entries: [{ q: "release notes", t: 1 }],
          remove: () => {},
        }}
        sources={[
          placeSource("projects", "Projects", placesFor(PROJECT_PLACES, value)),
          placeSource("issues", "Issues", placesFor(ISSUE_PLACES, value)),
        ]}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        onSubmit={(query, submission) => {
          if (submission.from === "row") setValue("");
          args.onSubmit(query, submission);
        }}
      />
    );
  },
};

/**
 * What the app's own search is doing, as a line in the panel. This one
 * answers after half a second: type `deploy` and the panel says
 * `Searching…` until the issues arrive, or `xyzzy` for `Nothing matches`.
 * With rows the line comes after them. A screen reader hears the line, and
 * the count once typing rests, from a live region outside the panel. The
 * rows are what the search found, so `countLabel` counts issues.
 */
export const Status: Story = {
  args: {
    schema: NO_SYNTAX,
    providers: {},
    renderSubmitRow: undefined,
    countLabel: (n) => (n === 1 ? "1 issue" : `${n} issues`),
    inputProps: { "aria-label": "Go to an issue", placeholder: "Go to…" },
  },
  parameters: {
    docs: { source: { code: statusSource, language: "tsx" } },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    const [found, setFound] = useState<{ for: string; rows: Place[] }>({
      for: "",
      rows: [],
    });
    useEffect(() => {
      const timer = setTimeout(
        () => setFound({ for: value, rows: placesFor(ISSUE_PLACES, value) }),
        500,
      );
      return () => clearTimeout(timer);
    }, [value]);
    const typed = value.trim();
    const rows = found.for === value ? found.rows : [];
    const status =
      typed === ""
        ? undefined
        : found.for !== value
          ? "Searching…"
          : rows.length === 0
            ? `Nothing matches “${typed}”.`
            : undefined;
    return (
      <QueryBox
        {...args}
        value={value}
        status={status}
        sources={[placeSource("issues", "Issues", rows)]}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        onSubmit={(query, submission) => {
          args.onSubmit(query, submission);
          if (submission.from !== "row") return false;
          setValue("");
        }}
      />
    );
  },
};

/**
 * A box with no query of its own to submit, only places to go: while a
 * word is typed the first row is highlighted, so Enter goes there. Type
 * `rel` and press Enter. Up stays on the first row; after a space, waiting
 * for the next word, nothing is highlighted.
 */
export const HighlightFirst: Story = {
  args: {
    schema: NO_SYNTAX,
    providers: {},
    renderSubmitRow: undefined,
    highlightFirst: true,
    inputProps: { "aria-label": "Go to", placeholder: "Go to…" },
  },
  parameters: {
    docs: { source: { code: highlightFirstSource, language: "tsx" } },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    return (
      <QueryBox
        {...args}
        value={value}
        sources={[
          placeSource("projects", "Projects", placesFor(PROJECT_PLACES, value)),
          placeSource("issues", "Issues", placesFor(ISSUE_PLACES, value)),
        ]}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        onSubmit={(query, submission) => {
          args.onSubmit(query, submission);
          if (submission.from !== "row") return false;
          setValue("");
        }}
      />
    );
  },
};

/**
 * The panel set in the flow below the box rather than over the page, as
 * wide as the box and with no frame of its own: for a box in a sheet or a
 * narrow pane, where a floating panel would reach past the edge. Whatever
 * holds the box scrolls it.
 */
export const InlinePanel: Story = {
  args: { panel: "inline" },
  decorators: [withWidth("max-w-xs")],
  parameters: {
    docs: { source: { code: inlineSource, language: "tsx" } },
  },
};

/** The closed boxes of `Matrix`, by name, each holding the query it draws. */
const MATRIX_VALUES = {
  "Valid and invalid values":
    "is:open is:opne label:kind:bug,area:web, label:nope",
  "Negated, special and unknown values":
    "-label:area:ui assignee:@me assignee:alice flaky",
  "Brace groups": "label:{kind:bug,nope} label:{area:web,area:ui}",
  "Shell quoting": `label:"In Progress" label:area\\:web label:'kind:bug'`,
  "A command and its argument": "/sort oldest",
  "A command's invalid argument": "/sort sideways",
  "No glass": "flaky test",
  Disabled: "is:closed label:area:web",
};

/** The list's commands as it stands in the matrices: newest first, as a list. */
const MATRIX_COMMANDS = listCommands("newest", "list");

/** The matrices' past queries: a command run among them, drawn as one. */
const MATRIX_HISTORY: readonly QueryHistoryEntry[] = [
  { q: "/sort oldest", t: 4 },
  ...INITIAL_HISTORY,
];

/**
 * The members, answered at once: a panel a play opens has its rows when the
 * play ends, where the fixtures' search answers after a wait. `@me` is left
 * to the schema, so its row keeps the box's own icon.
 */
const MEMBERS: readonly MemberOption[] = [
  { value: "alice", hint: "Alice", login: "alice" },
  { value: "bot-one", hint: "a bot", login: "bot-one" },
  { value: "claude-agent", hint: "an agent", login: "claude-agent" },
  { value: "newcomer", hint: "joined this week", login: "newcomer" },
];
const AT_ONCE: ValueProviders = { ...PROVIDERS, member: { options: MEMBERS } };

/**
 * A value row as the matrices draw it: a label as its chip, checked when the
 * query already holds it, and a member with their avatar, an agent's wearing
 * a badge.
 */
function drawValue(
  { option, key, spec }: CompletionValue,
  query: string,
): ValueRowContent | undefined {
  if (spec.kind !== "named") return;
  if (spec.source === "label") {
    const { color } = option as LabelOption;
    const held = query
      .split(/\s+/)
      .some((word) => word.replace(/^-/, "") === `${key}:${option.value}`);
    return {
      body: (
        <Badge variant="marker" color={color}>
          {option.value}
        </Badge>
      ),
      ...(held
        ? { trailing: <CheckIcon role="img" aria-label="in use" /> }
        : {}),
    };
  }
  if (spec.source === "member" && "login" in option) {
    const { login } = option as MemberOption;
    return {
      leading: (
        <Avatar size="sm">
          <AvatarFallback>{login.slice(0, 1).toUpperCase()}</AvatarFallback>
          {AGENTS.has(login) && (
            <AvatarBadge>
              <BotIcon />
            </AvatarBadge>
          )}
        </Avatar>
      ),
    };
  }
}

/** A masthead round the box, as an app's header holds its search. */
const withMasthead: Decorator = (Story) => (
  <Masthead className="flex justify-end px-3 py-2.5">
    <Story />
  </Masthead>
);

/**
 * Closed boxes, one query in each, drawn in the mirror's colours: keys, the
 * `-`, `:` and `,` around values, a trailing comma, and values valid, special
 * (`@me`), invalid (`is:opne`, an enum value it does not know; `label:nope`,
 * a label it does not have; a brace group's worst alternative) and unknown
 * (`assignee:alice`, which only a search could answer); a shell-quoted box's
 * quotes and backslashes muted inside their values; a command with a valid
 * argument and one with an invalid one; a box without its glass, and one
 * disabled.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: function Render(args) {
    const [values, setValues] = useState(MATRIX_VALUES);
    // Each box keeps its own text, so every one of them can still be typed in.
    const box = (label: keyof typeof MATRIX_VALUES) => ({
      value: values[label],
      onValueChange: (next: string) => {
        setValues((all) => ({ ...all, [label]: next }));
        args.onValueChange(next);
      },
      inputProps: { "aria-label": label },
    });
    return (
      <div className="flex flex-col gap-3">
        <QueryBox {...args} {...box("Valid and invalid values")} />
        <QueryBox {...args} {...box("Negated, special and unknown values")} />
        <QueryBox {...args} {...box("Brace groups")} />
        <QueryBox {...args} {...box("Shell quoting")} schema={SCHEMAS.shell} />
        <QueryBox
          {...args}
          {...box("A command and its argument")}
          commands={MATRIX_COMMANDS}
          onCommand={(command, line) => args.onCommand?.(command, line)}
        />
        <QueryBox
          {...args}
          {...box("A command's invalid argument")}
          commands={MATRIX_COMMANDS}
          onCommand={(command, line) => args.onCommand?.(command, line)}
        />
        <QueryBox {...args} {...box("No glass")} leading={undefined} />
        <QueryBox
          {...args}
          {...box("Disabled")}
          inputProps={{ "aria-label": "Disabled", disabled: true }}
        />
      </div>
    );
  },
};

/** `Matrix` in a part of the page read from the right: the glass is there, and a query reads by what is typed. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  render: Matrix.render,
  decorators: [withRtl],
};

/**
 * Value rows open under `assignee:`, the second highlighted: `@me` in the
 * box's own icon and text, the members with their avatars, the agents'
 * wearing a badge, each with its hint; then a past query the value begins,
 * and the submit row.
 */
export const MatrixCompletions: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  // Shared by the matrices that open a panel: providers that answer at once,
  // the list's commands, a past command among the queries, and the projects
  // as a labelled source, every one while the box is empty.
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    const [entries, setEntries] = useState(MATRIX_HISTORY);
    return (
      <QueryBox
        {...args}
        providers={AT_ONCE}
        value={value}
        commands={MATRIX_COMMANDS}
        history={{
          entries,
          remove: (query) =>
            setEntries((all) => all.filter((e) => e.q !== query)),
        }}
        sources={[
          placeSource(
            "projects",
            "Projects",
            value.trim() === ""
              ? PROJECT_PLACES
              : placesFor(PROJECT_PLACES, value),
          ),
        ]}
        renderValue={(drawn) => drawValue(drawn, value)}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange(next);
        }}
        onCommand={(command, line) => args.onCommand?.(command, line)}
      />
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole("combobox", { name: "Search" }),
      "assignee:",
    );
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await canvas.findByRole("option", { name: /^alice/, selected: true });
  },
};

/**
 * An empty box's panel: the projects under their heading, the past queries
 * under `historyLabel`, each a link (`queryHref`) with its ×, the first
 * highlighted, its × up under a pointer that hovers; the submit row, and
 * the keys.
 */
export const MatrixHistory: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    historyLabel: "Recent",
    queryHref: (query) => `#q=${encodeURIComponent(query)}`,
  },
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas, userEvent }) => {
    (await canvas.findByRole("combobox", { name: "Search" })).focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    // The testing library drops the space between a name's pieces, which a browser keeps.
    await canvas.findByRole("option", {
      name: /^\/sort ?oldest$/,
      selected: true,
    });
  },
};

/**
 * `/` typed: every command's name with what it is set to now, `/list`, which
 * would change nothing, disabled and highlighted with why as its hint; the
 * past command after them, drawn as a command, and the submit row.
 */
export const MatrixCommands: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole("combobox", { name: "Search" }),
      "/",
    );
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    await canvas.findByRole("option", { name: /^\/list/, selected: true });
  },
};

/**
 * The status line alone, the panel's whole answer: Enter on `/nope` in a
 * box without a submit row, which names no command.
 */
export const MatrixStatus: Story = {
  tags: ["edge", "!autodocs"],
  args: { renderSubmitRow: undefined },
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole("combobox", { name: "Search" }),
      "/nope{Enter}",
    );
    // Read out from the live region once typing rests; waited for, so the
    // box's words are settled when the play ends.
    await waitFor(() =>
      expect(
        canvas
          .getAllByRole("status")
          .map((each) => each.textContent)
          .join(""),
      ).toMatch(/^No command \/nope/),
    );
  },
};

/**
 * The status line after rows: Enter on `/list`, which would change nothing,
 * says why under its disabled row and the submit row.
 */
export const MatrixStatusAfterRows: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole("combobox", { name: "Search" }),
      "/list{Enter}",
    );
    await waitFor(() =>
      expect(
        canvas
          .getAllByRole("status")
          .map((each) => each.textContent)
          .join(""),
      ).toBe("Already a list."),
    );
  },
};

/**
 * The panel centred on the box, under a second `label:`: each label as its
 * chip, the one the query holds checked, one with its hint, and the submit
 * row.
 */
export const MatrixPanelCentered: Story = {
  tags: ["edge", "!autodocs"],
  args: { listAlign: "centered" },
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole("combobox", { name: "Search" }),
      "label:kind:bug label:",
    );
    await canvas.findByRole("option", {
      name: "Search for “label:kind:bug label:”",
    });
  },
};

/**
 * The panel grown back from the box's end, under a word that names a
 * command: the command under `commandsLabel`, the submit row, and the past
 * command under `historyLabel`.
 */
export const MatrixPanelEnd: Story = {
  tags: ["edge", "!autodocs"],
  args: { listAlign: "end", commandsLabel: "Commands", historyLabel: "Recent" },
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole("combobox", { name: "Search" }),
      "oldest",
    );
    await canvas.findByRole("option", { name: "Search for “oldest”" });
  },
};

/**
 * The panel in the flow below a narrow box, with no frame of its own, under
 * `a`: a project under its heading, the key it begins, the past queries
 * that begin with it and hold it, and the submit row between them.
 */
export const MatrixPanelInline: Story = {
  tags: ["edge", "!autodocs"],
  args: { panel: "inline" },
  decorators: [withWidth("max-w-xs")],
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole("combobox", { name: "Search" }),
      "a",
    );
    await canvas.findByRole("option", { name: "Search for “a”" });
  },
};

/**
 * A box on a masthead, its panel dropped over the page under `label:`, drawn
 * on the page's colours again: the labels as their chips, the first
 * highlighted, the submit row, and the past queries that hold the key.
 */
export const MatrixOnMasthead: Story = {
  tags: ["edge", "!autodocs"],
  args: { listAlign: "end", className: "w-64" },
  decorators: [withMasthead],
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole("combobox", { name: "Search" }),
      "label:",
    );
    await userEvent.keyboard("{ArrowDown}");
    await canvas.findByRole("option", { name: /^kind:bug/, selected: true });
  },
};

/**
 * On a phone, an empty box's panel: rows a finger's height, the projects and
 * the past queries under their headings, each query's × shown, as nothing
 * hovers, the submit row, and the keys.
 */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: { historyLabel: "Recent" },
  parameters: { docs: { story: { inline: false } } },
  render: MatrixCompletions.render,
  play: async ({ canvas }) => {
    (await canvas.findByRole("combobox", { name: "Search" })).focus();
    await canvas.findByRole("option", { name: "All issues" });
  },
};
