import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import {
  NavList,
  NavListCount,
  NavListGroup,
  NavListGroupContent,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "@orz/ui/components/nav-list";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import { isPlainClick } from "@orz/ui/lib/link";
import {
  ArchiveIcon,
  FileTextIcon,
  InboxIcon,
  type LucideIcon,
  SendIcon,
  StarIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react";
import type { ComponentProps } from "react";
import { placeHref } from "./location.ts";
import { INBOX_LABEL_COLORS, INBOX_LABELS } from "./mailbox.ts";

/** A place in the sidebar: a folder or a filter, each no more than a saved search. */
interface Place {
  query: string;
  title: string;
  Icon: LucideIcon;
  /** What the place holds and how something gets there, for when it holds nothing. */
  empty: string;
}

export const PLACES: readonly Place[] = [
  {
    query: "in:inbox",
    title: "Inbox",
    Icon: InboxIcon,
    empty: "New mail lands here. Archive what you have dealt with.",
  },
  {
    query: "is:starred",
    title: "Starred",
    Icon: StarIcon,
    empty: "Star a conversation to find it here later.",
  },
  {
    query: "in:sent",
    title: "Sent",
    Icon: SendIcon,
    empty: "Every message you send is kept here.",
  },
  {
    query: "in:drafts",
    title: "Drafts",
    Icon: FileTextIcon,
    empty: "A message you close without sending waits here.",
  },
  {
    query: "in:archive",
    title: "Archive",
    Icon: ArchiveIcon,
    empty: "Archived conversations leave the inbox and wait here.",
  },
  {
    query: "in:trash",
    title: "Trash",
    Icon: Trash2Icon,
    empty: "Deleted conversations wait here until you delete them forever.",
  },
];

export interface SidebarProps {
  /** The search on screen, to mark the place it is. */
  query: string;
  /** Unread or waiting counts beside a place, by its query. */
  counts: Readonly<Record<string, number>>;
  onShow: (query: string) => void;
}

/** A place as a link, so it opens in a new tab too; a plain click stays in the app. */
export function PlaceLink({
  query,
  onShow,
  ...props
}: ComponentProps<"a"> & {
  query: string;
  onShow: (query: string) => void;
}) {
  return (
    <a
      {...props}
      href={placeHref(query)}
      onClick={(event) => {
        props.onClick?.(event);
        if (!isPlainClick(event)) return;
        event.preventDefault();
        onShow(query);
      }}
    />
  );
}

/** The folders and the labels: a wide screen's sidebar, and the phone's drawer. */
export function Sidebar({ query, counts, onShow }: SidebarProps) {
  return (
    <nav aria-label="Folders" className="min-h-0 flex-1 overflow-y-auto pt-1">
      <NavList>
        {PLACES.map(({ query: place, title, Icon }) => (
          <NavListItem key={place}>
            <NavListLink current={query === place} asChild>
              <PlaceLink query={place} onShow={onShow}>
                <Icon />
                {title}
                {(counts[place] ?? 0) > 0 && (
                  <NavListCount>{counts[place]}</NavListCount>
                )}
              </PlaceLink>
            </NavListLink>
          </NavListItem>
        ))}
      </NavList>
      <NavListGroup defaultOpen>
        <NavListHeading asChild>
          <h2>
            <NavListGroupToggle>Labels</NavListGroupToggle>
          </h2>
        </NavListHeading>
        <NavListGroupContent>
          <NavList>
            {INBOX_LABELS.map((label) => (
              <NavListItem key={label}>
                <NavListLink current={query === `label:${label}`} asChild>
                  <PlaceLink query={`label:${label}`} onShow={onShow}>
                    {/* Its square stands where a folder has its icon. */}
                    <Badge
                      variant="dot"
                      color={INBOX_LABEL_COLORS[label]}
                      className="gap-3.75 pl-1"
                    >
                      {label}
                    </Badge>
                  </PlaceLink>
                </NavListLink>
              </NavListItem>
            ))}
          </NavList>
        </NavListGroupContent>
      </NavListGroup>
    </nav>
  );
}

/** The sidebar folded to its icons, for a screen with room for the list and a thread but no more. */
export function Rail({ query, counts, onShow }: SidebarProps) {
  return (
    <div className="flex h-full flex-col items-center gap-1 pt-1 pb-3">
      <nav aria-label="Folders">
        <NavList className="gap-1 px-0">
          {PLACES.map(({ query: place, title, Icon }) => (
            <NavListItem key={place}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <NavListLink
                    asChild
                    current={query === place}
                    className="size-9 justify-center px-0"
                  >
                    <PlaceLink
                      query={place}
                      onShow={onShow}
                      aria-label={
                        counts[place] ? `${title}, ${counts[place]}` : title
                      }
                    >
                      <Icon />
                      {(counts[place] ?? 0) > 0 && (
                        <span
                          aria-hidden
                          className="absolute top-0.5 right-0.5 min-w-4 rounded-chip bg-primary px-1 text-ui-xs text-primary-foreground leading-4 tabular-nums"
                        >
                          {counts[place]}
                        </span>
                      )}
                    </PlaceLink>
                  </NavListLink>
                </TooltipTrigger>
                <TooltipContent side="right">{title}</TooltipContent>
              </Tooltip>
            </NavListItem>
          ))}
        </NavList>
      </nav>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-lg" aria-label="Labels">
                <TagIcon />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="right">Labels</TooltipContent>
        </Tooltip>
        <DropdownMenuContent side="right" align="start" className="w-40">
          <DropdownMenuLabel>Labels</DropdownMenuLabel>
          {INBOX_LABELS.map((label) => (
            <DropdownMenuItem
              key={label}
              onSelect={() => onShow(`label:${label}`)}
            >
              <Badge variant="marker" color={INBOX_LABEL_COLORS[label]}>
                {label}
              </Badge>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
