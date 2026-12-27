import type { CompletionValue } from "@orz/query";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { Masthead } from "@orz/ui/components/masthead";
import { QueryBox, type ValueRowContent } from "@orz/ui/components/query-box";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import { useQueryHistory } from "@orz/ui/hooks/use-query-history";
import { clsx } from "clsx";
import {
  BellIcon,
  KeyboardIcon,
  PanelLeftIcon,
  RocketIcon,
  SearchIcon,
  SettingsIcon,
} from "lucide-react";
import { memo, useState } from "react";
import {
  ENVS,
  type Env,
  PROVIDERS,
  type Release,
  SCHEMA,
  SEARCH_HISTORY_KEY,
  STATUS_LABEL,
  TAG_COLOR,
  type Tag,
} from "./data.ts";
import { KEYS, printed } from "./keys.tsx";
import type { Section } from "./location.ts";
import {
  IconButton,
  PersonAvatar,
  PlaceLink,
  useNavigation,
} from "./parts.tsx";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "releases", label: "Releases" },
  { id: "services", label: "Services" },
  { id: "incidents", label: "Incidents" },
];

function drawValue({
  option,
  spec,
}: CompletionValue): ValueRowContent | undefined {
  if (spec.kind !== "named") return undefined;
  if (spec.source === "tag") {
    return {
      body: (
        <Badge variant="marker" color={TAG_COLOR[option.value as Tag]}>
          {option.value}
        </Badge>
      ),
    };
  }
  if (spec.source === "person") {
    return { leading: <PersonAvatar login={option.value} /> };
  }
  return undefined;
}

/** The release search: one string, qualifiers and words, kept in the console's address. */
export function ReleaseSearch({ className }: { className?: string }) {
  const { place, hrefOf, open } = useNavigation();
  const [value, setValue] = useState(place.q);
  const [was, setWas] = useState(place.q);
  if (place.q !== was) {
    setWas(place.q);
    setValue(place.q);
  }
  const history = useQueryHistory({
    storageKey: SEARCH_HISTORY_KEY,
    scope: "releases",
  });
  const results = (q: string) => ({
    ...place,
    section: "releases" as const,
    q,
  });
  return (
    <QueryBox
      schema={SCHEMA}
      providers={PROVIDERS}
      value={value}
      onValueChange={setValue}
      history={history}
      queryHref={(q) => hrefOf(results(q))}
      onSubmit={(q) => {
        if (q.trim() !== "") history.record(q);
        open(results(q));
      }}
      renderSubmitRow={(q, option) => (
        <div {...option}>
          <SearchIcon
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <span className="truncate">
            {q === "" ? "Every release" : `Search for “${q}”`}
          </span>
        </div>
      )}
      renderValue={drawValue}
      leading={<SearchIcon />}
      inputProps={{
        "aria-label": "Search releases",
        placeholder: "Search, or try is:failed env:prod",
      }}
      className={className}
    />
  );
}

/** What went wrong lately: each failed or rolled-back release, a link to it. */
function Notifications({ releases }: { releases: readonly Release[] }) {
  const { place } = useNavigation();
  const recent = releases
    .filter((each) => each.status === "failed" || each.status === "rolled-back")
    .slice(0, 5);
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Notifications, ${recent.length}`}
              className="max-sm:hidden"
            >
              <BellIcon />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Notifications</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Needs a look</DropdownMenuLabel>
        {recent.map((each) => (
          <DropdownMenuItem key={each.id} asChild>
            <PlaceLink
              to={{ ...place, section: "releases", release: each.id }}
              className="grid"
            >
              <span className="truncate">
                {each.service} {each.version} · {STATUS_LABEL[each.status]}
              </span>
              <span className="truncate text-muted-foreground text-ui-sm">
                {each.title}
              </span>
            </PlaceLink>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The console's bar: its sections as a line of tabs laid on the bar's rule, the search and the
 * account at the end.
 */
export const TopBar = memo(function TopBar({
  releases,
  incidents,
  defaultEnv,
  onDefaultEnv,
  onMenu,
  onSettings,
  onShortcuts,
  sidebar,
  className,
}: {
  releases: readonly Release[];
  /** How many incidents are open: the Incidents tab's badge, none at 0. */
  incidents: number;
  defaultEnv: Env;
  onDefaultEnv: (env: Env) => void;
  onMenu: () => void;
  onSettings: () => void;
  onShortcuts: () => void;
  /**
   * Whether the places stand in a sidebar beside the list, so Places has nothing to open. Left
   * out, the screen decides: from xl up.
   */
  sidebar?: boolean;
  className?: string;
}) {
  const { place } = useNavigation();
  return (
    <Masthead
      asChild
      className={clsx(
        "flex items-center gap-2 px-2 md:gap-4 md:px-3",
        className,
      )}
    >
      <header>
        {sidebar !== true && (
          <IconButton
            label="Places"
            className={clsx(sidebar === undefined && "xl:hidden")}
            onClick={onMenu}
          >
            <PanelLeftIcon />
          </IconButton>
        )}
        <TabNav aria-label="Sections" className="min-w-0">
          {SECTIONS.map(({ id, label }) => (
            <TabNavLink key={id} current={id === place.section} asChild>
              <PlaceLink to={{ ...place, section: id }}>
                {label}
                {id === "incidents" && incidents > 0 && (
                  <Badge intent="danger" className="ml-1">
                    {incidents}
                  </Badge>
                )}
              </PlaceLink>
            </TabNavLink>
          ))}
        </TabNav>
        <div className="ml-auto flex min-w-0 items-center gap-1 py-1 md:flex-1 md:justify-end">
          <ReleaseSearch className="max-w-md flex-1 max-md:hidden" />
          <Notifications releases={releases} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Account"
                className="rounded-full"
              >
                <PersonAvatar login="alice" online />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="grid gap-0.5">
                <span>Alice</span>
                <span className="font-normal text-muted-foreground text-ui-sm">
                  alice@app.example
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <RocketIcon />
                    Deploy to by default
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-44">
                    <DropdownMenuRadioGroup
                      value={defaultEnv}
                      onValueChange={(env) => onDefaultEnv(env as Env)}
                    >
                      {ENVS.map((env) => (
                        <DropdownMenuRadioItem key={env} value={env}>
                          {env}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuItem onSelect={onSettings}>
                  <SettingsIcon />
                  Settings…
                  <DropdownMenuShortcut>
                    {printed(KEYS.settings.key)}
                  </DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onShortcuts}>
                  <KeyboardIcon />
                  Keyboard shortcuts
                  <DropdownMenuShortcut>
                    {printed(KEYS.help.key)}
                  </DropdownMenuShortcut>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </Masthead>
  );
});
