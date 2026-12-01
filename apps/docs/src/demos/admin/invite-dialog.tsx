import {
  type Invitation,
  NOW,
  PEOPLE,
  type Role,
} from "@orz/fixtures/workspace.ts";
import { Button } from "@orz/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orz/ui/components/dialog";
import { FieldDescription, FieldError } from "@orz/ui/components/field";
import { Label } from "@orz/ui/components/label";
import { Textarea } from "@orz/ui/components/textarea";
import { useId, useRef, useState } from "react";
import { RoleSelect, useAdmin, useWorkspace } from "./parts.tsx";
import { ME, myRole } from "./state.ts";

const INVITATION_MS = 7 * 24 * 60 * 60_000;

const isEmail = (text: string) => /^[^\s@]+@[^\s@]+$/.test(text);

/** Each address the text holds, one a line, blank lines left out. */
const linesOf = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** What is wrong with the addresses, said so it can be put right; undefined when none is. */
function problemWith(
  emails: readonly string[],
  taken: ReadonlySet<string>,
): string | undefined {
  if (emails.length === 0) return "Enter at least one email address.";
  const wrong = emails.find((email) => !isEmail(email));
  if (wrong)
    return `"${wrong}" is not an email address, like oscar@example.com.`;
  const already = emails.find((email) => taken.has(email.toLowerCase()));
  if (already) return `${already} is already a member or invited.`;
  return undefined;
}

let made = 0;
const nextId = () => {
  made += 1;
  return `invited-${made}`;
};

/** Invites people by email, one address a line, all with one role. */
export function InviteDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const ws = useWorkspace();
  const { act } = useAdmin();
  const id = useId();
  const [text, setText] = useState("");
  const [role, setRole] = useState<Role>(ws.defaultRole);
  const [error, setError] = useState<string>();
  const field = useRef<HTMLTextAreaElement>(null);
  const taken = new Set([
    ...ws.members.map((member) => PEOPLE[member.login]?.email ?? ""),
    ...ws.invitations.map((invitation) => invitation.email.toLowerCase()),
  ]);

  const reset = () => {
    setText("");
    setRole(ws.defaultRole);
    setError(undefined);
  };
  // Each opening starts afresh; it is opened from outside, so it is reset here as it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) reset();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite people to {ws.name}</DialogTitle>
        </DialogHeader>
        <form
          id={`${id}-form`}
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const emails = linesOf(text);
            const problem = problemWith(emails, taken);
            setError(problem);
            if (problem) {
              field.current?.focus();
              return;
            }
            const invitations: Invitation[] = emails.map((email) => ({
              id: nextId(),
              email,
              role,
              by: ME,
              sentAt: NOW,
              expiresAt: new Date(NOW.getTime() + INVITATION_MS),
            }));
            act(
              { workspace: ws.id, type: "invite", invitations },
              emails.length === 1
                ? `Invited ${emails[0]}`
                : `Invited ${emails.length} people`,
            );
            onOpenChange(false);
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor={`${id}-emails`}>Email addresses</Label>
            <Textarea
              ref={field}
              id={`${id}-emails`}
              rows={4}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                if (error !== undefined) {
                  setError(problemWith(linesOf(event.target.value), taken));
                }
              }}
              aria-invalid={error !== undefined}
              aria-describedby={
                error === undefined ? `${id}-hint` : `${id}-hint ${id}-error`
              }
            />
            <FieldDescription id={`${id}-hint`}>
              One address per line.
            </FieldDescription>
            {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-role`}>Role</Label>
            <RoleSelect
              id={`${id}-role`}
              value={role}
              onValueChange={setRole}
              withOwner={myRole(ws) === "owner"}
              size="default"
              className="w-full"
            />
          </div>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button type="submit" form={`${id}-form`}>
            Send invitations
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
