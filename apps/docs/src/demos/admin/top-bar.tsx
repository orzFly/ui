import { PEOPLE } from "@orz/fixtures/workspace.ts";
import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { Pane } from "@orz/ui/components/pane";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import {
  CheckIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  UserIcon,
} from "lucide-react";
import { hrefOf } from "../../routes.ts";
import { WorkspaceMark } from "../workspace-mark.tsx";
import { DEFAULT_SECTION, SECTIONS } from "./location.ts";
import { PersonAvatar, PlaceLink, useAdmin } from "./parts.tsx";
import { ME } from "./state.ts";

// Absolute, so a prerendered link carries the base.
const SIGN_OUT = `${hrefOf("/demos/sign-in/", import.meta.env.BASE_URL)}?from=sign-out`;
const PROFILE = `${hrefOf("/demos/settings/", import.meta.env.BASE_URL)}#profile`;

const known = (section: string) => SECTIONS.some(({ id }) => id === section);

/** The workspaces, each a link to the same section of it; on a phone the trigger is the mark alone. */
function WorkspaceSwitcher() {
  const { state, place, workspace } = useAdmin();
  const section = known(place.section) ? place.section : DEFAULT_SECTION;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="gap-2 px-1.5">
          {workspace ? (
            <>
              <WorkspaceMark name={workspace.name} size="sm" />
              <span className="max-w-40 truncate font-semibold max-md:sr-only">
                {workspace.name}
              </span>
            </>
          ) : (
            <span className="font-semibold">Workspaces</span>
          )}
          <ChevronsUpDownIcon className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {Object.values(state).map((each) => (
          <DropdownMenuItem key={each.id} asChild>
            <PlaceLink
              to={{ workspace: each.id, section }}
              aria-current={each.id === workspace?.id ? "page" : undefined}
            >
              <WorkspaceMark name={each.name} size="sm" />
              <span className="truncate">{each.name}</span>
              {each.id === workspace?.id && (
                <CheckIcon className="ml-auto" aria-hidden />
              )}
            </PlaceLink>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AccountMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Account">
          <PersonAvatar login={ME} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal text-muted-foreground">
          {PEOPLE[ME].email}
        </DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <a href={PROFILE}>
            <UserIcon />
            Your profile
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href={SIGN_OUT}>
            <LogOutIcon />
            Sign out
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The bar across the admin: the workspace, its sections as a line of tabs laid on the bar's
 * rule, and the account at the end.
 */
export function TopBar() {
  const { place, workspace } = useAdmin();
  return (
    <Pane purpose="banner" edge="bottom" asChild>
      <header className="flex shrink-0 items-stretch gap-1 px-2 md:gap-3">
        <div className="flex shrink-0 items-center py-1.5">
          <WorkspaceSwitcher />
        </div>
        {workspace && (
          <TabNav aria-label="Sections" className="min-w-0">
            {SECTIONS.map(({ id, label }) => (
              <TabNavLink key={id} current={id === place.section} asChild>
                <PlaceLink to={{ workspace: place.workspace, section: id }}>
                  {label}
                </PlaceLink>
              </TabNavLink>
            ))}
          </TabNav>
        )}
        <div className="ml-auto flex shrink-0 items-center">
          <AccountMenu />
        </div>
      </header>
    </Pane>
  );
}
