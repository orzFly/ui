import type { LogLevel } from "@orz/ui-ansi";

const E = "\x1b[";

// A fixed seed, so every load of the story draws the same log.
export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An OSC 8 hyperlink: `text` that opens `url`. */
export function link(url: string, text: string): string {
  return `\x1b]8;;${url}\x1b\\${text}\x1b]8;;\x1b\\`;
}

export const WORDS =
  "fetch resolve module chunk worker cache build emit bundle asset graph queue upload retry 依赖 构建 缓存 タスク".split(
    " ",
  );

// Weighted towards info and debug, as real logs are.
const LEVEL_MIX: readonly LogLevel[] = [
  "info",
  "info",
  "info",
  "info",
  "debug",
  "debug",
  "trace",
  "warn",
  "error",
];

const UPPER: Record<LogLevel, string> = {
  fatal: "FATAL",
  error: "ERROR",
  warn: "WARN ",
  info: "INFO ",
  debug: "DEBUG",
  trace: "TRACE",
};
const PINO: Record<LogLevel, number> = {
  fatal: 60,
  error: 50,
  warn: 40,
  info: 30,
  debug: 20,
  trace: 10,
};
const SYSLOG: Record<LogLevel, number> = {
  fatal: 2,
  error: 3,
  warn: 4,
  info: 6,
  debug: 7,
  trace: 7,
};
const KLOG: Record<LogLevel, string> = {
  fatal: "F",
  error: "E",
  warn: "W",
  info: "I",
  debug: "I",
  trace: "I",
};
const LOGCAT: Record<LogLevel, string> = {
  fatal: "F",
  error: "E",
  warn: "W",
  info: "I",
  debug: "D",
  trace: "V",
};
const ANSI_COLOUR: Record<LogLevel, string> = {
  fatal: "1;91",
  error: "1;31",
  warn: "33",
  info: "32",
  debug: "34",
  trace: "90",
};

/**
 * `count` lines in every format the default level detector reads, with Java and Python traces,
 * `\r` progress bars, OSC 8 links and a few lines that contain `needle`.
 */
export function largeLog(count: number): string {
  const random = mulberry32(49);
  const pick = <T>(items: readonly T[]) =>
    items[Math.floor(random() * items.length)];
  const message = () =>
    Array.from({ length: 3 + Math.floor(random() * 12) }, () =>
      pick(WORDS),
    ).join(" ");
  // Spread over the log, so stepping through them scrolls a long way.
  const needles = new Set([
    1_234, 31_337, 64_000, 99_999, 137_500, 163_210, 188_888, 199_000,
  ]);
  const out: string[] = [];
  let ms = 0;
  while (out.length < count) {
    const i = out.length;
    const roll = needles.has(i) ? 1 : random();
    if (roll < 0.03) {
      out.push(
        [10, 40, 70, 100]
          .map((p) => {
            const done = Math.round(p / 5);
            return `${E}36m[${"#".repeat(done)}${" ".repeat(20 - done)}]${E}0m ${p}%`;
          })
          .join("\r"),
      );
      continue;
    }
    if (roll < 0.04) {
      out.push(
        `see ${link(`https://example.com/run/${i}`, `https://example.com/run/${i}`)}`,
      );
      continue;
    }
    ms += Math.floor(random() * 40);
    const date = new Date(Date.UTC(2026, 9, 23, 9) + ms);
    const iso = date.toISOString();
    const clock = iso.slice(11, 23);
    const level = random() < 0.003 ? "fatal" : pick(LEVEL_MIX);
    const text = needles.has(i)
      ? `${message()} needle in line ${i + 1}`
      : message();
    if (random() < 0.01) {
      out.push(
        `${E}90m${clock}${E}0m ${E}${ANSI_COLOUR[level]}m${UPPER[level]}${E}0m ${text}`,
      );
      continue;
    }
    switch (Math.floor(random() * 12)) {
      case 0:
        out.push(
          `{"level":"${level}","time":"${iso}","msg":"${text}","host":"host-one"}`,
        );
        break;
      case 1:
        out.push(
          `{"level":${PINO[level]},"time":${date.getTime()},"msg":"${text}","pid":4121}`,
        );
        break;
      case 2:
        out.push(`level=${level} ts=${iso} msg="${text}" attempt=1`);
        break;
      case 3:
        out.push(
          `<${8 + SYSLOG[level]}>Oct 23 ${clock.slice(0, 8)} host-one app[4121]: ${text}`,
        );
        break;
      case 4:
        out.push(
          `${KLOG[level]}1023 ${clock}000    4121 controller.go:${100 + (i % 300)}] ${text}`,
        );
        break;
      case 5:
        out.push(
          random() < 0.5
            ? `${LOGCAT[level]}/Worker( 4121): ${text}`
            : `10-23 ${clock}  4121  4133 ${LOGCAT[level]} Worker: ${text}`,
        );
        break;
      case 6:
        out.push(`[${iso} ${UPPER[level]} app::sync] ${text}`);
        break;
      case 7:
        out.push(random() < 0.5 ? `${level}: ${text}` : `npm ${level} ${text}`);
        break;
      default:
        out.push(
          `2026-10-23 ${clock} ${UPPER[level]} [pool-${i % 8}] c.e.app.Worker - ${text}`,
        );
    }
    if (level === "error" && random() < 0.15) {
      if (random() < 0.5) {
        out.push(
          "java.lang.IllegalStateException: worker has no owner",
          "\tat com.example.app.Worker.run(Worker.java:88)",
          "\tat java.base/java.lang.Thread.run(Thread.java:1583)",
          "\t... 12 more",
          "Caused by: java.sql.SQLException: timeout after 5000 ms in pool",
          "\tat com.example.db.Pool.acquire(Pool.java:120)",
        );
      } else {
        out.push(
          "Traceback (most recent call last):",
          '  File "worker.py", line 12, in <module>',
          "    run(queue)",
          '  File "worker.py", line 40, in run',
          "    raise ValueError(job)",
          "ValueError: job has no owner",
        );
      }
    }
    if (random() < 0.002) out.push("", "Done in 3.2s.");
  }
  out.length = count;
  return out.join("\n");
}

const STEPS = [
  "resolve release 4.2.0 from registry.example",
  "pull image app:4.2.0",
  "verify checksum",
  "render config for region eu-1",
  "open tunnel to db.example",
  "warm asset cache",
  "check health of worker",
  "copy static files",
];

/**
 * A deploy's log, 228 lines of which the last ten say why it failed: long enough for a document to
 * cut, with a few lines at its top too long for the page, and no level above error.
 */
export function deployLog(): string {
  const random = mulberry32(259);
  const next = (n: number) => Math.floor(random() * n);
  const out: string[] = [];
  let ms = Date.UTC(2026, 9, 23, 9, 14, 2);
  const line = (level: LogLevel, thread: string, text: string) => {
    ms += 20 + next(400);
    const at = new Date(ms).toISOString().slice(0, 23).replace("T", " ");
    out.push(`${at} ${UPPER[level]} [${thread}] ${text}`);
  };
  line("info", "main", "deploy.Runner - deploy 4.2.0 to production, 3 regions");
  line("info", "main", "deploy.Runner - runner bot-one, node 22.20.0");
  line("debug", "main", "deploy.Config - loaded 42 keys from deploy.yaml");
  line(
    "info",
    "main",
    "deploy.Image - pulling registry.example/team/app:4.2.0@sha256:9f2c41d07b6e58a3 (7 layers, 184 MB), cache app-cache-eu-1",
  );
  line(
    "warn",
    "main",
    'deploy.Config - "pool.max" is deprecated and will be removed in 5.0, use "db.pool.size" instead (deploy.yaml:31)',
  );
  line(
    "info",
    "main",
    "deploy.Http - GET https://registry.example/v2/team/app/manifests/4.2.0?platform=linux/amd64 200 in 212 ms",
  );
  for (let i = 0; i < 211; i++) {
    const step = STEPS[next(STEPS.length)];
    const roll = next(100);
    const thread = `pool-${next(4) + 1}`;
    if (i === 61 || i === 148)
      line(
        "warn",
        thread,
        `deploy.Step - ${step}: slow, ${800 + next(900)} ms`,
      );
    else if (roll < 30)
      line("debug", thread, `deploy.Step - ${step}: cache hit`);
    else if (roll < 36)
      line("trace", thread, `deploy.Step - acquire conn-${next(9)}`);
    else
      line(
        "info",
        thread,
        `deploy.Step - ${step}: done in ${40 + next(700)} ms`,
      );
  }
  line("info", "migrate", "db.Migrator - 41 migrations already applied");
  line("info", "migrate", "db.Migrator - applying 0042_add_owner");
  line("warn", "migrate", "db.Migrator - table items is locked, waiting");
  line("error", "migrate", "db.Migrator - migration 0042_add_owner failed");
  out.push(
    'java.sql.SQLException: column "owner_id" contains null values',
    "\tat com.example.db.Migrator.apply(Migrator.java:118)",
    "\tat com.example.db.Migrator.run(Migrator.java:64)",
    "\tat com.example.deploy.Runner.main(Runner.java:31)",
  );
  line("info", "migrate", "db.Migrator - rolled back to 0041");
  line("error", "main", "deploy.Runner - 4.2.0 was not released");
  out.push("Error: Process completed with exit code 1.");
  return out.join("\n");
}
