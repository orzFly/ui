import handedDown from "virtual:orz-handed-down";
import installs from "virtual:orz-install";
import packageLooks from "virtual:orz-looks";
import packages from "virtual:orz-packages";
import themeTable from "virtual:orz-themes";
import { buttonVariants } from "@orz/ui/components/button";
import { CopyButton } from "@orz/ui/components/copy-button";
import { InlineCode } from "@orz/ui/components/inline-code";
import { Separator } from "@orz/ui/components/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import { TextLink } from "@orz/ui/components/text-link";
import { FENCE_COLLAPSE_LINES, FenceFrame } from "@orz/ui-code";
import { fenceTitle } from "@orz/ui-markdown/lib/fence-meta";
import { clsx } from "clsx";
import {
  type ComponentProps,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { BelowFloor } from "./below-floor.tsx";
import { Code } from "./code.tsx";
import { Do, DoDont, Dont } from "./do-dont.tsx";
import { Example } from "./example.tsx";
import { BASE, Link } from "./router.tsx";
import { storybookHref } from "./routes.ts";

function Anchor({ href = "", children, ...props }: ComponentProps<"a">) {
  // A site path is written from the root, as the spec's URLs are; the base
  // goes on here, so no page writes /ui/.
  if (href.startsWith("/")) {
    const [path = "", hash] = href.split("#");
    return (
      <TextLink asChild>
        <Link {...props} to={path} hash={hash ? `#${hash}` : ""}>
          {children}
        </Link>
      </TextLink>
    );
  }
  return (
    <TextLink {...props} href={href}>
      {children}
    </TextLink>
  );
}

function heading(Tag: "h2" | "h3", className: string, ruled = false) {
  return function Heading({ id, children }: ComponentProps<"h2">) {
    const title = (
      <Tag id={id} className={clsx("group", className)}>
        {children}
        {id && (
          <a
            href={`#${id}`}
            aria-label="Link to this section"
            data-pagefind-ignore
            className="ml-2 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 touch:hidden outline-none focus-visible:focus-ring"
          >
            #
          </a>
        )}
      </Tag>
    );
    if (!ruled) return title;
    return (
      <>
        {title}
        <Separator className="mb-4" />
      </>
    );
  };
}

/**
 * A fenced block; MDX hands it over as `<pre><code className="language-…">`, with the info string
 * after the tag as `data-meta`.
 */
function Pre({ children }: ComponentProps<"pre">) {
  const code = isValidElement(children)
    ? (children as ReactElement<{
        className?: string;
        children?: ReactNode;
        "data-meta"?: string;
      }>)
    : null;
  const lang = /language-(\S+)/.exec(code?.props.className ?? "")?.[1] ?? "";
  const text = String(code?.props.children ?? "").replace(/\n$/, "");
  return (
    <CodeFrame lang={lang} meta={code?.props["data-meta"]} contents={text} />
  );
}

/**
 * A page's block of code, framed as a fence in a document is: Copy on a chip or a header, a
 * header with Download when it names a file (`title="retry.ts"`), and the cut past
 * `FENCE_COLLAPSE_LINES`.
 */
function CodeFrame({
  lang,
  meta,
  contents,
}: {
  lang: string;
  meta?: string;
  contents: string;
}) {
  return (
    <div
      // The page's Markdown copy writes the fence here with its info string as written.
      data-fence={meta === undefined ? lang : `${lang} ${meta}`}
      className="my-5"
    >
      <FenceFrame
        text={contents}
        lang={lang}
        title={fenceTitle(meta)}
        collapsible={contents.split("\n").length > FENCE_COLLAPSE_LINES}
      >
        <Code lang={lang} contents={contents} />
      </FenceFrame>
    </div>
  );
}

function ProseTable(props: ComponentProps<"table">) {
  return (
    <div className="my-5">
      <Table variant="prose" {...props} />
    </div>
  );
}

export function installOf(pkg: string) {
  const install = installs.find(({ name }) => name === pkg);
  if (!install) throw new Error(`${pkg}: not a published package`);
  return install;
}

/** A package's install lines, as its README has them. */
function Install({ pkg }: { pkg: string }) {
  return <CodeFrame lang="bash" contents={installOf(pkg).block} />;
}

/** An install line in running text, with a button that copies it. */
export function Command({
  command,
  wrap = false,
}: {
  command: string;
  /**
   * Wraps a line too long for its box onto the next, a long word such as a URL anywhere, rather
   * than scrolling it: for a command that is read whole before it is run.
   */
  wrap?: boolean;
}) {
  const copy = (
    <CopyButton
      text={command}
      size="xs"
      aria-label={`Copy ${command}`}
      tooltip="Copy"
      className={clsx(wrap && "ml-0.5 align-middle")}
    />
  );
  // A wrapped line runs as text, so the button follows its last word rather than standing at the
  // edge of the box the wrapping filled.
  if (wrap) {
    return (
      <span className="wrap-anywhere">
        <InlineCode>{command}</InlineCode>
        {copy}
      </span>
    );
  }
  return (
    // A line too long for its box scrolls sideways, and the button stays in view beside it. On
    // touch a hit area tall, so the copy buttons of install lines one above the other share no tap.
    <span className="inline-flex max-w-full items-center gap-0.5 touch:min-h-touch">
      <span className="min-w-0 overflow-x-auto whitespace-nowrap">
        <InlineCode>{command}</InlineCode>
      </span>
      {copy}
    </span>
  );
}

/** Every package but `except`, each with its install line and the optional ones. */
function PackageInstalls({ except }: { except: string }) {
  return (
    <ProseTable>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Install</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {installs
          .filter(({ name }) => name !== except)
          .map((install) => (
            <TableRow key={install.name}>
              <TableCell>
                <InlineCode className="whitespace-nowrap">
                  {install.name}
                </InlineCode>
              </TableCell>
              {/* A cell grows to its longest line; held to the column's share, each install line
                  scrolls in its cell and its copy button stays in view beside it. */}
              <TableCell className="w-full max-w-0">
                <Command command={install.command} />
                {install.optional.map((group) => (
                  <p key={group.command} className="mt-1.5">
                    For{" "}
                    {group.for.map((entry, index) => (
                      <span key={entry}>
                        {index > 0 && ", "}
                        <InlineCode>{entry}</InlineCode>
                      </span>
                    ))}
                    : <Command command={group.command} />
                  </p>
                ))}
              </TableCell>
            </TableRow>
          ))}
      </TableBody>
    </ProseTable>
  );
}

/** Every package with its package.json description. */
function Packages() {
  return (
    <ProseTable>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>What it is</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {packages.map(({ name, description }) => (
          <TableRow key={name}>
            <TableCell>
              <InlineCode className="whitespace-nowrap">{name}</InlineCode>
            </TableCell>
            <TableCell>{description}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ProseTable>
  );
}

/** Every look `orz({ unstyled })` turns off, by package. */
function Looks() {
  return (
    <ProseTable>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Looks</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {packageLooks.map(({ package: name, looks }) => (
          <TableRow key={name}>
            <TableCell>
              <InlineCode className="whitespace-nowrap">{name}</InlineCode>
            </TableCell>
            <TableCell>
              <Names of={looks} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ProseTable>
  );
}

/** Names in a cell, each unbroken but for a selector's, which breaks between its classes; a comma between two. */
function Names({ of }: { of: readonly string[] }) {
  return of.map((name, index) => (
    <span key={name}>
      {index > 0 && ", "}
      <InlineCode>
        {name.split(" ").map((part, at) => (
          <Fragment key={part}>
            {at > 0 && " "}
            <span className="whitespace-nowrap">{part}</span>
          </Fragment>
        ))}
      </InlineCode>
    </span>
  ));
}

/** The most tokens a row of `HandedDown` lists, as a look may set any number. */
const LISTED = 4;

/** The tokens each look sets for what stands in its parts, which a skin sets once the look is off. */
function HandedDown() {
  return (
    <ProseTable>
      <TableHeader>
        <TableRow>
          <TableHead>Look</TableHead>
          <TableHead>On</TableHead>
          <TableHead>Sets</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {handedDown.map(({ look, on, tokens }) => (
          <TableRow key={on[0]}>
            <TableCell>
              <InlineCode className="whitespace-nowrap">{look}</InlineCode>
            </TableCell>
            <TableCell>
              <Names of={on} />
            </TableCell>
            <TableCell>
              {tokens.length > LISTED ? (
                <>
                  <Names of={tokens.slice(0, LISTED)} /> and{" "}
                  {tokens.length - LISTED} more
                </>
              ) : (
                <Names of={tokens} />
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ProseTable>
  );
}

/** `@orz/themes`' built-in themes, each side's own name and its variants, as its README has them. */
function BuiltinThemes() {
  return (
    <>
      <ProseTable>
        <TableHeader>
          <TableRow>
            <TableHead>Theme</TableHead>
            <TableHead>Import</TableHead>
            <TableHead>Light</TableHead>
            <TableHead>Dark</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {themeTable.rows.map(({ label, id, name, light, dark }) => (
            <TableRow key={id}>
              <TableCell>{label}</TableCell>
              <TableCell>
                <InlineCode>{name}</InlineCode>
                {name !== id && (
                  <>
                    {" "}
                    (<InlineCode>{id}</InlineCode>)
                  </>
                )}
              </TableCell>
              <TableCell>{light}</TableCell>
              <TableCell>{dark}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ProseTable>
      {themeTable.amoledEverywhere && (
        <p className="my-4 leading-prose">
          Every dark side can be shown in AMOLED, which makes the background
          true black.
        </p>
      )}
    </>
  );
}

/** A link styled as a button, for a page's calls to action. */
export function LinkButton({
  to,
  variant = "default",
  children,
}: {
  /** A path from the site root; `/storybook/` too. */
  to: string;
  variant?: "default" | "outline";
  children: ReactNode;
}) {
  return (
    <Link to={to} className={clsx(buttonVariants({ variant, size: "lg" }))}>
      {children}
    </Link>
  );
}

/** Storybook's root, or one page of it by title, for a link in prose. */
function StorybookLink({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return <TextLink href={storybookHref(BASE, title)}>{children}</TextLink>;
}

export const mdxComponents = {
  a: Anchor,
  h2: heading(
    "h2",
    "mt-12 pb-2 font-semibold text-heading-2 tracking-tight first:mt-0",
    true,
  ),
  h3: heading("h3", "mt-8 mb-3 font-semibold text-heading-3 tracking-tight"),
  p: (props: ComponentProps<"p">) => (
    <p className="my-4 max-w-prose leading-prose" {...props} />
  ),
  ul: (props: ComponentProps<"ul">) => (
    <ul
      className="my-4 ml-6 max-w-prose list-disc leading-prose [&>li:not(:last-child)]:mb-1.5"
      {...props}
    />
  ),
  ol: (props: ComponentProps<"ol">) => (
    <ol
      className="my-4 ml-6 max-w-prose list-decimal leading-prose [&>li:not(:last-child)]:mb-1.5"
      {...props}
    />
  ),
  blockquote: (props: ComponentProps<"blockquote">) => (
    <blockquote
      className="my-5 max-w-prose border-l-2 pl-4 text-muted-foreground"
      {...props}
    />
  ),
  hr: () => <hr className="my-10" />,
  code: InlineCode,
  pre: Pre,
  table: ProseTable,
  thead: TableHeader,
  tbody: TableBody,
  tr: TableRow,
  th: TableHead,
  td: TableCell,
  Do,
  DoDont,
  Dont,
  Example,
  BelowFloor,
  BuiltinThemes,
  HandedDown,
  Install,
  LinkButton,
  Looks,
  PackageInstalls,
  Packages,
  StorybookLink,
};
