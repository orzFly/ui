import { NOW, PEOPLE, PLANS } from "@orz/fixtures/workspace.ts";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "@orz/ui/components/card";
import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orz/ui/components/dialog";
import { EmptyState } from "@orz/ui/components/empty-state";
import { Label } from "@orz/ui/components/label";
import { LoadFailure } from "@orz/ui/components/load-failure";
import { Meter } from "@orz/ui/components/meter";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import { Skeleton } from "@orz/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import { Timestamp, TimestampProvider } from "@orz/ui/components/timestamp";
import { TimeChart } from "@orz/ui-chart/time-chart";
import { DatabaseIcon, LockIcon, ReceiptIcon, WalletIcon } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { isNew, Seats } from "./overview.tsx";
import { PageHead, useAdmin, useWorkspace } from "./parts.tsx";
import { intentFor, LATENCY_MS, myRole, owners } from "./state.ts";

const euros = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** Bytes as a reader counts them: "7.4 GB", "20 MB". */
function size(bytes: number): string {
  if (bytes >= 1e9) return `${Number((bytes / 1e9).toFixed(1))} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return bytes === 0 ? "0 GB" : `${Math.round(bytes / 1e3)} KB`;
}

const DAY = 24 * 60 * 60_000;

/** Fast some days and hardly at all others, never back. */
const climbed = (day: number) => day - 0.8 * Math.sin(day * 1.1);

/** What was stored at the end of each of the last 30 days, up to what is stored now. */
function storageDays(used: number, limit: number) {
  const today = NOW.getTime() - (NOW.getTime() % DAY);
  return Array.from({ length: 30 }, (_, i) => {
    const start = today - (29 - i) * DAY;
    const share = 0.78 + (0.22 * climbed(i)) / climbed(29);
    const stored = Math.round(used * share);
    return {
      start,
      end: start + DAY,
      partial: i === 29,
      used: stored,
      limit,
      free: Math.max(0, limit - stored),
    };
  });
}

function StorageChart({ used, limit }: { used: number; limit: number }) {
  const days = useMemo(() => storageDays(used, limit), [used, limit]);
  return (
    <TimestampProvider timeZone="UTC" now={NOW}>
      <TimeChart
        aria-label="Storage used and free, last 30 days"
        data={days}
        series={[
          { key: "limit", label: "Limit", mark: "line", color: "gray" },
          { key: "used", label: "Used", mark: "line", color: 1 },
          {
            key: "free",
            label: "Free",
            mark: "band",
            between: ["used", "limit"],
            color: 2,
          },
        ]}
        min="auto"
        formatValue={size}
      />
    </TimestampProvider>
  );
}

function Storage() {
  const ws = useWorkspace();
  const used = ws.storage.reduce((sum, each) => sum + each.bytes, 0);
  return (
    <Card>
      <CardHeader icon={<DatabaseIcon />}>
        <CardTitle>
          <h3>Storage</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="tabular-nums">
              <span className="font-semibold">{size(used)}</span> of{" "}
              {size(ws.storageLimit)}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {size(Math.max(0, ws.storageLimit - used))} free
            </span>
          </div>
          <Meter
            aria-label="Storage used"
            aria-valuetext={`${size(used)} of ${size(ws.storageLimit)}`}
            value={used}
            max={ws.storageLimit}
            intent={intentFor(used, ws.storageLimit)}
          />
        </div>
        {!isNew(ws) && <StorageChart used={used} limit={ws.storageLimit} />}
        <ul className="grid gap-1">
          {ws.storage.map((each) => (
            <li key={each.kind} className="flex justify-between gap-2">
              <span>{each.kind}</span>
              <span className="text-muted-foreground tabular-nums">
                {size(each.bytes)}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** Picks another plan; the change is said in a toast. */
function ChangePlan({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const ws = useWorkspace();
  const { act } = useAdmin();
  const id = useId();
  const [picked, setPicked] = useState(ws.plan.name);
  // Each opening starts afresh; it is opened from outside, so it is reset here as it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPicked(ws.plan.name);
  }
  const plan = PLANS.find((each) => each.name === picked);
  const tooSmall = plan !== undefined && plan.seats < ws.members.length;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Change {ws.name}'s plan</DialogTitle>
        </DialogHeader>
        <RadioGroup aria-label="Plan" value={picked} onValueChange={setPicked}>
          {PLANS.map((each) => (
            <div key={each.name} className="flex items-center gap-2">
              <RadioGroupItem
                value={each.name}
                id={`${id}-${each.name}`}
                disabled={each.seats < ws.members.length}
              />
              <Label
                htmlFor={`${id}-${each.name}`}
                className="flex-wrap gap-x-2"
              >
                <span className="font-medium">{each.name}</span>
                <span className="text-muted-foreground">
                  {each.seats} seats,{" "}
                  {each.perSeat === 0
                    ? "free"
                    : `${euros.format(each.perSeat)} a seat a month`}
                </span>
              </Label>
            </div>
          ))}
        </RadioGroup>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button
            disabled={!plan || tooSmall || picked === ws.plan.name}
            onClick={() => {
              if (!plan) return;
              act(
                {
                  workspace: ws.id,
                  type: "change-plan",
                  name: plan.name,
                  seats: plan.seats,
                },
                `Moved ${ws.name} to the ${plan.name} plan`,
              );
              onOpenChange(false);
            }}
          >
            Change plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The invoices, which fail to load the first time on each workspace, as a server's would on a
 * bad day, and come with Retry.
 */
function Invoices() {
  const ws = useWorkspace();
  const { dispatch } = useAdmin();
  const [phase, setPhase] = useState<"loading" | "failed" | "retrying">(
    "loading",
  );
  useEffect(() => {
    if (ws.invoicesLoaded || phase !== "loading") return;
    const timer = setTimeout(() => setPhase("failed"), LATENCY_MS);
    return () => clearTimeout(timer);
  }, [ws.invoicesLoaded, phase]);
  useEffect(() => {
    if (phase !== "retrying") return;
    const timer = setTimeout(
      () => dispatch({ workspace: ws.id, type: "invoices-loaded" }),
      LATENCY_MS,
    );
    return () => clearTimeout(timer);
  }, [phase, dispatch, ws.id]);

  if (!ws.invoicesLoaded && phase === "loading") {
    return (
      <div className="grid gap-2 py-1" aria-busy="true">
        <span className="sr-only">Loading invoices</span>
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    );
  }
  if (!ws.invoicesLoaded) {
    return (
      <LoadFailure
        message="Couldn't load the invoices."
        detail="503 Service Unavailable"
        retrying={phase === "retrying"}
        onRetry={() => setPhase("retrying")}
      />
    );
  }
  if (ws.invoices.length === 0) {
    return <p className="text-muted-foreground">No invoices yet.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Invoice</TableHead>
          <TableHead>Date</TableHead>
          <TableHead className="text-right">Amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ws.invoices.map((invoice) => (
          <TableRow key={invoice.id}>
            <TableCell className="font-mono">{invoice.id}</TableCell>
            <TableCell>
              <Timestamp value={invoice.date} format="date" />
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {euros.format(invoice.amount)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Billing() {
  const ws = useWorkspace();
  const [changing, setChanging] = useState(false);
  const owner = owners(ws)[0]?.login ?? "";
  if (myRole(ws) !== "owner") {
    return (
      <Card>
        <CardHeader icon={<WalletIcon />}>
          <CardTitle>
            <h3>Billing</h3>
          </CardTitle>
        </CardHeader>
        <EmptyState
          icon={LockIcon}
          title={`Only ${owner}, the owner, can see billing`}
          action={
            <Button variant="outline" asChild>
              <a href={`mailto:${PEOPLE[owner]?.email ?? ""}`}>Email {owner}</a>
            </Button>
          }
          className="m-3"
        />
      </Card>
    );
  }
  const plan = PLANS.find((each) => each.name === ws.plan.name);
  return (
    <Card>
      <CardHeader icon={<WalletIcon />}>
        <CardTitle>
          <h3>Billing</h3>
        </CardTitle>
        <CardAction>
          <Button variant="outline" size="xs" onClick={() => setChanging(true)}>
            Change plan…
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        <DescriptionList>
          <DescriptionItem term="Plan">
            {ws.plan.name}, {ws.plan.seats} seats
          </DescriptionItem>
          <DescriptionItem term="Each month">
            <span className="tabular-nums">
              {euros.format((plan?.perSeat ?? 0) * ws.plan.seats)}
            </span>
          </DescriptionItem>
          <DescriptionItem term="Renews">
            <Timestamp value={ws.plan.renewsOn} format="date" />
          </DescriptionItem>
        </DescriptionList>
        <div className="grid gap-2">
          <h4 className="flex items-center gap-1.5 font-semibold text-ui-sm">
            <ReceiptIcon
              className="size-3.5 text-muted-foreground"
              aria-hidden
            />
            Invoices
          </h4>
          <Invoices />
        </div>
      </CardContent>
      <ChangePlan open={changing} onOpenChange={setChanging} />
    </Card>
  );
}

export function Usage({ titleId }: { titleId: string }) {
  const ws = useWorkspace();
  return (
    <>
      <PageHead
        id={titleId}
        title="Usage and billing"
        // The plan is billing's, which only the owner sees.
        facts={
          myRole(ws) === "owner" ? (
            <>
              {ws.plan.name} plan, renews{" "}
              <Timestamp value={ws.plan.renewsOn} format="date" />
            </>
          ) : (
            `${ws.members.length} of ${ws.plan.seats} seats`
          )
        }
      />
      <ModuleGrid className="@3xl:grid-cols-2">
        <ModuleGrid>
          <Seats link={false} />
          <Storage />
        </ModuleGrid>
        <Billing />
      </ModuleGrid>
    </>
  );
}
