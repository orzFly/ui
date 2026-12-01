import {
  type Invitation,
  type Member,
  PEOPLE,
  ROLE_LABEL,
  ROLES,
  type Role,
} from "@orz/fixtures/workspace.ts";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { Card } from "@orz/ui/components/card";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { EmptyState } from "@orz/ui/components/empty-state";
import {
  FilterMenu,
  MatchedText,
  matchText,
} from "@orz/ui/components/filter-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import { Timestamp } from "@orz/ui/components/timestamp";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSearch,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { isPlainClick } from "@orz/ui/lib/link";
import {
  ChevronDownIcon,
  DownloadIcon,
  EllipsisIcon,
  LogOutIcon,
  MailIcon,
  RotateCcwKeyIcon,
  SearchXIcon,
  ShieldOffIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { download, membersCsv } from "./csv.ts";
import { InviteDialog } from "./invite-dialog.tsx";
import type { Place } from "./location.ts";
import {
  PageHead,
  Person,
  PlaceLink,
  RoleSelect,
  TwoStep,
  useAdmin,
  useWorkspace,
} from "./parts.tsx";
import { isExpired, ME, myRole, owners } from "./state.ts";

/** Whether `query` is in the member's login or address. */
function matches(member: Member, query: string) {
  const text = query.trim().toLowerCase();
  if (text === "") return true;
  return (
    member.login.toLowerCase().includes(text) ||
    (PEOPLE[member.login]?.email ?? "").toLowerCase().includes(text)
  );
}

interface FilterRow {
  /** "any" for the row that narrows nothing. */
  id: string;
  label: string;
}

const ROLE_ROWS: FilterRow[] = [
  { id: "any", label: "Any role" },
  ...ROLES.map((role) => ({ id: role, label: ROLE_LABEL[role] })),
];

const TWO_STEP_ROWS: FilterRow[] = [
  { id: "any", label: "On or off" },
  { id: "on", label: "On" },
  { id: "off", label: "Off" },
];

/** A filter kept in the address: each row a link to Members narrowed by it. */
function PlaceFilter({
  name,
  rows,
  value,
  to,
}: {
  name: string;
  rows: FilterRow[];
  value: string;
  to: (id: string) => Place;
}) {
  const [query, setQuery] = useState("");
  const label = rows.find((row) => row.id === value)?.label;
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={[
        {
          id: name,
          rows: rows.filter((row) => matchText(row.label, query)),
        },
      ]}
      selectedId={value}
      rowLink={(row) => <PlaceLink to={to(row.id)} />}
      renderRow={(row, state) => (
        <MatchedText text={row.label} query={state.query} />
      )}
      placeholder={`Filter ${name.toLowerCase()}…`}
      inputLabel={`Filter ${name.toLowerCase()}`}
      listLabel={name}
      align="start"
      className="w-48"
      toolbarLabel={name}
      toolbarValue={label}
      toolbarActive={value !== "any"}
    >
      <Button variant="outline" size="sm" className="shrink-0">
        <span className="text-muted-foreground">{name}:</span>
        {value === "any" ? "Any" : label}
        <ChevronDownIcon className="text-muted-foreground" />
      </Button>
    </FilterMenu>
  );
}

/** What can be done to one member: each step that cannot be taken back asks first. */
function MemberMenu({ member }: { member: Member }) {
  const ws = useWorkspace();
  const { act } = useAdmin();
  const [asking, setAsking] = useState<"reset" | "remove" | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${member.login}`}
          >
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            disabled={!member.twoStep}
            onSelect={() => setAsking("reset")}
          >
            <RotateCcwKeyIcon />
            Reset two-step sign-in…
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => toast(`Signed ${member.login} out on every device`)}
          >
            <LogOutIcon />
            Sign out everywhere
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setAsking("remove")}
          >
            <UserMinusIcon />
            Remove from workspace…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={asking === "reset"}
        onOpenChange={(open) => !open && setAsking(null)}
        title={`Reset two-step sign-in for ${member.login}?`}
        description="Their authenticator app stops working here. They sign in with a password alone until they set up a new one."
        confirmLabel="Reset"
        destructive
        onConfirm={() => {
          setAsking(null);
          act(
            { workspace: ws.id, type: "reset-two-step", login: member.login },
            `Reset two-step sign-in for ${member.login}`,
          );
        }}
      />
      <ConfirmDialog
        open={asking === "remove"}
        onOpenChange={(open) => !open && setAsking(null)}
        title={`Remove ${member.login} from ${ws.name}?`}
        description="They lose access at once. Their work stays in the workspace."
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          setAsking(null);
          act(
            { workspace: ws.id, type: "remove-member", login: member.login },
            `Removed ${member.login} from ${ws.name}`,
          );
        }}
      />
    </>
  );
}

function People() {
  const ws = useWorkspace();
  const { place, act } = useAdmin();
  const [query, setQuery] = useState("");
  const shown = ws.members.filter(
    (member) =>
      (!place.role || member.role === place.role) &&
      (!place.twoStep || member.twoStep === (place.twoStep === "on")) &&
      matches(member, query),
  );
  const mine = myRole(ws);
  const canManage = mine === "owner" || mine === "admin";
  const soleOwner = owners(ws).length === 1;
  return (
    <>
      <Toolbar
        pane={false}
        size="sm"
        aria-label="Members"
        className="gap-2 px-3 py-2"
      >
        <ToolbarSearch
          label="Search members"
          placeholder="Name or email…"
          minWidth={140}
          maxWidth={260}
          value={query}
          onValueChange={setQuery}
        />
        <PlaceFilter
          name="Role"
          rows={ROLE_ROWS}
          value={place.role ?? "any"}
          to={(id) => ({
            ...place,
            role: id === "any" ? undefined : (id as Role),
          })}
        />
        <PlaceFilter
          name="Two-step"
          rows={TWO_STEP_ROWS}
          value={place.twoStep ?? "any"}
          to={(id) => ({
            ...place,
            twoStep: id === "any" ? undefined : (id as "on" | "off"),
          })}
        />
        <ToolbarSpacer />
        <ToolbarButton
          onClick={() => download(`${ws.id}-members.csv`, membersCsv(shown))}
        >
          <DownloadIcon />
          Export CSV
        </ToolbarButton>
      </Toolbar>
      {shown.length === 0 ? (
        <EmptyState
          icon={SearchXIcon}
          title="No members match"
          action={
            <Button variant="outline" asChild>
              <PlaceLink
                to={{ ...place, role: undefined, twoStep: undefined }}
                onClick={(event) => {
                  if (!isPlainClick(event)) return;
                  setQuery("");
                  // Only the search was narrowing: the link names this very place, and going
                  // there would add it to Back a second time.
                  if (!place.role && !place.twoStep) event.preventDefault();
                }}
              >
                Clear filters
              </PlaceLink>
            </Button>
          }
          className="border-t py-10"
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="@max-2xl:hidden">
                Two-step sign-in
              </TableHead>
              <TableHead className="@max-xl:hidden">Last active</TableHead>
              <TableHead className="w-10">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((member) => {
              const locked =
                !canManage ||
                (member.role === "owner" && (soleOwner || mine !== "owner"));
              return (
                <TableRow key={member.login}>
                  <TableCell className="w-1/2 max-w-0 @max-2xl:w-full">
                    <span className="flex min-w-0 items-center gap-2">
                      <Person login={member.login} />
                      {/* Where the Two-step column gives way, an Off still shows. */}
                      {!member.twoStep && (
                        <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-warning @2xl:hidden">
                          <ShieldOffIcon className="size-4" aria-hidden />
                          Off
                          <span className="sr-only">: two-step sign-in</span>
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>
                    <RoleSelect
                      label={`Role of ${member.login}`}
                      value={member.role}
                      withOwner={mine === "owner"}
                      disabled={locked}
                      onValueChange={(role) =>
                        act(
                          {
                            workspace: ws.id,
                            type: "set-role",
                            login: member.login,
                            role,
                          },
                          `Changed ${member.login}'s role to ${ROLE_LABEL[role]}`,
                        )
                      }
                    />
                  </TableCell>
                  <TableCell className="@max-2xl:hidden">
                    <TwoStep on={member.twoStep} />
                  </TableCell>
                  <TableCell className="text-muted-foreground @max-xl:hidden">
                    {member.lastActive ? (
                      <Timestamp value={member.lastActive} format="relative" />
                    ) : (
                      "Never"
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {canManage &&
                      member.login !== ME &&
                      member.role !== "owner" && <MemberMenu member={member} />}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </>
  );
}

function Invitations({ onInvite }: { onInvite: () => void }) {
  const ws = useWorkspace();
  const { act } = useAdmin();
  if (ws.invitations.length === 0) {
    return (
      <EmptyState
        icon={MailIcon}
        title="No invitations waiting"
        action={
          <Button variant="outline" onClick={onInvite}>
            <UserPlusIcon />
            Invite people…
          </Button>
        }
        className="py-10"
      />
    );
  }
  const resend = (invitation: Invitation) =>
    act(
      { workspace: ws.id, type: "resend", id: invitation.id },
      `Sent the invitation to ${invitation.email} again`,
    );
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          <TableHead className="@max-xl:hidden">Sent</TableHead>
          <TableHead className="w-0">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ws.invitations.map((invitation) => (
          <TableRow key={invitation.id}>
            <TableCell className="w-1/2 max-w-0 @max-xl:w-full">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate">{invitation.email}</span>
                {isExpired(invitation) && (
                  <Badge variant="destructive">Expired</Badge>
                )}
              </span>
            </TableCell>
            <TableCell>{ROLE_LABEL[invitation.role]}</TableCell>
            <TableCell className="text-muted-foreground @max-xl:hidden">
              <Timestamp value={invitation.sentAt} format="relative" /> by{" "}
              {invitation.by}
            </TableCell>
            <TableCell>
              <span className="flex justify-end gap-1">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => resend(invitation)}
                >
                  Resend
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    act(
                      { workspace: ws.id, type: "revoke", id: invitation.id },
                      `Revoked the invitation to ${invitation.email}`,
                    )
                  }
                >
                  Revoke
                </Button>
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/**
 * Who is in the workspace and who is invited, each on a tab. The tab is the card's own state, not
 * the address's: tabs keep the page's URL, and a tab that changed it would be a place drawn as a
 * button, with each arrow key along the strip a step for Back.
 */
export function Members({ titleId }: { titleId: string }) {
  const ws = useWorkspace();
  const [inviting, setInviting] = useState(false);
  const mine = myRole(ws);
  const canInvite = mine === "owner" || mine === "admin";
  return (
    <>
      <PageHead
        id={titleId}
        title="Members"
        facts={`${ws.members.length} of ${ws.plan.seats} seats`}
        action={
          canInvite && (
            <Button onClick={() => setInviting(true)}>
              <UserPlusIcon />
              Invite people…
            </Button>
          )
        }
      />
      {/* A module on the page's ground, so a card; its tabs switch all it shows, so they are
          its head, the panel the rest of it. */}
      <Card>
        <Tabs variant="pane" defaultValue="people">
          <TabsList aria-label="Members">
            <TabsTrigger value="people">
              People <Badge variant="outline">{ws.members.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="invitations">
              Invitations{" "}
              <Badge variant="outline">{ws.invitations.length}</Badge>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="people">
            <People />
          </TabsContent>
          <TabsContent value="invitations">
            <Invitations onInvite={() => setInviting(true)} />
          </TabsContent>
        </Tabs>
      </Card>
      <InviteDialog open={inviting} onOpenChange={setInviting} />
    </>
  );
}
