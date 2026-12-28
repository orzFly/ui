import { builtinThemes } from "@orz/themes";
import {
  PreviewCard,
  PreviewCardDescription,
  PreviewCardLabel,
  PreviewCardLink,
  PreviewCardPicture,
  PreviewCardTitle,
} from "@orz/ui/components/preview-card";
import { clsx } from "clsx";
import { type CSSProperties, type ReactNode, useState } from "react";
import type { DemoLook } from "../page.ts";
import { nav, pages } from "../pages.ts";
import { BASE, Link } from "../router.tsx";
import { type DemoPicture, picturesOf, SITE_THEME } from "./demo-pictures.ts";
import { usePictureTurn } from "./picture-queue.ts";

type Worn = Exclude<DemoLook, "site">;

/**
 * The look a picture wears, as the wall names it under the picture: the theme's name, and its
 * side where the theme has both (`Warm Ink dark`, `Tokyo Night`).
 */
export function lookLabel({ theme, mode }: Worn): string {
  const found = builtinThemes.find(({ id }) => id === theme);
  if (!found) throw new Error(`no built-in theme ${theme}`);
  const sides = found.light && found.dark ? ` ${mode}` : "";
  return `${found.label}${sides}`;
}

/** What a demo is, in the one clause its description opens with, before the colon. */
export function leadClause(description: string): string {
  const colon = description.indexOf(": ");
  return colon < 0 ? description : description.slice(0, colon);
}

/** The demos under /demos/, in the nav's order, each with its page's `meta`. */
function demos() {
  const node = nav.children.find(({ route }) => route === "/demos/");
  return (node?.children ?? []).flatMap(({ route }) => {
    const meta = pages.find((page) => page.route === route)?.meta;
    return meta ? [{ route, dir: route.split("/").at(-2) ?? "", meta }] : [];
  });
}

const src = ({ file }: DemoPicture) => `${BASE}demos/${file}`;

/** How many of the first cards a window shows as the page opens. */
const FIRST = 3;

/**
 * A demo's picture: the desktop one, and the phone one below `md`. The lead's pair comes twice,
 * light and dark, and the page's own side shows one: `dark:` is a style query, so a browser that
 * cannot ask it keeps the light picture and never fetches the dark one.
 */
function Pictures({
  dir,
  look,
  inPage,
}: {
  dir: string;
  look: DemoLook;
  inPage: boolean;
}) {
  const pictures = picturesOf(dir, look);
  const sides = look === "site" ? (["light", "dark"] as const) : [look.mode];
  return sides.map((mode) => {
    const desktop = pictures.find((p) => !p.phone && p.look.mode === mode);
    const phone = pictures.find((p) => p.phone && p.look.mode === mode);
    if (!desktop || !phone) return null;
    return (
      <Picture
        key={mode}
        desktop={desktop}
        phone={phone}
        inPage={inPage}
        className={clsx(
          look === "site" && mode === "dark" ? "hidden dark:block" : "block",
          look === "site" && mode === "light" && "dark:hidden",
        )}
      />
    );
  });
}

/** A clear pixel: with no address at all, Chromium draws a broken picture. */
const NOTHING =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const ratio = ({ size: [width, height] }: DemoPicture) =>
  `${width} / ${height}`;

/**
 * One picture, given its address when its turn comes (`usePictureTurn`): until then, and while it
 * is on its way, a blank sheet of the same size lies in its place. One that waits is in the HTML
 * as well for a page without scripts, where no turn comes.
 *
 * On paper the place takes the shape of the picture that is there. Chromium sizes the page by the
 * paper, where `md` may not hold, and keeps the picture it chose for the window.
 */
function Picture({
  desktop,
  phone,
  inPage,
  className,
}: {
  desktop: DemoPicture;
  phone: DemoPicture;
  inPage: boolean;
  className: string;
}) {
  const { ref, isDrawn, onSettled } = usePictureTurn(inPage);
  const [isBlank, setBlank] = useState(!isDrawn);
  const settled = () => {
    if (!isDrawn) return;
    setBlank(false);
    onSettled();
  };
  const source = (
    <source
      media="(width < 48rem)"
      srcSet={src(phone)}
      width={phone.size[0]}
      height={phone.size[1]}
    />
  );
  const sized = {
    width: desktop.size[0],
    height: desktop.size[1],
    decoding: "async",
  } as const;
  return (
    <>
      <picture
        ref={ref}
        className={clsx(className, !inPage && "noscript:hidden")}
        style={
          {
            "--phone": ratio(phone),
            "--desktop": ratio(desktop),
          } as CSSProperties
        }
      >
        {isDrawn && source}
        <img
          {...sized}
          alt=""
          // The lead's other side is out of sight, and not to be fetched.
          loading={inPage ? "lazy" : undefined}
          src={isDrawn ? src(desktop) : NOTHING}
          className={clsx(
            "aspect-(--phone) md:aspect-(--desktop) print:aspect-auto",
            isBlank && "bg-card",
          )}
          onLoad={settled}
          onError={settled}
        />
      </picture>
      {!inPage && (
        <noscript>
          <picture className={className}>
            {source}
            <img {...sized} alt="" loading="lazy" src={src(desktop)} />
          </picture>
        </noscript>
      )}
    </>
  );
}

function Label({ look }: { look: DemoLook }) {
  if (look !== "site") return lookLabel(look);
  return (
    <>
      <span className="dark:hidden">
        {lookLabel({ theme: SITE_THEME, mode: "light" })}
      </span>
      <span className="hidden dark:inline">
        {lookLabel({ theme: SITE_THEME, mode: "dark" })}
      </span>
    </>
  );
}

/**
 * The /demos/ page: every demo as a picture of itself in a look of its own, the one that leads
 * twice the size in the site's own theme. `children` is the page's note beside the lede.
 */
export function DemoWall({ children }: { children?: ReactNode }) {
  const meta = pages.find(({ route }) => route === "/demos/")?.meta;
  return (
    <div className="mx-auto flex max-w-screen-2xl flex-col px-5 pb-16">
      <header className="grid gap-x-3 gap-y-3 pt-8 pb-6 lg:grid-cols-3 lg:items-end lg:pt-10">
        <div className="lg:col-span-2">
          <h1 className="font-semibold text-heading-1 tracking-tight md:text-heading-1-wide">
            {meta?.title}
          </h1>
          <p className="mt-3 max-w-[40rem] text-pretty text-muted-foreground text-prose-lg">
            {meta?.description}
          </p>
        </div>
        {/* A step under the lede, and between lg and xl, where its column is narrowest, one
            more, so it stays as tall as the lede beside it. */}
        <div className="text-muted-foreground text-prose *:my-0 lg:text-prose-sm lg:*:leading-prose-sm xl:text-prose xl:*:leading-prose">
          {children}
        </div>
      </header>
      {/* A search for a demo belongs on its own page; an agent reading this one as Markdown
          finds the demos here. */}
      <ul
        data-pagefind-ignore
        data-markdown-keep
        className="grid grid-cols-2 gap-x-3 gap-y-5 lg:grid-cols-3"
      >
        {demos().map(({ route, dir, meta: demo }, index) => (
          <li
            key={route}
            className={clsx(
              // Or its frame is left at a sheet's foot, the picture on the next.
              "break-inside-avoid",
              index === 0 && "md:col-span-2 lg:row-span-2",
              // The foot of the lead's right column: what the lead's picture has over the
              // column falls between that column's two pictures.
              index === 2 && "lg:self-end",
            )}
          >
            {demo.look !== undefined && (
              <PreviewCard>
                <PreviewCardPicture>
                  <Pictures dir={dir} look={demo.look} inPage={index < FIRST} />
                </PreviewCardPicture>
                <PreviewCardTitle asChild>
                  <h2>
                    <PreviewCardLink asChild>
                      <Link to={route}>{demo.title}</Link>
                    </PreviewCardLink>
                  </h2>
                </PreviewCardTitle>
                <PreviewCardLabel aria-hidden>
                  <Label look={demo.look} />
                </PreviewCardLabel>
                <PreviewCardDescription>
                  {leadClause(demo.description ?? "")}
                </PreviewCardDescription>
              </PreviewCard>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
