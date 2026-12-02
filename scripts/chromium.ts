// A headless Chromium driven over the DevTools protocol, for the scripts that look at pages:
// visual-check.ts's captures and the docs site's demo pictures (apps/docs/scripts/wall.ts).
import { spawn } from "node:child_process";
import { accessSync, constants, existsSync, mkdirSync, rmSync } from "node:fs";
import { delimiter, join } from "node:path";
import { type Pointer, pointerArgs } from "./visual-pointer.ts";

const NAMES = ["chromium", "chromium-browser", "google-chrome"];

/**
 * The browser to launch: `CHROMIUM` when it is set, where an empty value says there is none;
 * otherwise the first of chromium, chromium-browser and google-chrome on `PATH`; else null.
 */
export function findChromium(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const named = env.CHROMIUM;
  if (named !== undefined) return named === "" ? null : named;
  for (const dir of (env.PATH ?? "").split(delimiter)) {
    if (dir === "") continue;
    for (const name of NAMES) {
      const path = join(dir, name);
      try {
        accessSync(path, constants.X_OK);
        return path;
      } catch {}
    }
  }
  return null;
}

/** One DevTools connection to the browser; each tab is a flat session on it. */
export class Cdp {
  #ws: WebSocket;
  #next = 1;
  #pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  #listeners = new Set<
    (method: string, params: unknown, sessionId?: string) => void
  >();

  private constructor(ws: WebSocket) {
    this.#ws = ws;
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id !== undefined) {
        const pending = this.#pending.get(message.id);
        this.#pending.delete(message.id);
        if (message.error) pending?.reject(new Error(message.error.message));
        else pending?.resolve(message.result);
      } else {
        for (const listener of this.#listeners) {
          listener(message.method, message.params, message.sessionId);
        }
      }
    });
  }

  static open(url: string): Promise<Cdp> {
    const ws = new WebSocket(url);
    return new Promise((resolve, reject) => {
      ws.addEventListener("open", () => resolve(new Cdp(ws)));
      ws.addEventListener("error", () =>
        reject(new Error(`cannot reach ${url}`)),
      );
    });
  }

  send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ): Promise<T> {
    const id = this.#next++;
    this.#ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => {
      // A page that hangs its renderer answers nothing; the caller replaces its tab.
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error(`${method}: no answer after 30s`));
      }, 30_000);
      this.#pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value as T);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
    });
  }

  on(listener: (method: string, params: unknown, sessionId?: string) => void) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  close() {
    this.#ws.close();
  }
}

export interface LaunchOptions {
  /** The browser's executable, as `findChromium` finds it. */
  path: string;
  /** The pointer, and its hover, the browser presents to every page; none leaves its own. */
  pointer?: Pointer;
  /**
   * A profile directory of its own: two browsers at once must not share one. Made here, and
   * removed when the browser closes.
   */
  profileDir: string;
}

/**
 * The command line `launchChromium` starts the browser with. Under CI (`CI` set, as GitHub Actions
 * sets it) the browser runs without its sandbox: Ubuntu's AppArmor, on the runners too, forbids
 * the unprivileged user namespaces the sandbox is built on, and Chromium stops at "No usable
 * sandbox!" before it opens a page. There it only opens a build of our own, served on 127.0.0.1,
 * so the sandbox would guard nothing; on a developer's machine it stays.
 */
export function chromiumArgs({
  pointer,
  profileDir,
  env = process.env,
}: Omit<LaunchOptions, "path"> & {
  env?: Record<string, string | undefined>;
}): string[] {
  const ci = env.CI !== undefined && !["", "0", "false"].includes(env.CI);
  return [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    "--force-color-profile=srgb",
    "--font-render-hinting=none",
    "--disable-gpu",
    // Rasterize in one pass on one thread: tiles rastered in parallel, or partially,
    // place an edge at a fractional position a pixel apart from one run to the next.
    "--num-raster-threads=1",
    "--disable-partial-raster",
    "--run-all-compositor-stages-before-draw",
    "--disable-checker-imaging",
    "--disable-lcd-text",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    ...(ci ? ["--no-sandbox"] : []),
    ...pointerArgs(pointer),
    "about:blank",
  ];
}

/** A headless browser, its DevTools connection, and `close`, which ends it and its profile. */
export async function launchChromium({
  path,
  pointer,
  profileDir,
}: LaunchOptions): Promise<{ cdp: Cdp; close: () => Promise<void> }> {
  mkdirSync(profileDir, { recursive: true });
  const child = spawn(path, chromiumArgs({ pointer, profileDir }), {
    stdio: ["ignore", "ignore", "pipe"],
  });
  // A path that cannot be run raises "error" and never "exit".
  const exited = new Promise<void>((resolve) => {
    child.once("exit", () => resolve());
    child.once("error", () => resolve());
  });
  const removeProfile = async () => {
    // Its helper processes may still be writing for a while after the browser exits, and put
    // back what was removed; a profile left behind after that is only disk under .tmp/.
    for (let tries = 0; tries < 20; tries++) {
      try {
        rmSync(profileDir, { recursive: true, force: true });
      } catch {}
      await new Promise((done) => setTimeout(done, 250));
      if (!existsSync(profileDir)) return;
    }
  };
  let cdp: Cdp;
  try {
    const endpoint = await new Promise<string>((resolve, reject) => {
      let log = "";
      child.stderr.on("data", (chunk: Buffer) => {
        log += chunk.toString();
        const match = /DevTools listening on (ws:\S+)/.exec(log);
        if (match) resolve(match[1]);
      });
      child.on("error", reject);
      child.on("exit", (code) =>
        reject(new Error(`chromium exited ${code}\n${log}`)),
      );
    });
    cdp = await Cdp.open(endpoint);
  } catch (error) {
    child.kill();
    await exited;
    await removeProfile();
    throw error;
  }
  return {
    cdp,
    close: async () => {
      cdp.close();
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
      await removeProfile();
    },
  };
}
