import {
  type LabelOption,
  type MemberOption,
  PROVIDERS,
  QUALIFIERS,
} from "@orz/fixtures/query.ts";
import { TASKS } from "@orz/fixtures/tasks.ts";
import { type CompiledQuerySchema, defineQuerySchema } from "@orz/query";
import { Avatar, AvatarBadge, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { QueryBox } from "@orz/ui/components/query-box";
import {
  type QueryHistoryEntry,
  useQueryHistory,
} from "@orz/ui/hooks/use-query-history";
import { isPlainClick } from "@orz/ui/lib/link";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BotIcon, FolderIcon, SearchIcon, SquareDotIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { fn } from "storybook/test";
import { withWidth } from "./decorators.tsx";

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
  },
  argTypes: {
    schema: { control: false },
    providers: { control: false },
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
