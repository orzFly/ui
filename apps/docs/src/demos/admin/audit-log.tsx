import {
  AUDIT_KIND_LABEL,
  AUDIT_KINDS,
  type AuditEntry,
} from "@orz/fixtures/workspace.ts";
import { Button } from "@orz/ui/components/button";
import { Card } from "@orz/ui/components/card";
import { EmptyState } from "@orz/ui/components/empty-state";
import {
  FilterMenu,
  MatchedText,
  matchText,
} from "@orz/ui/components/filter-menu";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import { Timestamp } from "@orz/ui/components/timestamp";
import { Toolbar, ToolbarSearch } from "@orz/ui/components/toolbar";
import { ChevronDownIcon, ScrollTextIcon, SearchXIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { PageHead, PersonAvatar, useAdmin, useWorkspace } from "./parts.tsx";
import { AUDIT_PAGE, LATENCY_MS } from "./state.ts";

interface Choice {
  id: string;
  label: string;
  lead?: ReactNode;
}

/** A toolbar button naming the filter and its value, over a menu that can be searched. */
function Pick({
  name,
  choices,
  value,
  onChange,
}: {
  name: string;
  /** The first is "any", the value it holds unless asked otherwise. */
  choices: Choice[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const label = choices.find((choice) => choice.id === value)?.label;
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={[
        {
          id: name,
          rows: choices.filter((choice) => matchText(choice.label, query)),
        },
      ]}
      selectedId={value}
      onSelect={(row) => onChange(row.id)}
      renderRow={(row, state) => (
        <span className="flex min-w-0 items-center gap-2">
          {row.lead}
          <MatchedText text={row.label} query={state.query} />
        </span>
      )}
      placeholder={`Filter ${name.toLowerCase()}…`}
      inputLabel={`Filter ${name.toLowerCase()}`}
      listLabel={name}
      align="start"
      className="w-56"
      toolbarLabel={name}
      toolbarValue={label}
      toolbarActive={value !== choices[0].id}
    >
      <Button variant="outline" size="sm" className="shrink-0">
        <span className="text-muted-foreground">{name}:</span>
        {label}
        <ChevronDownIcon className="text-muted-foreground" />
      </Button>
    </FilterMenu>
  );
}

const KINDS: Choice[] = [
  { id: "any", label: "Any" },
  ...AUDIT_KINDS.map((kind) => ({ id: kind, label: AUDIT_KIND_LABEL[kind] })),
];

function matches(
  entry: AuditEntry,
  { query, who, kind }: { query: string; who: string; kind: string },
) {
  const text = query.trim().toLowerCase();
  return (
    (who === "anyone" || entry.actor === who) &&
    (kind === "any" || entry.kind === kind) &&
    (text === "" ||
      entry.action.toLowerCase().includes(text) ||
      entry.actor.toLowerCase().includes(text) ||
      entry.ip.includes(text))
  );
}

/** Who did what and from where, newest first, a page at a time. */
export function AuditLog({ titleId }: { titleId: string }) {
  const ws = useWorkspace();
  const { dispatch } = useAdmin();
  const [query, setQuery] = useState("");
  const [who, setWho] = useState("anyone");
  const [kind, setKind] = useState("any");
  const [pending, setPending] = useState(false);
  const focusRequested = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const actors = [...new Set(ws.audit.map((entry) => entry.actor))].sort();
  const people: Choice[] = [
    { id: "anyone", label: "Anyone" },
    ...actors.map((login) => ({
      id: login,
      label: login,
      lead: <PersonAvatar login={login} />,
    })),
  ];
  const matching = ws.audit.filter((entry) =>
    matches(entry, { query, who, kind }),
  );
  const shown = matching.slice(0, ws.auditPages * AUDIT_PAGE);

  const loadMore = () => {
    if (pending) return;
    focusRequested.current = true;
    setPending(true);
    timer.current = setTimeout(() => {
      dispatch({ workspace: ws.id, type: "more-audit" });
      setPending(false);
    }, LATENCY_MS);
  };

  let body: ReactNode;
  if (ws.audit.length === 0) {
    body = (
      <EmptyState
        icon={ScrollTextIcon}
        title="No entries yet"
        className="py-10"
      />
    );
  } else if (matching.length === 0) {
    body = (
      <EmptyState
        icon={SearchXIcon}
        title="No entries match"
        action={
          <Button
            variant="outline"
            onClick={() => {
              setQuery("");
              setWho("anyone");
              setKind("any");
            }}
          >
            Clear filters
          </Button>
        }
        className="border-t py-10"
      />
    );
  } else {
    body = (
      <>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>What</TableHead>
              <TableHead className="@max-2xl:hidden">From</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="text-muted-foreground">
                  <Timestamp value={entry.at} />
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <PersonAvatar login={entry.actor} />
                    {entry.actor}
                  </span>
                </TableCell>
                <TableCell className="w-full whitespace-normal">
                  {entry.action}
                </TableCell>
                <TableCell className="font-mono text-muted-foreground @max-2xl:hidden">
                  {entry.ip}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {shown.length < matching.length && (
          <div className="border-t p-3">
            <LoadMoreFooter
              pending={pending}
              error={null}
              onLoadMore={loadMore}
              focusRequested={focusRequested}
            />
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <PageHead
        id={titleId}
        title="Audit log"
        facts={ws.audit.length > 0 && `${ws.audit.length} entries`}
      />
      <Card className="gap-0 py-0">
        {ws.audit.length > 0 && (
          <Toolbar
            pane={false}
            size="sm"
            aria-label="Audit log"
            className="gap-2 px-3 py-2"
          >
            <ToolbarSearch
              label="Search the audit log"
              placeholder="Search…"
              minWidth={140}
              maxWidth={260}
              value={query}
              onValueChange={setQuery}
            />
            <Pick name="Who" choices={people} value={who} onChange={setWho} />
            <Pick name="Kind" choices={KINDS} value={kind} onChange={setKind} />
          </Toolbar>
        )}
        {body}
      </Card>
    </>
  );
}
