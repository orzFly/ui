import type { CompletionValue } from "@orz/query";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { Masthead } from "@orz/ui/components/masthead";
import { QueryBox, type ValueRowContent } from "@orz/ui/components/query-box";
import { useQueryHistory } from "@orz/ui/hooks/use-query-history";
import { clsx } from "clsx";
import {
  KeyboardIcon,
  MailIcon,
  PanelLeftIcon,
  SearchIcon,
  SquarePenIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ActionButton } from "./keys.tsx";
import { placeHref } from "./location.ts";
import {
  DEFAULT_QUERY,
  INBOX_LABEL_COLORS,
  INBOX_ME,
  PROVIDERS,
  SCHEMA,
} from "./mailbox.ts";
import { Face, nameOf } from "./people.tsx";
import { PlaceLink } from "./sidebar.tsx";

/** A value offered in the search box, drawn as the rest of the mailbox draws it. */
function drawValue({
  option,
  spec,
}: CompletionValue): ValueRowContent | undefined {
  if (spec.kind !== "named") return undefined;
  if (spec.source === "label") {
    return {
      body: (
        <Badge variant="marker" color={INBOX_LABEL_COLORS[option.value]}>
          {option.value}
        </Badge>
      ),
    };
  }
  if (spec.source === "person")
    return { leading: <Face login={option.value} /> };
  return undefined;
}

/** The box that finds mail, and beside it, while it holds anything but the inbox, its way back. */
function MailSearch({
  query,
  onSearch,
  className,
}: {
  /** The search on screen, which the box follows. */
  query: string;
  onSearch: (query: string) => void;
  className?: string;
}) {
  const [value, setValue] = useState(query);
  useEffect(() => setValue(query), [query]);
  const history = useQueryHistory({
    storageKey: "orz-docs-mail-search-history",
    scope: "mail",
  });
  return (
    <div className={clsx("flex items-center gap-1", className)}>
      <QueryBox
        schema={SCHEMA}
        providers={PROVIDERS}
        value={value}
        onValueChange={setValue}
        history={history}
        queryHref={placeHref}
        // Recorded here, not in onSearch, which the sidebar's folders call
        // too: opening a folder searches nothing the reader typed.
        onSubmit={(submitted) => {
          history.record(submitted);
          onSearch(submitted);
        }}
        renderSubmitRow={(submitted, option) => (
          <div {...option}>
            <SearchIcon
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <span className="truncate">
              {submitted === "" ? "All mail" : `Search for “${submitted}”`}
            </span>
          </div>
        )}
        renderValue={drawValue}
        listAlign="start"
        leading={<SearchIcon />}
        inputProps={{
          "aria-label": "Search mail",
          placeholder: "Search, or try is:unread…",
        }}
        className="min-w-0 flex-1"
      />
      {query !== DEFAULT_QUERY && (
        <ActionButton label="Clear search" asChild>
          <PlaceLink query={DEFAULT_QUERY} onShow={onSearch}>
            <XIcon />
          </PlaceLink>
        </ActionButton>
      )}
    </div>
  );
}

/** Whose mail it is, and the keys it answers to. */
export function Account({ onKeys }: { onKeys: () => void }) {
  return (
    <>
      <ActionButton label="Keyboard shortcuts" onClick={onKeys}>
        <KeyboardIcon />
      </ActionButton>
      <span className="flex items-center gap-2 font-medium">
        <Avatar size="sm" aria-hidden>
          <AvatarFallback>
            {nameOf(INBOX_ME).slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        {nameOf(INBOX_ME)}
      </span>
    </>
  );
}

/** The app's name, over its folders. */
export function Brand({ className }: { className?: string }) {
  return (
    <p
      className={clsx(
        "flex items-center gap-2.5 font-semibold text-title",
        className,
      )}
    >
      <span className="grid size-6.5 shrink-0 place-content-center rounded-control bg-primary text-primary-foreground">
        <MailIcon className="size-4" />
      </span>
      Mail
    </p>
  );
}

/**
 * The bar across the window: the app's name over the folders, then what finds mail and what writes
 * it, over the list they act on, and the account at the end. On a phone the name and the account
 * wait in the folders' drawer.
 */
export function MailBar({
  query,
  onSearch,
  onCompose,
  onKeys,
  onMenu,
  className,
}: {
  query: string;
  onSearch: (query: string) => void;
  onCompose: () => void;
  onKeys: () => void;
  /** Opens the folders, where a phone has no room for them. */
  onMenu: () => void;
  className?: string;
}) {
  return (
    <Masthead asChild>
      <header
        className={clsx(
          "flex shrink-0 items-center gap-2 px-2 py-2.5 md:pr-3.5 md:pl-0",
          className,
        )}
      >
        {/* As wide as the folders under it, and the search's start on the list's. */}
        <Brand className="w-[calc(var(--mail-side)+0.5rem)] shrink-0 overflow-hidden whitespace-nowrap pl-4 max-md:hidden max-xl:gap-10" />
        <ActionButton label="Folders" className="md:hidden" onClick={onMenu}>
          <PanelLeftIcon />
        </ActionButton>
        <MailSearch
          query={query}
          onSearch={onSearch}
          className="min-w-0 max-md:flex-1 md:w-[max(15rem,calc(var(--mail-column)-9rem))]"
        />
        <Button
          size="icon"
          aria-label="Compose"
          className="md:hidden"
          onClick={onCompose}
        >
          <SquarePenIcon />
        </Button>
        <Button className="max-md:hidden" onClick={onCompose}>
          <SquarePenIcon />
          Compose
        </Button>
        <div className="ml-auto flex items-center gap-2 max-md:hidden">
          <Account onKeys={onKeys} />
        </div>
      </header>
    </Masthead>
  );
}
