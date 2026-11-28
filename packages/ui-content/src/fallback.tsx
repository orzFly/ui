import type { ContentProps } from "./types.ts";

/**
 * The fallback, as a component, for renderers that decide to step aside: a plain `<pre><code>`
 * for inline text, and a download link (or the bare name when there is no `url`) for a file.
 */
export function ContentFallback({ source, className }: ContentProps) {
  if (source.kind === "inline") {
    return (
      <pre className={className}>
        <code
          className={
            source.lang === undefined ? undefined : `language-${source.lang}`
          }
        >
          {source.text}
        </code>
      </pre>
    );
  }
  if (source.url === undefined) {
    return <span className={className}>{source.name}</span>;
  }
  return (
    <a className={className} href={source.url} download={source.name}>
      {source.name}
    </a>
  );
}
