// A build that runs away should fail with a message rather than take a shared machine's memory: on
// a box with no swap, the kernel's OOM killer is slow to step in, and until it does every process
// on it crawls.
import { Worker } from "node:worker_threads";

const GIB = 2 ** 30;

/** What a build process may take before its guard stops it. */
export interface MemoryLimits {
  /** The most it may hold resident, in bytes. */
  maxResident: number;
  /**
   * The least the machine must have left, in bytes, while the process holds more than `minHeld`:
   * a machine short of memory loses the build rather than locking up. Linux only: elsewhere Node
   * reports the pages no one uses, which run low in normal use.
   */
  minAvailable: number;
  /** Under this much resident the process is no cause of a shortage, and runs on. */
  minHeld: number;
}

/**
 * The ceiling is for a build that runs away, not one that grew: it sits well above the heaviest
 * build process (Storybook's, about 2.3 GB).
 */
export const BUILD_LIMITS: MemoryLimits = {
  maxResident: 6 * GIB,
  minAvailable: 1 * GIB,
  minHeld: GIB / 2,
};

// CommonJS, which is how Node runs an eval worker. `availableMemory()` is the machine's
// MemAvailable, or what a cgroup's limit leaves, whichever is less.
const WATCH = `
const { workerData } = require("node:worker_threads");
const { writeSync } = require("node:fs");
const { label, maxResident, minAvailable, minHeld, linux } = workerData;
const mb = (bytes) => \`\${Math.round(bytes / 2 ** 20)} MB\`;
setInterval(() => {
  const held = process.memoryUsage.rss();
  let why;
  if (held > maxResident) {
    why = \`it held \${mb(held)}, past its ceiling of \${mb(maxResident)}\`;
  } else if (linux && held > minHeld) {
    const left = process.availableMemory();
    if (left < minAvailable) {
      why = \`the machine had \${mb(left)} available, under \${mb(minAvailable)}, while it held \${mb(held)}\`;
    }
  }
  if (why === undefined) return;
  writeSync(2, \`\\n\${label}: stopped, because \${why} (scripts/memory-guard.ts).\\n\`);
  process.kill(process.pid, "SIGKILL");
}, 200);
`;

/**
 * Watches this process's memory from a thread of its own and kills the process when it passes its
 * limits. A thread, because what runs away may hold the main one: Tailwind reads a source tree in
 * one synchronous call. Returns the function that ends the watch; a process that never calls it
 * still exits, as the thread does not keep it alive.
 */
export function guardMemory(
  label: string,
  limits: MemoryLimits = BUILD_LIMITS,
): () => Promise<void> {
  const worker = new Worker(WATCH, {
    eval: true,
    workerData: { label, ...limits, linux: process.platform === "linux" },
  });
  worker.unref();
  return async () => {
    await worker.terminate();
  };
}
