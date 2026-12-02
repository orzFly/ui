import { Avatar, AvatarBadge, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@orz/ui/components/hover-card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import { isPlainClick } from "@orz/ui/lib/link";
import { cn } from "@orz/ui/lib/utils";
import {
  type ComponentProps,
  createContext,
  type MouseEvent,
  useContext,
} from "react";
import {
  type Env,
  personOf,
  type Release,
  SERVICE_COLOR,
  type Service,
  STATUS_LABEL,
  type Status,
} from "./data.ts";
import { HOME, type Place, placeHref } from "./location.ts";

/** How the console's links reach a place: its address, and how a plain click goes there. */
export interface Navigation {
  place: Place;
  hrefOf: (place: Place) => string;
  /** Goes to `place`, asking first when the open release's plan has unsaved edits. */
  open: (place: Place) => void;
}

export const NavigationContext = createContext<Navigation>({
  place: HOME,
  hrefOf: placeHref,
  open: () => {},
});

export const useNavigation = () => useContext(NavigationContext);

/**
 * A link to a place in the console: the demo page's address for it, so a middle click or a
 * modified click opens it in a new tab, and a plain click goes there in place.
 */
export function PlaceLink({
  to,
  onClick,
  onShow,
  ...props
}: ComponentProps<"a"> & {
  to: Place;
  /** What a plain click does here besides going to `to`. */
  onShow?: () => void;
}) {
  const { hrefOf, open } = useNavigation();
  return (
    <a
      {...props}
      href={hrefOf(to)}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || !isPlainClick(event)) return;
        event.preventDefault();
        open(to);
        onShow?.();
      }}
    />
  );
}

/** The list narrowed to what a search finds, from wherever the reader is. */
export const searchFor = (q: string): Place => ({
  section: "releases",
  view: "all",
  q,
});

export function ServiceBadge({ service }: { service: Service }) {
  return (
    <Badge variant="marker" color={SERVICE_COLOR[service]}>
      {service}
    </Badge>
  );
}

const STATUS_BADGE = {
  live: { intent: "success" },
  rolling: { intent: "warning" },
  failed: { intent: "danger" },
  queued: { variant: "outline" },
  "rolled-back": { variant: "secondary" },
  superseded: { variant: "ghost" },
} as const satisfies Record<Status, ComponentProps<typeof Badge>>;

export function StatusBadge({ release }: { release: Release }) {
  return (
    <Badge
      {...STATUS_BADGE[release.status]}
      className={cn(
        "tabular-nums",
        release.status === "superseded" && "px-0 text-muted-foreground",
      )}
    >
      {STATUS_LABEL[release.status]}
      {release.status === "rolling" && ` ${release.rollout}%`}
    </Badge>
  );
}

/** The environment's own colour, as the team set it, before its name. */
export function EnvSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="size-2 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

export function EnvName({ env, color }: { env: Env; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <EnvSwatch color={color} />
      {env}
    </span>
  );
}

export function PersonAvatar({
  login,
  size = "sm",
  online = false,
}: {
  login: string;
  size?: "sm" | "default" | "lg";
  online?: boolean;
}) {
  return (
    <Avatar size={size} aria-hidden>
      <AvatarFallback>{login.slice(0, 1).toUpperCase()}</AvatarFallback>
      {online && <AvatarBadge className="bg-success" />}
    </Avatar>
  );
}

/**
 * Who shipped it: a link to the list of their releases, and a card on hover that says who they
 * are.
 */
export function Author({
  login,
  count,
  withName = false,
}: {
  login: string;
  /** Their releases in the list. */
  count: number;
  withName?: boolean;
}) {
  const person = personOf(login);
  if (!person) return null;
  const theirs = searchFor(`by:${login}`);
  return (
    <HoverCard openDelay={300} closeDelay={100}>
      <HoverCardTrigger asChild>
        <PlaceLink
          to={theirs}
          aria-label={withName ? undefined : person.name}
          className="flex w-fit max-w-full items-center gap-1.5 rounded-full outline-none focus-visible:focus-ring"
        >
          <PersonAvatar login={login} />
          {withName && <span className="truncate">{login}</span>}
        </PlaceLink>
      </HoverCardTrigger>
      <HoverCardContent className="w-64">
        <div className="flex gap-3">
          <PersonAvatar login={login} size="lg" />
          <div className="grid min-w-0 gap-0.5">
            <span className="truncate font-medium">{person.name}</span>
            <span className="truncate text-muted-foreground text-ui-sm">
              @{person.login} · {person.role}
            </span>
          </div>
        </div>
        <Button asChild variant="outline" size="sm" className="mt-3 w-full">
          <PlaceLink to={theirs}>
            {count === 1 ? "Their 1 release" : `Their ${count} releases`}
          </PlaceLink>
        </Button>
      </HoverCardContent>
    </HoverCard>
  );
}

/** An icon button, named by its tooltip. */
export function IconButton({
  label,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
