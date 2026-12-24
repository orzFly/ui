import { NOW, ROLE_LABEL, ROLES } from "@orz/fixtures/workspace.ts";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "@orz/ui/components/card";
import { Meter } from "@orz/ui/components/meter";
import { TextLink } from "@orz/ui/components/text-link";
import { Timestamp, TimestampProvider } from "@orz/ui/components/timestamp";
import { TimeChart } from "@orz/ui-chart/time-chart";
import {
  ActivityIcon,
  ArmchairIcon,
  BellRingIcon,
  ChartColumnIcon,
  CircleCheckIcon,
  CircleIcon,
  ListChecksIcon,
  MailIcon,
  ShieldAlertIcon,
  UsersIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import {
  namesOf,
  PageHead,
  PersonAvatar,
  PlaceLink,
  useAdmin,
  useWorkspace,
} from "./parts.tsx";
import {
  countByRole,
  intentFor,
  isExpired,
  owners,
  type WorkspaceState,
  withoutTwoStep,
} from "./state.ts";

/** How long a workspace counts as new, and opens on what is left to set up. */
const NEW_FOR_MS = 7 * 24 * 60 * 60_000;

export const isNew = (ws: WorkspaceState) =>
  NOW.getTime() - ws.createdAt.getTime() < NEW_FOR_MS;

/** A link in a card's header to the page that holds the rest. */
function HeaderLink({
  to,
  children,
}: {
  to: Parameters<typeof PlaceLink>[0]["to"];
  children: ReactNode;
}) {
  return (
    <TextLink asChild className="font-normal">
      <PlaceLink to={to}>{children}</PlaceLink>
    </TextLink>
  );
}

function RecentActivity() {
  const ws = useWorkspace();
  return (
    <Card>
      <CardHeader icon={<ActivityIcon />}>
        <CardTitle>
          <h3>Recent activity</h3>
        </CardTitle>
        <CardAction>
          <HeaderLink to={{ workspace: ws.id, section: "audit-log" }}>
            Audit log
          </HeaderLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-3">
          {ws.audit.slice(0, 6).map((entry) => (
            <li key={entry.id} className="flex items-start gap-2">
              <PersonAvatar login={entry.actor} className="mt-px" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{entry.actor}</span>{" "}
                {entry.action}
              </span>
              <span className="shrink-0 text-muted-foreground text-ui-sm">
                <Timestamp value={entry.at} format="relative" />
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

export function Seats({ link = true }: { link?: boolean }) {
  const ws = useWorkspace();
  const taken = ws.members.length;
  const { seats } = ws.plan;
  return (
    <Card>
      <CardHeader icon={<ArmchairIcon />}>
        <CardTitle>
          <h3>Seats</h3>
        </CardTitle>
        {link && (
          <CardAction>
            <HeaderLink to={{ workspace: ws.id, section: "usage" }}>
              Usage and billing
            </HeaderLink>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="tabular-nums">
            <span className="font-semibold">{taken}</span> of {seats} taken
          </span>
          <span className="text-muted-foreground tabular-nums">
            {Math.max(0, seats - taken)} free
          </span>
        </div>
        <Meter
          aria-label="Seats taken"
          aria-valuetext={`${taken} of ${seats} seats`}
          value={taken}
          max={seats}
          intent={intentFor(taken, seats)}
        />
      </CardContent>
    </Card>
  );
}

function WithoutTwoStep() {
  const ws = useWorkspace();
  const without = withoutTwoStep(ws.members);
  return (
    <Card>
      <CardHeader icon={<ShieldAlertIcon />}>
        <CardTitle>
          <h3>Without two-step sign-in</h3>
        </CardTitle>
        {without.length > 0 && (
          <CardAction>
            <HeaderLink
              to={{ workspace: ws.id, section: "members", twoStep: "off" }}
            >
              All {without.length}
            </HeaderLink>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-2">
        {without.length === 0 ? (
          <p className="text-muted-foreground">
            Everyone signs in with a second step.
          </p>
        ) : (
          <>
            <ul className="grid gap-1.5">
              {without.map((member) => (
                <li key={member.login} className="flex items-center gap-2">
                  <PersonAvatar login={member.login} />
                  <span className="min-w-0 flex-1 truncate">
                    {member.login}
                  </span>
                  <span className="shrink-0 text-muted-foreground text-ui-sm">
                    {member.lastActive ? (
                      <Timestamp value={member.lastActive} format="relative" />
                    ) : (
                      "Never signed in"
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={() =>
                toast(
                  `Reminded ${namesOf(without)} to turn on two-step sign-in`,
                )
              }
            >
              <BellRingIcon />
              Remind them
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Invitations() {
  const ws = useWorkspace();
  const { act } = useAdmin();
  return (
    <Card>
      <CardHeader icon={<MailIcon />}>
        <CardTitle>
          <h3>Invitations</h3>
        </CardTitle>
        <CardAction>
          <HeaderLink to={{ workspace: ws.id, section: "members" }}>
            All {ws.invitations.length}
          </HeaderLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        {ws.invitations.length === 0 ? (
          <p className="text-muted-foreground">No invitations waiting.</p>
        ) : (
          <ul className="grid gap-2">
            {ws.invitations.map((invitation) => (
              <li key={invitation.id} className="flex items-center gap-2">
                <span className="grid min-w-0 flex-1">
                  <span className="truncate">{invitation.email}</span>
                  <span className="text-muted-foreground text-ui-sm">
                    {ROLE_LABEL[invitation.role]} · sent{" "}
                    <Timestamp value={invitation.sentAt} format="relative" />
                  </span>
                </span>
                {isExpired(invitation) && (
                  <Badge intent="danger">Expired</Badge>
                )}
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    act(
                      { workspace: ws.id, type: "resend", id: invitation.id },
                      `Sent the invitation to ${invitation.email} again`,
                    )
                  }
                >
                  Resend
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function MembersByRole() {
  const ws = useWorkspace();
  const counts = countByRole(ws.members);
  return (
    <Card>
      <CardHeader icon={<UsersIcon />}>
        <CardTitle>
          <h3>Members by role</h3>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 touch:gap-y-0">
          {ROLES.map((role) => (
            <li
              key={role}
              className="col-span-full grid grid-cols-subgrid items-center touch:min-h-touch"
            >
              <TextLink
                asChild
                className="relative font-normal touch:hit-area-inline"
              >
                <PlaceLink to={{ workspace: ws.id, section: "members", role }}>
                  {ROLE_LABEL[role]}
                </PlaceLink>
              </TextLink>
              <Meter
                aria-label={`${ROLE_LABEL[role]}s`}
                aria-valuetext={`${counts[role]} of ${ws.members.length} members`}
                value={counts[role]}
                max={ws.members.length}
              />
              <span className="text-right tabular-nums">{counts[role]}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** A new workspace's first page: what is left to set up, each step a link to where it is done. */
function SetUp() {
  const ws = useWorkspace();
  const steps = [
    {
      label: "Invite people",
      done: ws.members.length > 1 || ws.invitations.length > 0,
      to: { workspace: ws.id, section: "members" },
    },
    {
      label: "Require two-step sign-in",
      done: ws.requireTwoStep,
      to: { workspace: ws.id, section: "settings" },
    },
    {
      label: "Add a second owner",
      done: owners(ws).length > 1,
      to: { workspace: ws.id, section: "members" },
    },
  ];
  const done = steps.filter((step) => step.done).length;
  return (
    <Card className="@4xl:col-span-2">
      <CardHeader icon={<ListChecksIcon />}>
        <CardTitle>
          <h3>Set up {ws.name}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-2">
          <span className="tabular-nums">
            {done} of {steps.length}
          </span>
          <Meter
            aria-label="Set up"
            aria-valuetext={`${done} of ${steps.length} steps done`}
            value={done}
            max={steps.length}
          />
        </div>
        <ul className="grid gap-2">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2">
              {step.done ? (
                <CircleCheckIcon
                  className="size-4 text-success-ink"
                  aria-hidden
                />
              ) : (
                <CircleIcon
                  className="size-4 text-muted-foreground"
                  aria-hidden
                />
              )}
              <TextLink asChild className="font-normal">
                <PlaceLink to={step.to}>{step.label}</PlaceLink>
              </TextLink>
              {step.done && <span className="sr-only">(done)</span>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

const DAY = 24 * 60 * 60_000;

/** Who signed in, a day over the last two weeks, today still counting. */
function SignIns() {
  const ws = useWorkspace();
  const days = ws.signIns.map(({ start, count }, index, all) => ({
    start,
    end: new Date(start.getTime() + DAY),
    partial: index === all.length - 1,
    signIns: count,
  }));
  const total = ws.signIns.reduce((sum, day) => sum + day.count, 0);
  return (
    <Card>
      <CardHeader icon={<ChartColumnIcon />}>
        <CardTitle>
          <h3>Sign-ins</h3>
        </CardTitle>
        <CardAction>
          <span className="text-muted-foreground">Last 14 days</span>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-2">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold text-heading-3 tabular-nums">
            {total}
          </span>
          <span className="text-muted-foreground">
            by {ws.signedIn} of {ws.members.length} members
          </span>
        </p>
        {/* The days are counted at midnight UTC, so the chart reads them there. */}
        <TimestampProvider timeZone="UTC" now={NOW}>
          <TimeChart
            aria-label="Sign-ins a day, last 14 days"
            className="h-36"
            data={days}
            series={[{ key: "signIns", label: "Sign-ins" }]}
          />
        </TimestampProvider>
      </CardContent>
    </Card>
  );
}

/** Where the workspace stands: activity on the left, what wants attention on the right. */
export function Overview({ titleId }: { titleId: string }) {
  const ws = useWorkspace();
  return (
    <>
      <PageHead
        id={titleId}
        title="Overview"
        facts={`${ws.name} · ${ws.host}`}
      />
      {isNew(ws) ? (
        <ModuleGrid className="items-start @2xl:grid-cols-2 @4xl:grid-cols-3">
          <SetUp />
          <Seats />
        </ModuleGrid>
      ) : (
        <ModuleGrid className="@2xl:grid-cols-2 @4xl:grid-cols-3">
          <ModuleGrid className="@4xl:col-span-2">
            <SignIns />
            <RecentActivity />
            <MembersByRole />
          </ModuleGrid>
          <ModuleGrid>
            <Seats />
            <WithoutTwoStep />
            <Invitations />
          </ModuleGrid>
        </ModuleGrid>
      )}
    </>
  );
}
