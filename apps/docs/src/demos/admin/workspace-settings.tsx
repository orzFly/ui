import { PEOPLE, ROLE_LABEL } from "@orz/fixtures/workspace.ts";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "@orz/ui/components/card";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { CopyButton } from "@orz/ui/components/copy-button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orz/ui/components/dialog";
import { EmptyState } from "@orz/ui/components/empty-state";
import { FieldError } from "@orz/ui/components/field";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { Separator } from "@orz/ui/components/separator";
import { Switch } from "@orz/ui/components/switch";
import { TextLink } from "@orz/ui/components/text-link";
import { Timestamp } from "@orz/ui/components/timestamp";
import { LockIcon, SettingsIcon, TriangleAlertIcon } from "lucide-react";
import { useId, useState } from "react";
import {
  PageHead,
  PlaceLink,
  RoleSelect,
  useAdmin,
  useWorkspace,
} from "./parts.tsx";
import { DELETE_AFTER_DAYS, myRole, owners } from "./state.ts";

/** The workspace's name, address, default role and sign-in rule. */
function General({
  draft,
  onDraft,
}: {
  /** The name as typed and not yet saved; null when it is the saved one. */
  draft: string | null;
  onDraft: (name: string | null) => void;
}) {
  const ws = useWorkspace();
  const { act } = useAdmin();
  const id = useId();
  const [error, setError] = useState<string>();
  const name = draft ?? ws.name;
  return (
    <Card>
      <CardHeader icon={<SettingsIcon />}>
        <CardTitle>
          <h3>General</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form
          noValidate
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const next = name.trim();
            if (next === "") {
              setError("Enter a name for the workspace.");
              document.getElementById(`${id}-name`)?.focus();
              return;
            }
            setError(undefined);
            act(
              { workspace: ws.id, type: "rename", name: next },
              `Renamed the workspace to ${next}`,
            );
            onDraft(null);
          }}
        >
          <Label htmlFor={`${id}-name`}>Name</Label>
          <div className="flex gap-2">
            <Input
              id={`${id}-name`}
              value={name}
              autoComplete="off"
              onChange={(event) => {
                const next = event.target.value;
                onDraft(next === ws.name ? null : next);
                if (error && next.trim() !== "") setError(undefined);
              }}
              aria-invalid={error !== undefined}
              aria-describedby={error ? `${id}-name-error` : undefined}
            />
            <Button type="submit" variant="outline" disabled={draft === null}>
              Save
            </Button>
          </div>
          {error && <FieldError id={`${id}-name-error`}>{error}</FieldError>}
        </form>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-address`}>Address</Label>
          <div className="flex gap-2">
            <Input id={`${id}-address`} value={ws.host} readOnly />
            <CopyButton
              text={ws.host}
              variant="outline"
              aria-label="Copy address"
              copiedLabel="Address copied"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-role`}>Default role</Label>
          <RoleSelect
            id={`${id}-role`}
            value={ws.defaultRole}
            size="default"
            withOwner={false}
            className="justify-self-start"
            onValueChange={(role) =>
              act(
                { workspace: ws.id, type: "set-default-role", role },
                `New members join as ${ROLE_LABEL[role]}s`,
              )
            }
          />
        </div>
        <Separator />
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor={`${id}-two-step`}>Require two-step sign-in</Label>
          <Switch
            id={`${id}-two-step`}
            checked={ws.requireTwoStep}
            onCheckedChange={(on) =>
              act(
                { workspace: ws.id, type: "require-two-step", on },
                on
                  ? "Every member now signs in with a second step"
                  : "A second step is no longer required",
              )
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}

/** Picks an Admin to hand the workspace to; the reader becomes an Admin. */
function TransferDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const ws = useWorkspace();
  const { act } = useAdmin();
  const id = useId();
  const admins = ws.members.filter((member) => member.role === "admin");
  const [picked, setPicked] = useState("");
  // Each opening starts afresh; it is opened from outside, so it is reset here as it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPicked(admins[0]?.login ?? "");
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Transfer ownership of {ws.name}</DialogTitle>
          <DialogDescription>
            You become an Admin. Only the new owner can give it back.
          </DialogDescription>
        </DialogHeader>
        {admins.length === 0 ? (
          <p>
            No one else is an Admin. Make someone one in{" "}
            <TextLink asChild>
              <PlaceLink
                to={{ workspace: ws.id, section: "members" }}
                onClick={() => onOpenChange(false)}
              >
                Members
              </PlaceLink>
            </TextLink>{" "}
            first.
          </p>
        ) : (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-to`}>New owner</Label>
            <Select value={picked} onValueChange={setPicked}>
              <SelectTrigger id={`${id}-to`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {admins.map((member) => (
                  <SelectItem key={member.login} value={member.login}>
                    {member.login}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={picked === ""}
            onClick={() => {
              act(
                { workspace: ws.id, type: "transfer", to: picked },
                `Made ${picked} the owner of ${ws.name}`,
              );
              onOpenChange(false);
            }}
          >
            Transfer ownership
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** What only the owner can do, each step asking first; a deleted workspace waits to go. */
function DangerZone() {
  const ws = useWorkspace();
  const { act } = useAdmin();
  const [asking, setAsking] = useState<"transfer" | "delete" | null>(null);
  const owner = owners(ws)[0]?.login ?? "";
  if (myRole(ws) !== "owner") {
    return (
      <Card>
        <CardHeader icon={<TriangleAlertIcon />}>
          <CardTitle>
            <h3>Danger zone</h3>
          </CardTitle>
        </CardHeader>
        <EmptyState
          icon={LockIcon}
          title={`Only ${owner}, the owner, can transfer or delete ${ws.name}`}
          action={
            <Button variant="outline" asChild>
              <a href={`mailto:${PEOPLE[owner]?.email ?? ""}`}>Email {owner}</a>
            </Button>
          }
          className="px-3 py-8"
        />
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader icon={<TriangleAlertIcon />}>
        <CardTitle>
          <h3>Danger zone</h3>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {ws.deletingOn ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span className="font-medium text-destructive-ink">
              Deleting on <Timestamp value={ws.deletingOn} format="date" />
            </span>
            <Button
              variant="outline"
              onClick={() =>
                act(
                  { workspace: ws.id, type: "cancel-deletion" },
                  `${ws.name} will not be deleted`,
                )
              }
            >
              Cancel deletion
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAsking("transfer")}>
              Transfer ownership…
            </Button>
            <Button
              variant="outline"
              intent="danger"
              onClick={() => setAsking("delete")}
            >
              Delete workspace…
            </Button>
          </div>
        )}
      </CardContent>
      <TransferDialog
        open={asking === "transfer"}
        onOpenChange={(open) => setAsking(open ? "transfer" : null)}
      />
      <ConfirmDialog
        open={asking === "delete"}
        onOpenChange={(open) => setAsking(open ? "delete" : null)}
        title={`Delete ${ws.name}?`}
        description={`Everyone loses access at once, and it is deleted for good in ${DELETE_AFTER_DAYS} days. Until then, Cancel deletion here brings it back.`}
        confirmLabel="Delete workspace"
        destructive
        onConfirm={() => {
          setAsking(null);
          act(
            { workspace: ws.id, type: "delete" },
            `Deleting ${ws.name} in ${DELETE_AFTER_DAYS} days`,
          );
        }}
      />
    </Card>
  );
}

export function WorkspaceSettings({
  titleId,
  draft,
  onDraft,
}: {
  titleId: string;
  draft: string | null;
  onDraft: (name: string | null) => void;
}) {
  const ws = useWorkspace();
  return (
    <>
      <PageHead
        id={titleId}
        title="Settings"
        facts={
          <>
            {ws.name} · created <Timestamp value={ws.createdAt} format="date" />
          </>
        }
      />
      <ModuleGrid className="items-start @3xl:grid-cols-2">
        <General draft={draft} onDraft={onDraft} />
        <DangerZone />
      </ModuleGrid>
    </>
  );
}
