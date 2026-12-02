// A directory served over HTTP on 127.0.0.1, for the scripts that open a built Storybook or docs
// site in a browser (visual-check.ts, apps/docs/scripts/wall.ts).
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, normalize, sep } from "node:path";

const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
  ".md": "text/markdown",
  ".txt": "text/plain",
};

export interface ServeOptions {
  /** The port; 0 takes any free one, which the URL returned names. */
  port: number;
  /**
   * The path the files are served under, as a site built for it expects (`/ui/`): a request
   * outside it is not found. Default `/`.
   */
  base?: string;
}

/** Serves `dir`; `url` is the server's origin, with no path. */
export function serve(
  dir: string,
  { port, base = "/" }: ServeOptions,
): Promise<{ url: string; server: Server }> {
  const root = normalize(dir.endsWith(sep) ? dir : dir + sep);
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(
      new URL(req.url ?? "/", "http://x").pathname,
    );
    if (!pathname.startsWith(base)) {
      res.writeHead(404).end();
      return;
    }
    const path = normalize(`/${pathname.slice(base.length)}`);
    let file = join(root, path);
    if (!(file + sep).startsWith(root) || !existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    if (statSync(file).isDirectory()) {
      // As a static host answers: the page's relative addresses resolve against the slash.
      if (!pathname.endsWith("/")) {
        res.writeHead(301, { location: `${pathname}/` }).end();
        return;
      }
      file = join(file, "index.html");
    }
    if (!existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    });
    res.end(readFileSync(file));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();
      const bound =
        typeof address === "object" && address !== null ? address.port : port;
      resolve({ url: `http://127.0.0.1:${bound}`, server });
    });
  });
}
