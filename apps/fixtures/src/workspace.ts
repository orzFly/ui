/**
 * The workspaces of an app's admin and its sign-in page: the people, their roles, invitations, an
 * audit log, usage and invoices. Every time is reckoned from `NOW`, so a page drawn against it
 * reads the same on any day.
 */

/** The moment the demos take for now; give it to `TimestampProvider`. */
export const NOW = new Date("2026-12-01T13:50:00Z");

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const after = (ms: number) => new Date(NOW.getTime() + ms);

export type Role = "owner" | "admin" | "member" | "guest";

/** Most power first. */
export const ROLES: readonly Role[] = ["owner", "admin", "member", "guest"];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  guest: "Guest",
};

export interface Person {
  login: string;
  email: string;
  /** A coding agent or a bot rather than a person. */
  agent?: boolean;
}

const person = (login: string, agent?: true): Person => ({
  login,
  email: `${login}@example.com`,
  ...(agent && { agent }),
});

export const PEOPLE: Readonly<Record<string, Person>> = Object.fromEntries(
  [
    person("alice"),
    person("bob"),
    person("carol"),
    person("dave"),
    person("erin"),
    person("frank"),
    person("grace"),
    person("heidi"),
    person("ivan"),
    person("judy"),
    person("claude-agent", true),
    person("bot-one", true),
    person("newcomer"),
    person("user"),
  ].map((each) => [each.login, each]),
);

export interface Member {
  login: string;
  role: Role;
  /** Whether they sign in with a second step. */
  twoStep: boolean;
  /** Null for one who has never signed in. */
  lastActive: Date | null;
}

export interface Invitation {
  id: string;
  email: string;
  role: Role;
  /** The login of the member who sent it. */
  by: string;
  sentAt: Date;
  expiresAt: Date;
}

export type AuditKind = "members" | "sign-in" | "settings" | "tokens";

export const AUDIT_KINDS: readonly AuditKind[] = [
  "members",
  "sign-in",
  "settings",
  "tokens",
];

export const AUDIT_KIND_LABEL: Record<AuditKind, string> = {
  members: "Members",
  "sign-in": "Sign-in",
  settings: "Settings",
  tokens: "Tokens",
};

export interface AuditEntry {
  id: string;
  at: Date;
  /** The login of who did it. */
  actor: string;
  kind: AuditKind;
  /** What they did, worded to follow their name. */
  action: string;
  /** Where from; documentation addresses only. */
  ip: string;
}

export interface Invoice {
  id: string;
  date: Date;
  amount: number;
  currency: "EUR";
}

export interface Workspace {
  id: string;
  name: string;
  host: string;
  createdAt: Date;
  plan: { name: string; seats: number; renewsOn: Date };
  /** What the files take, by kind, in bytes. */
  storage: { kind: string; bytes: number }[];
  storageLimit: number;
  /** Whether every member must sign in with a second step. */
  requireTwoStep: boolean;
  /** The role an invitation offers unless its sender picks another. */
  defaultRole: Role;
  members: Member[];
  invitations: Invitation[];
  /** Newest first. */
  audit: AuditEntry[];
  /** Newest first. */
  invoices: Invoice[];
  /**
   * Sign-ins a day over the last 14 days, oldest first, each day from its midnight UTC to the
   * next; the last is today, still counting. None for a workspace too new to have them.
   */
  signIns: { start: Date; count: number }[];
  /** How many members signed in over those days. */
  signedIn: number;
}

/** The plans a workspace can be on, cheapest first; `perSeat` is in euros a month. */
export const PLANS: readonly {
  name: string;
  seats: number;
  perSeat: number;
}[] = [
  { name: "Starter", seats: 5, perSeat: 0 },
  { name: "Team", seats: 20, perSeat: 8 },
  { name: "Business", seats: 50, perSeat: 12 },
];

const GB = 1_000_000_000;

/** Each actor's usual address, from the three documentation ranges. */
const IP: Record<string, string> = {
  alice: "192.0.2.10",
  bob: "192.0.2.24",
  carol: "198.51.100.7",
  dave: "198.51.100.31",
  erin: "203.0.113.50",
  frank: "192.0.2.77",
  grace: "198.51.100.62",
  heidi: "203.0.113.9",
  ivan: "192.0.2.140",
  judy: "198.51.100.118",
  "claude-agent": "203.0.113.24",
  "bot-one": "203.0.113.25",
  newcomer: "192.0.2.201",
  user: "198.51.100.200",
};

type Entry = [
  ms: number,
  actor: string,
  kind: AuditKind,
  action: string,
  ip?: string,
];

const entries = (prefix: string, list: Entry[]): AuditEntry[] =>
  list.map(([ms, actor, kind, action, ip], index) => ({
    id: `${prefix}-${index + 1}`,
    at: ago(ms),
    actor,
    kind,
    action,
    ip: ip ?? IP[actor],
  }));

// The older half of Platform team's log, in turn from a few people's habits, so the log runs to
// three pages.
const ROUTINE: [actor: string, kind: AuditKind, action: string][] = [
  ["claude-agent", "tokens", "used the access token ci-runner"],
  ["frank", "sign-in", "signed in"],
  ["bob", "members", "changed judy's role to Member"],
  ["grace", "sign-in", "signed in"],
  ["bot-one", "tokens", "used the access token release-bot"],
  ["alice", "settings", "changed the workspace's address"],
  ["ivan", "sign-in", "signed in from a new browser"],
  ["carol", "tokens", "revoked the access token old-deploy"],
  ["judy", "sign-in", "signed in"],
  ["dave", "sign-in", "failed to sign in: wrong password"],
];

const PLATFORM_AUDIT = entries("platform", [
  [14 * MINUTE, "erin", "sign-in", "signed in from a new browser"],
  [2 * HOUR, "alice", "members", "changed carol's role to Admin"],
  [3 * HOUR, "carol", "members", "invited trent@example.com as a Guest"],
  [26 * HOUR, "bob", "tokens", "created the access token deploy-preview"],
  [2 * DAY, "bob", "members", "invited oscar@example.com as a Member"],
  [4 * DAY, "alice", "settings", "set the default role to Member"],
  [5 * DAY, "heidi", "sign-in", "failed to sign in: wrong password"],
  [6 * DAY, "newcomer", "members", "joined as a Guest"],
  [9 * DAY, "alice", "members", "invited peggy@example.com as an Admin"],
  [11 * DAY, "user", "members", "joined as a Guest"],
  [12 * DAY, "heidi", "sign-in", "signed in"],
  [13 * DAY, "alice", "settings", "renamed the workspace to Platform team"],
  ...Array.from(
    { length: 34 },
    (_, index): Entry => [
      (14 + index * 0.75) * DAY,
      ...ROUTINE[index % ROUTINE.length],
    ],
  ),
]);

const FIELD_NOTES_CREATED = ago(2 * HOUR);

/** A count a day to today, each day at its midnight UTC. */
const lastDays = (counts: number[]) => {
  const today = NOW.getTime() - (NOW.getTime() % DAY);
  return counts.map((count, index) => ({
    start: new Date(today - (counts.length - 1 - index) * DAY),
    count,
  }));
};

export const WORKSPACES: readonly Workspace[] = [
  {
    id: "platform-team",
    name: "Platform team",
    host: "platform.app.example",
    createdAt: new Date("2024-03-12T09:00:00Z"),
    plan: {
      name: "Team",
      seats: 20,
      renewsOn: new Date("2027-01-01T00:00:00Z"),
    },
    storage: [
      { kind: "Files", bytes: 7.4 * GB },
      { kind: "Attachments", bytes: 5.6 * GB },
      { kind: "Backups", bytes: 4.2 * GB },
    ],
    storageLimit: 20 * GB,
    requireTwoStep: false,
    defaultRole: "member",
    members: [
      { login: "alice", role: "owner", twoStep: true, lastActive: NOW },
      { login: "bob", role: "admin", twoStep: true, lastActive: ago(2 * HOUR) },
      {
        login: "carol",
        role: "admin",
        twoStep: true,
        lastActive: ago(26 * HOUR),
      },
      {
        login: "claude-agent",
        role: "member",
        twoStep: true,
        lastActive: ago(4 * MINUTE),
      },
      {
        login: "bot-one",
        role: "member",
        twoStep: false,
        lastActive: ago(HOUR),
      },
      {
        login: "dave",
        role: "member",
        twoStep: true,
        lastActive: ago(3 * DAY),
      },
      {
        login: "erin",
        role: "member",
        twoStep: false,
        lastActive: ago(14 * MINUTE),
      },
      {
        login: "frank",
        role: "member",
        twoStep: true,
        lastActive: ago(5 * HOUR),
      },
      {
        login: "grace",
        role: "member",
        twoStep: true,
        lastActive: ago(7 * HOUR),
      },
      {
        login: "heidi",
        role: "member",
        twoStep: false,
        lastActive: ago(12 * DAY),
      },
      {
        login: "ivan",
        role: "member",
        twoStep: true,
        lastActive: ago(5 * DAY),
      },
      {
        login: "judy",
        role: "member",
        twoStep: true,
        lastActive: ago(3 * HOUR),
      },
      {
        login: "newcomer",
        role: "guest",
        twoStep: true,
        lastActive: ago(2 * DAY),
      },
      { login: "user", role: "guest", twoStep: true, lastActive: null },
    ],
    invitations: [
      {
        id: "platform-trent",
        email: "trent@example.com",
        role: "guest",
        by: "carol",
        sentAt: ago(3 * HOUR),
        expiresAt: after(7 * DAY - 3 * HOUR),
      },
      {
        id: "platform-oscar",
        email: "oscar@example.com",
        role: "member",
        by: "bob",
        sentAt: ago(2 * DAY),
        expiresAt: after(5 * DAY),
      },
      {
        id: "platform-peggy",
        email: "peggy@example.com",
        role: "admin",
        by: "alice",
        sentAt: ago(9 * DAY),
        expiresAt: ago(2 * DAY),
      },
    ],
    audit: PLATFORM_AUDIT,
    invoices: Array.from({ length: 6 }, (_, index) => ({
      id: `INV-2026-${String(12 - index).padStart(2, "0")}`,
      date: new Date(Date.UTC(2026, 11 - index, 1)),
      amount: 160,
      currency: "EUR" as const,
    })),
    signIns: lastDays([9, 11, 10, 4, 3, 12, 13, 11, 12, 10, 3, 2, 12, 7]),
    signedIn: 11,
  },
  {
    id: "field-notes",
    name: "Field notes",
    host: "field-notes.app.example",
    createdAt: FIELD_NOTES_CREATED,
    plan: {
      name: "Starter",
      seats: 5,
      renewsOn: new Date("2027-01-01T00:00:00Z"),
    },
    storage: [
      { kind: "Files", bytes: 0.02 * GB },
      { kind: "Attachments", bytes: 0 },
      { kind: "Backups", bytes: 0 },
    ],
    storageLimit: 2 * GB,
    requireTwoStep: true,
    defaultRole: "member",
    members: [
      { login: "alice", role: "owner", twoStep: true, lastActive: NOW },
    ],
    invitations: [],
    audit: [],
    invoices: [],
    signIns: [],
    signedIn: 0,
  },
  {
    id: "design-guild",
    name: "Design guild",
    host: "design-guild.app.example",
    createdAt: new Date("2025-05-20T09:00:00Z"),
    plan: {
      name: "Team",
      seats: 10,
      renewsOn: new Date("2026-12-20T00:00:00Z"),
    },
    storage: [
      { kind: "Files", bytes: 3.1 * GB },
      { kind: "Attachments", bytes: 1.4 * GB },
      { kind: "Backups", bytes: 0.9 * GB },
    ],
    storageLimit: 20 * GB,
    requireTwoStep: false,
    defaultRole: "guest",
    members: [
      {
        login: "carol",
        role: "owner",
        twoStep: true,
        lastActive: ago(26 * HOUR),
      },
      { login: "alice", role: "admin", twoStep: true, lastActive: NOW },
      {
        login: "dave",
        role: "member",
        twoStep: true,
        lastActive: ago(3 * DAY),
      },
      {
        login: "grace",
        role: "member",
        twoStep: true,
        lastActive: ago(7 * HOUR),
      },
      {
        login: "heidi",
        role: "member",
        twoStep: false,
        lastActive: ago(12 * DAY),
      },
      {
        login: "newcomer",
        role: "guest",
        twoStep: false,
        lastActive: ago(2 * DAY),
      },
    ],
    invitations: [
      {
        id: "design-trent",
        email: "trent@example.com",
        role: "member",
        by: "carol",
        sentAt: ago(DAY),
        expiresAt: after(6 * DAY),
      },
    ],
    audit: entries("design", [
      [26 * HOUR, "carol", "members", "invited trent@example.com as a Member"],
      [2 * DAY, "newcomer", "members", "joined as a Guest"],
      [3 * DAY, "dave", "sign-in", "signed in"],
      [6 * DAY, "carol", "settings", "set the default role to Guest"],
      [9 * DAY, "grace", "tokens", "created the access token asset-sync"],
      [15 * DAY, "carol", "members", "changed alice's role to Admin"],
    ]),
    invoices: Array.from({ length: 4 }, (_, index) => ({
      id: `INV-DG-2026-${String(11 - index).padStart(2, "0")}`,
      date: new Date(Date.UTC(2026, 10 - index, 20)),
      amount: 80,
      currency: "EUR" as const,
    })),
    signIns: lastDays([3, 4, 2, 0, 1, 5, 4, 3, 4, 2, 0, 1, 3, 2]),
    signedIn: 5,
  },
];

/** How many members hold each role. */
export function countByRole(members: readonly Member[]): Record<Role, number> {
  const counts: Record<Role, number> = {
    owner: 0,
    admin: 0,
    member: 0,
    guest: 0,
  };
  for (const { role } of members) counts[role] += 1;
  return counts;
}

/** The members who sign in with a password alone. */
export function withoutTwoStep(members: readonly Member[]): Member[] {
  return members.filter((member) => !member.twoStep);
}
