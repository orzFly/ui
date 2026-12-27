import { Frame, FrameBar } from "@orz/ui/components/frame";
import { MatchedText } from "@orz/ui/components/matched-text";
import { Skeleton } from "@orz/ui/components/skeleton";
import {
  TITLE_KEEP_CHARS,
  ToolbarFocusable,
  ToolbarItem,
  ToolbarItemText,
} from "@orz/ui/components/toolbar";
import {
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { clsx } from "clsx";
import {
  type ComponentType,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useId,
  useMemo,
  useRef,
} from "react";
import { ClientOnly } from "../../hydrated.tsx";
import { useFirstInView } from "../../in-view.ts";
import { BASE } from "../../router.tsx";
import { storybookHref } from "../../routes.ts";

/**
 * How many cells a tile takes: a wide one two columns (only where the sheet has two), a tall one
 * two rows, a big one both.
 */
export type Span = "wide" | "tall" | "big";

/**
 * How a tile's body holds its sample: centred in the cell, filling it from the top with the
 * cell's padding, edge to edge in a box the cell sizes, which a viewer scrolls inside, or edge to
 * edge at its own height, which its row grows to (a player, whose picture's height follows the
 * tile's width).
 */
export type Fit = "center" | "fill" | "flush" | "flow";

export interface Tile {
  /** Its Storybook page's title, `ui-hex/HexEditor`: the tile's name and link come from it. */
  title: string;
  span?: Span;
  fit?: Fit;
  /** Drawn in the browser alone, a skeleton before, and mounted on first nearing view. */
  client?: boolean;
  /** The body lends its commands to the lid, as a viewer lends them to a card's header. */
  lends?: boolean;
  /** The body draws a popup of its own that the frame must not clip. */
  overflow?: boolean;
  Body: ComponentType<{ slot: ContentTitleBarSlot }>;
}

/** The export a page is named after, spelled as exported: `ui-hex/HexEditor` is `HexEditor`. */
export const nameOf = (title: string) => title.split("/").at(-1) ?? title;

/** The directory of the package a page belongs to: `ui-hex/HexEditor` is `ui-hex`. */
export const dirOf = (title: string) => title.split("/")[0] ?? title;

/**
 * The sheet's scroller, which a tile drawn in the browser alone watches to mount its body as it
 * comes near: a viewer a few screens down costs nothing until the reader scrolls to it.
 */
export const ScrollerContext = createContext<Element | null>(null);

const SPAN: Record<Span, string> = {
  wide: "@min-[30.5rem]:col-span-2",
  tall: "row-span-2",
  big: "row-span-2 @min-[30.5rem]:col-span-2",
};

const FIT: Record<Fit, string> = {
  center: "flex flex-wrap content-center items-center justify-center gap-2 p-3",
  fill: "grid content-start gap-2 p-3",
  flush: "",
  flow: "",
};

function Fallback({ still = false }: { still?: boolean }) {
  const bar = clsx("h-3.5", still && "animate-none");
  return (
    <div aria-busy="true" className="grid w-full content-start gap-2 p-3">
      <Skeleton className={clsx(bar, "w-3/4")} />
      <Skeleton className={clsx(bar, "w-1/2")} />
      <Skeleton className={clsx(bar, "w-2/3")} />
    </div>
  );
}

/**
 * The body once its tile has come within a screen of the sheet's view, and from then on. Until
 * then its bars stand still, as nobody sees them: a browser moves a pulse at every frame it draws,
 * out of view or not, and 126 of them doubled what each frame of a dialog's opening took.
 */
function Nearing({
  tile,
  children,
}: {
  tile: RefObject<Element | null>;
  children: ReactNode;
}) {
  const root = useContext(ScrollerContext);
  const near = useFirstInView(tile, { root, rootMargin: "100% 0px" });
  return near ? children : <Fallback still />;
}

/** One frame of the sheet: the export's name in the lid, linking to its page; the export below. */
export function TileFrame({ tile, query }: { tile: Tile; query: string }) {
  const nameId = useId();
  const ref = useRef<HTMLElement>(null);
  const slot = useContentTitleBarSlot();
  const fit = tile.fit ?? "center";
  // The same element at every key of the filter, which only marks the name: a tile's body is a
  // component's whole demo.
  const body = useMemo(
    () =>
      tile.client ? (
        <ClientOnly fallback={<Fallback />}>
          <Nearing tile={ref}>
            <tile.Body slot={slot} />
          </Nearing>
        </ClientOnly>
      ) : (
        <tile.Body slot={slot} />
      ),
    [tile, slot],
  );
  return (
    <Frame
      asChild
      className={clsx(
        "flex flex-col",
        tile.span && SPAN[tile.span],
        tile.overflow && "overflow-visible",
      )}
    >
      <article ref={ref} aria-labelledby={nameId}>
        <FrameBar aria-labelledby={nameId}>
          <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
            {/* On touch both cut the name only along the line: cut at its height, they would
                cut the link's hit area off there too. */}
            <ToolbarItemText
              id={nameId}
              className="-m-(--orz-ring-room) p-(--orz-ring-room) font-mono font-semibold text-foreground [--orz-ring-room:calc(var(--orz-focus-offset)+var(--orz-focus-width))] touch:overflow-x-clip touch:overflow-y-visible"
            >
              <ToolbarFocusable link>
                <a
                  href={storybookHref(BASE, tile.title)}
                  className="relative block truncate text-foreground no-underline outline-none hover:underline focus-visible:rounded-control focus-visible:focus-ring touch:overflow-x-clip touch:overflow-y-visible touch:hit-area-inline"
                >
                  <MatchedText text={nameOf(tile.title)} query={query} />
                </a>
              </ToolbarFocusable>
            </ToolbarItemText>
          </ToolbarItem>
          {tile.lends && (
            <>
              <ContentTitleBarOutlet slot={slot} />
              <ContentTitleBarOutlet slot={slot} part="copy" />
            </>
          )}
        </FrameBar>
        <div
          className={clsx(
            "relative min-h-0 min-w-0 flex-1 text-ui",
            FIT[fit],
            fit === "flush" && "overflow-hidden",
          )}
        >
          {fit === "flush" ? (
            <div className="absolute inset-0 overflow-auto">{body}</div>
          ) : (
            body
          )}
        </div>
      </article>
    </Frame>
  );
}
