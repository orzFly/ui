import {
  type Member,
  PEOPLE,
  ROLE_LABEL,
  ROLES,
  type Role,
} from "@orz/fixtures/workspace.ts";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { isPlainClick } from "@orz/ui/lib/link";
import { clsx } from "clsx";
import { ShieldCheckIcon, ShieldOffIcon } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
} from "react";
import { type Place, placeHref } from "./location.ts";
import type { Action, AdminState, WorkspaceState } from "./state.ts";

export interface AdminContextValue {
  state: AdminState;
  place: Place;
  /** The workspace in the address, undefined when it names none. */
  workspace: WorkspaceState | undefined;
  /** Goes to `place`, asking first when unsaved edits would be lost. */
  go: (place: Place) => void;
  /** Makes a change and says so in a toast, with Undo where the change can be taken back. */
  act: (action: Action, message: string) => void;
  /** Makes a change that says nothing: a load that has come in. */
  dispatch: (action: Action) => void;
}

export const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin outside Admin");
  return value;
}

/** The workspace on screen; for the parts drawn only when there is one. */
export function useWorkspace(): WorkspaceState {
  const { workspace } = useAdmin();
  if (!workspace) throw new Error("no workspace");
  return workspace;
}

/** A link to a place in the admin: a plain click goes there in place, any other is the browser's. */
export function PlaceLink({
  to,
  onClick,
  ...props
}: ComponentProps<"a"> & { to: Place }) {
  const { go } = useAdmin();
  return (
    <a
      {...props}
      href={placeHref(to)}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (!isPlainClick(event)) return;
        event.preventDefault();
        go(to);
      }}
    />
  );
}

export function PersonAvatar({
  login,
  size = "sm",
  className,
}: {
  login: string;
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  return (
    <Avatar
      size={size}
      shape={PEOPLE[login]?.agent ? "hexagon" : "circle"}
      aria-hidden
      className={className}
    >
      <AvatarFallback>{login.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

/** A member: avatar, login, a badge when it is an agent, and the address under it. */
export function Person({ login }: { login: string }) {
  const person = PEOPLE[login];
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar login={login} />
      <span className="grid min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium">{login}</span>
          {person?.agent && <Badge variant="outline">Agent</Badge>}
        </span>
        <span className="truncate text-muted-foreground text-ui-sm">
          {person?.email}
        </span>
      </span>
    </span>
  );
}

/** Whether a member signs in with a second step; Off in the warning colour. */
export function TwoStep({ on }: { on: boolean }) {
  return on ? (
    <span className="flex items-center gap-1.5">
      <ShieldCheckIcon className="size-4 text-success-ink" aria-hidden />
      On
    </span>
  ) : (
    <span className="flex items-center gap-1.5 text-warning-ink">
      <ShieldOffIcon className="size-4" aria-hidden />
      Off
    </span>
  );
}

/** A role picked from a Select; `owner` is offered only where `withOwner` is set. */
export function RoleSelect({
  value,
  onValueChange,
  withOwner,
  disabled,
  label,
  size = "sm",
  className,
  id,
}: {
  value: Role;
  onValueChange: (role: Role) => void;
  withOwner: boolean;
  disabled?: boolean;
  /** The name it is read by, where no label names it. */
  label?: string;
  size?: "sm" | "default";
  className?: string;
  id?: string;
}) {
  const roles = ROLES.filter(
    (role) => withOwner || role !== "owner" || value === "owner",
  );
  return (
    <Select
      value={value}
      onValueChange={(next) => onValueChange(next as Role)}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        size={size}
        aria-label={label}
        className={clsx("min-w-24", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {roles.map((role) => (
          <SelectItem key={role} value={role}>
            {ROLE_LABEL[role]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * The page's title line, standing on the ground over its modules: the title, a line of facts,
 * and the page's main action at the end.
 */
export function PageHead({
  id,
  title,
  facts,
  action,
}: {
  id: string;
  title: string;
  facts?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="col-span-full flex min-h-control flex-wrap items-center gap-x-4 gap-y-2 px-3 pt-3 pb-2">
      <h2 id={id} className="font-semibold text-heading-3">
        {title}
      </h2>
      {facts && <span className="text-muted-foreground">{facts}</span>}
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}

/** The members `members` names, for a toast: "bob, erin and heidi". */
export function namesOf(members: readonly Member[]): string {
  const logins = members.map((member) => member.login);
  if (logins.length <= 1) return logins.join("");
  return `${logins.slice(0, -1).join(", ")} and ${logins.at(-1)}`;
}
