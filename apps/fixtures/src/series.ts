/**
 * Series for the charts: counts a day, a stock and its parts over a month, CPU every ten
 * minutes, requests an hour, members by role and a year of sign-ins. Every time is reckoned
 * from `NOW` and written as an ISO string, the days at midnight UTC, so a chart drawn against
 * them reads the same on any day, given `TimestampProvider timeZone="UTC"`.
 */
import { NOW } from "./workspace.ts";

export { NOW };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Today's midnight, UTC. */
const TODAY = NOW.getTime() - (NOW.getTime() % DAY);
const iso = (time: number) => new Date(time).toISOString();

/** A deterministic wobble, so every capture draws the same. */
const wobble = (i: number, k: number) =>
  Math.round((Math.sin(i * 0.7 + k) + Math.sin(i * 0.23 + k * 2)) * 1.6);

/** `count` days to today, each `{ start, end }`, today's `partial`. */
function days<T extends object>(
  count: number,
  value: (i: number) => T,
): ({ start: string; end: string; partial?: boolean } & T)[] {
  return Array.from({ length: count }, (_, i) => {
    const start = TODAY - (count - 1 - i) * DAY;
    return {
      start: iso(start),
      end: iso(start + DAY),
      ...(i === count - 1 && { partial: true }),
      ...value(i),
    };
  });
}

const SIGN_INS = [9, 11, 10, 4, 3, 12, 13, 11, 12, 10, 3, 2, 12, 7];

/** Sign-ins a day over the last 14 days; today is still counting. */
export const signInDays = days(SIGN_INS.length, (i) => ({
  signIns: SIGN_INS[i] as number,
}));

/** The same, with a day of none (0) and a day whose count was lost (`null`). */
export const signInDaysWithGap = days(SIGN_INS.length, (i) => ({
  signIns: i === 6 ? null : i === 10 ? 0 : (SIGN_INS[i] as number),
}));

export interface FlowDay {
  start: string;
  end: string;
  partial?: boolean;
  backlog: number;
  todo: number;
  inProgress: number;
  review: number;
  ready: number;
  /** Cards left at the day's end; not known for two days. */
  remaining: number | null;
  /** Cards done that day; not known for two days. */
  completed: number | null;
  /** The cards done a day over the seven days to this one, of the days known. */
  completedWeek: number | null;
}

const COMPLETED = Array.from({ length: 30 }, (_, i) =>
  i === 11 || i === 12 ? null : Math.max(0, 2 + wobble(i, 6)),
);

/** A project's last 30 days: the cards in each status, those remaining and those completed. */
export const flowDays: FlowDay[] = days(30, (i) => {
  const backlog = Math.max(0, 4 + wobble(i, 1));
  const todo = Math.max(0, 3 + wobble(i, 2));
  const inProgress = Math.max(1, 6 + wobble(i, 3));
  const review = Math.max(0, 3 + wobble(i, 4));
  const ready = Math.max(0, 1 + Math.round(wobble(i, 5) / 2));
  const completed = COMPLETED[i] ?? null;
  const week = COMPLETED.slice(Math.max(0, i - 6), i + 1).filter(
    (count): count is number => count !== null,
  );
  return {
    backlog,
    todo,
    inProgress,
    review,
    ready,
    remaining:
      completed === null ? null : backlog + todo + inProgress + review + ready,
    completed,
    completedWeek:
      week.length === 0
        ? null
        : Math.round((week.reduce((sum, n) => sum + n, 0) / week.length) * 10) /
          10,
  };
});

/** The statuses of `flowDays`, first to last, as series. */
export const FLOW_STATUSES = [
  { key: "backlog", label: "Backlog" },
  { key: "todo", label: "Todo" },
  { key: "inProgress", label: "In progress" },
  { key: "review", label: "Review" },
  { key: "ready", label: "Ready" },
] as const;

const SCOPE = [
  848, 853, 866, 880, 885, 889, 889, 889, 889, 893, 905, 916, 935, 951, 978,
  980, 980, 980, 980, 980, 983, 989, 1010, 1035, 1042, 1060, 1068, 1110, 1166,
  1250,
];
const LEFT = [
  67, 56, 54, 41, 34, 31, 31, 31, 31, 31, 35, 35, 38, 36, 33, 32, 32, 32, 32,
  32, 33, 33, 38, 34, 36, 44, 38, 34, 35, 25,
];

export interface BurnDay {
  start: string;
  end: string;
  partial?: boolean;
  /** Every card the project has had by the day's end. */
  scope: number | null;
  /** Those done by then. */
  completed: number | null;
  /** Those left: the one less the other. */
  remaining: number | null;
}

/** An old project's last 30 days: its counts are large, and a month adds little to them. */
export const burnDays: BurnDay[] = days(SCOPE.length, (i) => {
  const scope = SCOPE[i] as number;
  const remaining = LEFT[i] as number;
  return { scope, completed: scope - remaining, remaining };
});

/** The same, with two stretches of days whose counts were lost. */
export const burnDaysWithGaps: BurnDay[] = burnDays.map((day, i) =>
  (i >= 10 && i <= 12) || i === 22
    ? { ...day, scope: null, completed: null, remaining: null }
    : day,
);

/**
 * 24 hours of CPU, in percent, every 10 minutes to now; 40 minutes are missing where the agent
 * stopped reporting.
 */
export const cpuSamples = Array.from({ length: 145 }, (_, i) => {
  const at = NOW.getTime() - (144 - i) * 10 * MINUTE;
  const hour = new Date(at).getUTCHours();
  const busy = hour >= 8 && hour <= 18 ? 1 : 0.35;
  const hole = i >= 60 && i < 64;
  const user =
    Math.round(
      (22 + 18 * busy + 9 * Math.sin(i / 5) + 6 * Math.sin(i / 1.7)) * 10,
    ) / 10;
  const system = Math.round((6 + 4 * busy + 2 * Math.sin(i / 3)) * 10) / 10;
  return {
    start: iso(at),
    user: hole ? null : user,
    system: hole ? null : system,
  };
});

/** `count` hours to this one, each `{ start, end }`, this hour's `partial`. */
function hours<T extends object>(
  count: number,
  value: (i: number) => T,
  last = NOW.getTime() - (NOW.getTime() % HOUR),
): ({ start: string; end: string; partial?: boolean } & T)[] {
  return Array.from({ length: count }, (_, i) => {
    const start = last - (count - 1 - i) * HOUR;
    return {
      start: iso(start),
      end: iso(start + HOUR),
      ...(i === count - 1 && { partial: true }),
      ...value(i),
    };
  });
}

/** Requests an hour over the last 48 hours; this hour is still counting. */
export const requestHours = hours(48, (i) => ({
  requests: Math.round(
    1200 + 900 * Math.sin((i - 6) / 3.8) + 300 * Math.sin(i * 1.3),
  ),
}));

/** Requests an hour over the last 30 days: 720 buckets. */
export const requestMonth = hours(720, (i) => ({
  requests: Math.round(
    1200 + 900 * Math.sin((i - 6) / 3.8) + 300 * Math.sin(i * 1.3),
  ),
}));

/**
 * Jobs an hour on Mar 8, 2026 in New York, the day its clocks went forward: 23 hours from
 * midnight to midnight.
 */
export const clockChangeHours = Array.from({ length: 23 }, (_, i) => {
  const start = Date.parse("2026-03-08T05:00:00Z") + i * HOUR;
  return {
    start: iso(start),
    end: iso(start + HOUR),
    jobs: 20 + Math.round(12 * Math.sin(i / 3.5) + 4 * Math.sin(i * 1.7)),
  };
});

/** A balance a day over two weeks, some days below zero. */
export const balanceDays = days(14, (i) => ({
  balance: Math.round(40 * Math.sin(i / 2.2) - 10 + wobble(i, 2) * 4),
}));

/** Members by role, most first. */
export const membersByRole = [
  { role: "Member", members: 9 },
  { role: "Guest", members: 3 },
  { role: "Admin", members: 2 },
  { role: "Bot", members: 2 },
  { role: "Owner", members: 1 },
];

/** Cards by label, with names long enough to be cut, and one count not known. */
export const cardsByLabel = [
  { label: "bug", cards: 14 },
  { label: "needs a design decision before work starts", cards: 9 },
  { label: "documentation and the guideline pages", cards: 6 },
  { label: "performance", cards: null },
  { label: "good first issue", cards: 2 },
];

/**
 * A year of sign-ins a day to today, `YYYY-MM-DD`, today still counting: weekdays busier, a
 * quiet August, and three days whose counts were lost.
 */
export const signInYear = Array.from({ length: 365 }, (_, i) => {
  const at = TODAY - (364 - i) * DAY;
  const date = iso(at).slice(0, 10);
  const weekday = new Date(at).getUTCDay();
  const month = new Date(at).getUTCMonth();
  const base = weekday === 0 || weekday === 6 ? 1.2 : 7;
  const season = month === 7 ? 0.3 : 1;
  const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
  const count = Math.max(
    0,
    Math.round(base * season * (0.4 + Math.abs(noise) * 1.4) - 1),
  );
  const lost = i === 120 || i === 121 || i === 122;
  return {
    date,
    count: lost ? null : i === 364 ? 4 : count,
    ...(i === 364 && { partial: true }),
  };
});

/** What a made-up project's cards go through, and when: each step's instants, earliest first. */
const cardSteps = (() => {
  let seed = 20261201;
  const random = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
    return seed / 2 ** 32;
  };
  const steps = {
    opened: [],
    started: [],
    reviewed: [],
    completed: [],
  } as Record<"opened" | "started" | "reviewed" | "completed", number[]>;
  const add = (step: keyof typeof steps, time: number) => {
    if (time <= NOW.getTime()) steps[step].push(time);
    return time;
  };
  // From some weeks before the year, so it does not begin with an empty project.
  for (let day = TODAY - 385 * DAY; day <= TODAY; day += DAY) {
    const age = (day - TODAY) / DAY + 364;
    const weekend = [0, 6].includes(new Date(day).getUTCDay());
    const pace =
      (weekend ? 0.8 : 3) *
      (0.55 + 0.55 * Math.sin(age / 23) ** 2 + (age > 335 ? 0.5 : 0)) *
      (random() < 0.08 ? 3 : 1);
    // Two weeks in the summer with hardly a card.
    const quiet = age > 210 && age < 224 ? 0.05 : 1;
    for (let n = Math.floor(pace * quiet + random()); n > 0; n--) {
      const hour = 8 + ((random() + random() + random()) / 3) * 14;
      const opened = add("opened", day + hour * HOUR);
      if (random() < 0.05) continue;
      const started = add("started", opened + (0.05 + random() ** 2 * 6) * DAY);
      const reviewed = add("reviewed", started + (0.1 + random() * 2.2) * DAY);
      add("completed", reviewed + (0.04 + random() * 1.4) * DAY);
    }
  }
  for (const times of Object.values(steps)) times.sort((a, b) => a - b);
  return steps;
})();

/** How many times a step was taken before an instant. */
function takenBefore(step: keyof typeof cardSteps, time: number): number {
  const times = cardSteps[step];
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((times[middle] as number) < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Every step taken from one instant to another. */
const changesIn = (start: number, end: number) =>
  (["opened", "started", "reviewed", "completed"] as const).reduce(
    (sum, step) => sum + takenBefore(step, end) - takenBefore(step, start),
    0,
  );

export interface CardBucket {
  start: string;
  end: string;
  partial?: boolean;
  /** Cards opened by the bucket's end, those completed, and those left. */
  scope: number;
  completed: number;
  remaining: number;
  /** Those left, by where they stand. */
  todo: number;
  inProgress: number;
  review: number;
  /** Cards opened, started, sent to review or completed in it. */
  changes: number;
}

/** The project's cards from `first` to now, in buckets of `every`. */
function cardBuckets(first: number, every: number): CardBucket[] {
  const rows: CardBucket[] = [];
  for (let start = first; start <= NOW.getTime(); start += every) {
    const end = start + every;
    const [scope, started, reviewed, completed] = (
      ["opened", "started", "reviewed", "completed"] as const
    ).map((step) => takenBefore(step, end)) as [number, number, number, number];
    rows.push({
      start: iso(start),
      end: iso(end),
      ...(end > NOW.getTime() && { partial: true }),
      scope,
      completed,
      remaining: scope - completed,
      todo: scope - started,
      inProgress: started - reviewed,
      review: reviewed - completed,
      changes: changesIn(start, end),
    });
  }
  return rows;
}

/**
 * A project's cards over the last 30 days in buckets of four hours, over its last 26 weeks in weeks from
 * Monday, and its changes a day over a year: counted from one log, so what is selected in one says the
 * same of the others.
 */
export const cardHours = cardBuckets(TODAY - 29 * DAY, 4 * HOUR);
export const cardWeeks = cardBuckets(
  // Dec 1, 2026 is a Tuesday.
  TODAY - (25 * 7 + 1) * DAY,
  7 * DAY,
);
export const cardYear = Array.from({ length: 365 }, (_, i) => {
  const start = TODAY - (364 - i) * DAY;
  return {
    date: iso(start).slice(0, 10),
    count: changesIn(start, start + DAY),
    ...(i === 364 && { partial: true }),
  };
});

/** The project's cards that took each step in a stretch of time. */
export const cardsIn = (start: number, end: number) => ({
  Opened: takenBefore("opened", end) - takenBefore("opened", start),
  Started: takenBefore("started", end) - takenBefore("started", start),
  "Sent to review":
    takenBefore("reviewed", end) - takenBefore("reviewed", start),
  Completed: takenBefore("completed", end) - takenBefore("completed", start),
});
