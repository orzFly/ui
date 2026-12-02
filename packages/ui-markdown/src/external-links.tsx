import type { MarkdownPlugin } from "./plugin.ts";

export type ExternalLinksOptions = {
  /**
   * The origin a link has to leave to count as external. Default the page's origin; where there is
   * no page, as in a server render, only an absolute http(s) address counts. A server-rendered app
   * passes its origin, so the server and the browser mark the same links and hydration agrees: a
   * same-origin absolute link would otherwise get a new tab in the server's HTML and none in the
   * browser's.
   */
  origin?: string;
};

/**
 * Whether `href` leaves the app: an http(s) address on another origin. A relative or same-origin
 * URL is still the app's, and `mailto:` and friends hand off to another app rather than a page,
 * so a blank tab left behind would be all the reader got. With no origin, as on a server, a
 * relative address has nothing to resolve against and stays the app's.
 */
export function isExternalHref(
  href: string | undefined,
  origin: string | undefined = globalThis.location?.origin,
): boolean {
  if (href === undefined) return false;
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return false;
  }
  return (
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.origin !== origin
  );
}

/**
 * Opens external links in a new tab, with `rel="noopener noreferrer"`; `styles.css` draws a ↗
 * after each one but image links. Links stay real `<a href>`s, and every other link is untouched.
 * Leave it out of the list to keep every link in this tab, as when the reader has not asked for
 * new tabs. A page rendered on a server passes `origin`.
 *
 * Put it after the plugins that draw links of their own (`attachmentLinks`), so those claim
 * theirs first. Returns a new plugin on every call, so memoise the call along with the rest of
 * the plugin list.
 */
export function externalLinks(
  options: ExternalLinksOptions = {},
): MarkdownPlugin {
  return {
    name: "external-links",
    components: {
      a: function ExternalAnchor({ Next, ...props }) {
        if (!isExternalHref(props.href, options.origin)) {
          return <Next {...props} />;
        }
        return <Next {...props} target="_blank" rel="noopener noreferrer" />;
      },
    },
  };
}
