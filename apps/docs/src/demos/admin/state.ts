import {
  type AuditEntry,
  countByRole,
  type Invitation,
  type Invoice,
  type Member,
  NOW,
  type Role,
  WORKSPACES,
  type Workspace,
  withoutTwoStep,
} from "@orz/fixtures/workspace.ts";

/** Who the admin is signed in as. */
export const ME = "alice";

/** A server's round trip: the invoices' first load, a page of the audit log. */
export const LATENCY_MS = 600;

/** Entries of the audit log a page brings. */
export const AUDIT_PAGE = 20;

/** How long a deleted workspace waits before it goes, and can be brought back. */
export const DELETE_AFTER_DAYS = 30;

/** How long an invitation stands. */
const INVITATION_DAYS = 7;

const DAY = 24 * 60 * 60_000;

/** A workspace as the admin has changed it; a reload starts from the fixtures again. */
export interface WorkspaceState {
  id: string;
  name: string;
  host: string;
  createdAt: Date;
  plan: Workspace["plan"];
  storage: Workspace["storage"];
  storageLimit: number;
  defaultRole: Role;
  requireTwoStep: boolean;
  members: Member[];
  invitations: Invitation[];
  audit: AuditEntry[];
  invoices: Invoice[];
  signIns: Workspace["signIns"];
  signedIn: number;
  /** Set once the workspace is deleted, until it goes or the deletion is cancelled. */
  deletingOn: Date | null;
  /** Pages of the audit log shown so far. */
  auditPages: number;
  /** Whether the invoices have loaded once; the first load fails. */
  invoicesLoaded: boolean;
}

export type AdminState = Record<string, WorkspaceState>;

export function initialState(): AdminState {
  return Object.fromEntries(
    WORKSPACES.map((each) => [
      each.id,
      {
        id: each.id,
        name: each.name,
        host: each.host,
        createdAt: each.createdAt,
        plan: each.plan,
        storage: each.storage,
        storageLimit: each.storageLimit,
        defaultRole: each.defaultRole,
        requireTwoStep: each.requireTwoStep,
        members: each.members,
        invitations: each.invitations,
        audit: each.audit,
        invoices: each.invoices,
        signIns: each.signIns,
        signedIn: each.signedIn,
        deletingOn: null,
        auditPages: 1,
        invoicesLoaded: false,
      },
    ]),
  );
}

/** One change to one workspace. */
export type Change =
  | { type: "set-role"; login: string; role: Role }
  | { type: "remove-member"; login: string }
  | { type: "insert-member"; member: Member; index: number }
  | { type: "reset-two-step"; login: string }
  | { type: "invite"; invitations: Invitation[] }
  | { type: "resend"; id: string }
  | { type: "revoke"; id: string }
  | { type: "restore-invitation"; invitation: Invitation; index: number }
  | { type: "rename"; name: string }
  | { type: "set-default-role"; role: Role }
  | { type: "require-two-step"; on: boolean }
  | { type: "transfer"; to: string }
  | { type: "delete" }
  | { type: "cancel-deletion" }
  | { type: "change-plan"; name: string; seats: number }
  | { type: "more-audit" }
  | { type: "invoices-loaded" };

export type Action = Change & { workspace: string };

function change(ws: WorkspaceState, action: Change): WorkspaceState {
  switch (action.type) {
    case "set-role":
      return {
        ...ws,
        members: ws.members.map((member) =>
          member.login === action.login
            ? { ...member, role: action.role }
            : member,
        ),
      };
    case "remove-member":
      return {
        ...ws,
        members: ws.members.filter((member) => member.login !== action.login),
      };
    case "insert-member": {
      const members = [...ws.members];
      members.splice(action.index, 0, action.member);
      return { ...ws, members };
    }
    case "reset-two-step":
      return {
        ...ws,
        members: ws.members.map((member) =>
          member.login === action.login
            ? { ...member, twoStep: false }
            : member,
        ),
      };
    case "invite":
      return { ...ws, invitations: [...action.invitations, ...ws.invitations] };
    case "resend":
      return {
        ...ws,
        invitations: ws.invitations.map((invitation) =>
          invitation.id === action.id
            ? {
                ...invitation,
                sentAt: NOW,
                expiresAt: new Date(NOW.getTime() + INVITATION_DAYS * DAY),
              }
            : invitation,
        ),
      };
    case "revoke":
      return {
        ...ws,
        invitations: ws.invitations.filter(
          (invitation) => invitation.id !== action.id,
        ),
      };
    case "restore-invitation": {
      const invitations = [...ws.invitations];
      invitations.splice(action.index, 0, action.invitation);
      return { ...ws, invitations };
    }
    case "rename":
      return { ...ws, name: action.name };
    case "set-default-role":
      return { ...ws, defaultRole: action.role };
    case "require-two-step":
      return { ...ws, requireTwoStep: action.on };
    case "transfer":
      return {
        ...ws,
        members: ws.members.map((member) => {
          if (member.login === action.to) return { ...member, role: "owner" };
          if (member.login === ME) return { ...member, role: "admin" };
          return member;
        }),
      };
    case "delete":
      return {
        ...ws,
        deletingOn: new Date(NOW.getTime() + DELETE_AFTER_DAYS * DAY),
      };
    case "cancel-deletion":
      return { ...ws, deletingOn: null };
    case "change-plan":
      return {
        ...ws,
        plan: { ...ws.plan, name: action.name, seats: action.seats },
      };
    case "more-audit":
      return { ...ws, auditPages: ws.auditPages + 1 };
    case "invoices-loaded":
      return { ...ws, invoicesLoaded: true };
  }
}

export function reduce(state: AdminState, action: Action): AdminState {
  const ws = state[action.workspace];
  if (!ws) return state;
  return { ...state, [action.workspace]: change(ws, action) };
}

/**
 * The change that takes `action` back, read from the state before it: a role set back, a member
 * or an invitation put back where it was. Undefined for a change Undo is not offered for. Each
 * takes back its own change alone, so an Undo after later changes leaves those standing.
 */
export function undoOf(state: AdminState, action: Action): Action | undefined {
  const ws = state[action.workspace];
  if (!ws) return undefined;
  const { workspace } = action;
  switch (action.type) {
    case "set-role": {
      const member = ws.members.find((each) => each.login === action.login);
      return (
        member && {
          workspace,
          type: "set-role",
          login: member.login,
          role: member.role,
        }
      );
    }
    case "remove-member": {
      const index = ws.members.findIndex((each) => each.login === action.login);
      return index < 0
        ? undefined
        : {
            workspace,
            type: "insert-member",
            member: ws.members[index],
            index,
          };
    }
    case "revoke": {
      const index = ws.invitations.findIndex((each) => each.id === action.id);
      return index < 0
        ? undefined
        : {
            workspace,
            type: "restore-invitation",
            invitation: ws.invitations[index],
            index,
          };
    }
    default:
      return undefined;
  }
}

/** The signed-in account's role in `ws`. */
export const myRole = (ws: WorkspaceState): Role | undefined =>
  ws.members.find((member) => member.login === ME)?.role;

export const owners = (ws: WorkspaceState) =>
  ws.members.filter((member) => member.role === "owner");

export const isExpired = (invitation: Invitation) =>
  invitation.expiresAt.getTime() <= NOW.getTime();

/** The share of a limit at which a meter warns. */
export const WARN_AT = 0.8;

export function intentFor(value: number, max: number) {
  if (value >= max) return "danger" as const;
  if (value >= max * WARN_AT) return "warning" as const;
  return undefined;
}

export { countByRole, withoutTwoStep };
