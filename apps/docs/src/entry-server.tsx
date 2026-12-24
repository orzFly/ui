import { ThemeProvider } from "@orz/ui/theme";
import { type ReactElement, StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { prerender } from "react-dom/static";
import type { RenderedPage } from "../scripts/html.ts";
import { App } from "./app.tsx";
import { StaticMarkup } from "./as-served.tsx";
import { askForSkin, wearSkin } from "./demos/demo-page-first-frame.tsx";
import { headOf } from "./head.ts";
import { loadPage, pages } from "./pages.ts";
import { BASE, Router } from "./router.tsx";
import { routeFromPathname } from "./routes.ts";
import { createThemes } from "./themes.ts";

/** Every route the site prerenders, with its page file as the client manifest keys it. */
export const routes = () =>
  pages.map(({ route, file, meta }) => ({
    route,
    file: `src/${file.slice(2)}`,
    meta,
  }));

export { nav } from "./pages.ts";

const themes = createThemes();

const staticMarkup = (element: ReactElement) =>
  renderToStaticMarkup(<ThemeProvider store={themes}>{element}</ThemeProvider>);

/** One page as HTML, from the pathname it is served at (base included). */
export async function render(pathname: string): Promise<RenderedPage> {
  const route = routeFromPathname(pathname, BASE);
  const page = await loadPage(route);
  // prerender, unlike renderToString, waits for what suspends: a renderer whose component is a
  // chunk of its own draws its view into the page rather than its wait.
  const { prelude } = await prerender(
    <StrictMode>
      <StaticMarkup value={staticMarkup}>
        <Router initial={route}>
          <App />
        </Router>
      </StaticMarkup>
    </StrictMode>,
    // Past this size React writes a boundary's content at the end of the page, behind its
    // fallback, for an inline script to swap in: a page served whole has nothing to stream.
    { progressiveChunkSize: Number.POSITIVE_INFINITY },
  );
  const html = await new Response(prelude).text();
  const head = headOf(page?.meta, BASE, route);
  return {
    status: page ? 200 : 404,
    // On the pages that put the skin on, and no other.
    head: html.includes(wearSkin)
      ? `${head}\n    <script>${askForSkin}</script>`
      : head,
    html,
  };
}
