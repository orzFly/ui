import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { FENCE_COLLAPSE_LINES } from "@orz/ui-code";
import {
  ContentCollapse,
  ContentCollapseBody,
  ContentCopy,
  ContentDownload,
  ContentFrame,
  ContentHeader,
  ContentSourceToggle,
  iconFor,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import {
  type ComponentType,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { AsServed } from "./as-served.tsx";
import { Code } from "./code.tsx";
import { exampleSource } from "./example-source.ts";
import { ClientOnly } from "./hydrated.tsx";

export type Pointer = "fine" | "coarse";

/** Input that opens an overlay: a menu opens on pointerdown or a key, a dialog on the click after. */
const OPENING_INPUT = ["pointerdown", "keydown"];

/**
 * Carry the preview's forced pointer onto the overlays it opens. A menu, a
 * select or a dialog portals to `<body>`, outside the preview, and would
 * follow the device instead. A node added to `<body>` takes the attribute when
 * the last opening input landed in the preview or in an overlay it already
 * tagged, so a menu opened from a dialog follows too; one opened from the rest
 * of the page does not.
 */
export function useOverlaysFollow(
  preview: RefObject<HTMLElement | null>,
  pointer: Pointer | undefined,
) {
  useEffect(() => {
    const root = preview.current;
    if (pointer === undefined || root === null) return;
    const tagged = new Set<HTMLElement>();
    let ours = false;
    const onInput = (event: Event) => {
      const target = event.target;
      ours =
        target instanceof Node &&
        (root.contains(target) ||
          [...tagged].some((overlay) => overlay.contains(target)));
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (node instanceof HTMLElement) tagged.delete(node);
        }
        if (!ours) continue;
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          node.dataset.pointer = pointer;
          tagged.add(node);
        }
      }
    });
    observer.observe(document.body, { childList: true });
    for (const type of OPENING_INPUT) {
      document.addEventListener(type, onInput, true);
    }
    return () => {
      observer.disconnect();
      for (const type of OPENING_INPUT) {
        document.removeEventListener(type, onInput, true);
      }
      for (const overlay of tagged) delete overlay.dataset.pointer;
    };
  }, [preview, pointer]);
}

/**
 * A live example and the file it came from, in the frame and header a code block in a document
 * takes, built from its parts rather than `FenceFrame`: inside a `FenceFrame` the example's own
 * code blocks would leave their frames to it. Source swaps the preview for the file and back, as
 * a diagram's does; Download and Copy hand over the file in either view. Pointer and Touch force
 * the sizes of either pointer on the preview, and on the overlays it opens, through
 * `data-pointer`; Auto follows the device.
 *
 * `clientOnly` is for an example that reads the theme store or `matchMedia` while it renders, which
 * the server knows nothing of: the page is prerendered with the example as it is in the default
 * theme, so it has its height from the start, and the reader's own takes its place once hydrated.
 * `ground` lays the preview on the page's ground rather than the frame's card,
 * for an example whose modules stand on the ground in an app.
 */
export function Example({
  of: Component,
  clientOnly = false,
  ground = false,
}: {
  of: ComponentType;
  clientOnly?: boolean;
  ground?: boolean;
}) {
  const source = exampleSource(Component);
  const [pointer, setPointer] = useState<Pointer>();
  const [code, setCode] = useState(false);
  const preview = useRef<HTMLDivElement>(null);
  useOverlaysFollow(preview, pointer);
  if (source === undefined) {
    throw new Error(
      `${Component.name}: an example comes from a file under src/examples/`,
    );
  }
  const text = source.source.trimEnd();
  const lines = text.split("\n").length;
  const Marker = iconFor({ inline: { lang: "tsx", title: source.file } });
  return (
    <div
      // A demo's labels and its source would answer searches meant for the prose.
      data-pagefind-ignore
      // The page's Markdown copy shows this file in the example's place.
      data-example={source.path}
      className="my-6"
    >
      <ContentFrame>
        {/* The file is cut as a fence of its length would be, and shows the rest in place:
            it is text written into the page, which reads where it stands. */}
        <ContentCollapse
          collapse={code && lines > FENCE_COLLAPSE_LINES}
          lines={lines}
        >
          <ContentHeader icon={<Marker />} name={source.file}>
            {/* It sets the preview's sizes, so it comes and goes with the preview. */}
            {!code && (
              <PointerSegments
                pointer={pointer}
                onChange={setPointer}
                priority={-1}
              />
            )}
            <ContentSourceToggle
              on={code}
              onToggle={() => setCode((shown) => !shown)}
            />
            <ContentDownload name={source.file} text={text} />
            <ContentCopy text={text} />
          </ContentHeader>
          {/* Outside the cut box, which wraps its content only while it cuts: inside, the
              preview would mount again at each switch and lose its state. Hidden rather than
              unmounted for the same reason. Its one column starts at 0, not `auto`: an auto
              column grows to a fixed-width example, whose `max-w-full` would then never cut
              it down to the box. */}
          <div
            ref={preview}
            hidden={code}
            data-pointer={pointer}
            className={clsx(
              "grid grid-cols-1 gap-3",
              ground
                ? "bg-ground p-4 [--orz-background:var(--orz-ground)]"
                : "p-6",
            )}
          >
            {clientOnly ? (
              <ClientOnly
                fallback={
                  <AsServed>
                    <Component />
                  </AsServed>
                }
              >
                <Component />
              </ClientOnly>
            ) : (
              <Component />
            )}
          </div>
          {code && (
            <ContentCollapseBody>
              <Code lang="tsx" contents={text} />
            </ContentCollapseBody>
          )}
        </ContentCollapse>
      </ContentFrame>
    </div>
  );
}

/**
 * Which pointer's sizes a preview takes: Auto, the device's own, or Pointer's or Touch's forced.
 * A toolbar part: short of room, a dropdown of its value.
 */
export function PointerSegments({
  pointer,
  onChange,
  priority,
  className,
}: {
  pointer: Pointer | undefined;
  onChange: (pointer: Pointer | undefined) => void;
  priority?: number;
  className?: string;
}) {
  return (
    <SegmentedControl
      aria-label="Sizes for"
      priority={priority}
      value={pointer ?? "auto"}
      onValueChange={(value) =>
        onChange(value === "auto" ? undefined : (value as Pointer))
      }
      className={className}
    >
      <SegmentedControlItem value="auto">Auto</SegmentedControlItem>
      <SegmentedControlItem value="fine">Pointer</SegmentedControlItem>
      <SegmentedControlItem value="coarse">Touch</SegmentedControlItem>
    </SegmentedControl>
  );
}
