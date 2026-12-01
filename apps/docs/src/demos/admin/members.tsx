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
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { EmptyState } from "@orz/ui/components/empty-state";
import { FilterMenu, MatchedText } from "@orz/ui/components/filter-menu";
import { FrameBar } from "@orz/ui/components/frame";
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
import {
  ChevronDownIcon,
  DownloadIcon,
  EllipsisIcon,
  LogOutIcon,
  MailIcon,
  RotateCcwKeyIcon,
  SearchXIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { download, membersCsv } from "./csv.ts";
import { InviteDialog } from "./invite-dialog.tsx";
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

interface RoleRow {
  id: Role | "any";
  label: string;
}

const ROLE_ROWS: RoleRow[] = [
  { id: "any", label: "Any role" },
  ...ROLES.map((role) => ({ id: role, label: ROLE_LABEL[role] })),
];

/** The Role filter: each role a link to Members narrowed to it, kept in the address. */
function RoleFilter() {
  const { place } = useAdmin();
  const [query, setQuery] = useState("");
  const value = place.role ?? "any";
  const to = (row: RoleRow) => ({
    ...place,
    role: row.id === "any" ? undefined : row.id,
  });
  const label = ROLE_ROWS.find((row) => row.id === value)?.label;
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={[
        {
          id: "roles",
          rows: ROLE_ROWS.filter((row) =>
            row.label.toLowerCase().includes(query.trim().toLowerCase()),
          ),
        },
      ]}
      selectedId={value}
      rowLink={(row) => <PlaceLink to={to(row)} />}
      renderRow={(row, state) => (
        <MatchedText text={row.label} query={state.query} />
      )}
      placeholder="Filter roles…"
      inputLabel="Filter roles"
      listLabel="Role"
      align="start"
      className="w-48"
      toolbarLabel="Role"
      toolbarValue={label}
      toolbarActive={value !== "any"}
    >
      <Button variant="outline" size="sm" className="shrink-0">
        <span className="text-muted-foreground">Role:</span>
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
  const { place, go, act } = useAdmin();
  const [query, setQuery] = useState("");
  const shown = ws.members.filter(
    (member) =>
      (!place.role || member.role === place.role) && matches(member, query),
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
        <RoleFilter />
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
            <Button
              variant="outline"
              onClick={() => {
                setQuery("");
                if (place.role) go({ ...place, role: undefined });
              }}
            >
              Clear filters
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
                  <TableCell className="w-full max-w-0">
                    <Person login={member.login} />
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
            <TableCell className="w-full max-w-0">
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

/** Who is in the workspace and who is invited, each on a tab kept in the address. */
export function Members({ titleId }: { titleId: string }) {
  const ws = useWorkspace();
  const { place, go } = useAdmin();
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
      {/* The tabs and their panels are one frame, the strip on its lid. */}
      <Tabs
        variant="framed"
        value={place.tab ?? "people"}
        onValueChange={(tab) =>
          go({
            ...place,
            tab: tab === "invitations" ? "invitations" : undefined,
          })
        }
      >
        <FrameBar aria-label="Members">
          <TabsList variant="line">
            <TabsTrigger value="people">
              People <Badge variant="outline">{ws.members.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="invitations">
              Invitations{" "}
              <Badge variant="outline">{ws.invitations.length}</Badge>
            </TabsTrigger>
          </TabsList>
        </FrameBar>
        <TabsContent value="people">
          <People />
        </TabsContent>
        <TabsContent value="invitations">
          <Invitations onInvite={() => setInviting(true)} />
        </TabsContent>
      </Tabs>
      <InviteDialog open={inviting} onOpenChange={setInviting} />
    </>
  );
}
