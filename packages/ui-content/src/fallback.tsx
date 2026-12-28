import { downloadUrlOf } from "./file-url.ts";
import type { ContentProps } from "./types.ts";

/**
 * The fallback, as a component, for renderers that decide to step aside: a plain `<pre><code>`
 * for inline text, and a download link (or the bare name when there is nothing to download, by
 * `downloadUrlOf`) for a file.
 */
export function ContentFallback({ source, className }: ContentProps) {
  if (source.kind === "inline") {
    return (
      <pre dir="ltr" className={className}>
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
  const download = downloadUrlOf(source);
  if (download === undefined) {
    return <span className={className}>{source.name}</span>;
  }
  return (
    <a className={className} href={download} download={source.name}>
      {source.name}
    </a>
  );
}
