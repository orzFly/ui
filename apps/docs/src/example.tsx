import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { Toolbar } from "@orz/ui/components/toolbar";
import { cn } from "@orz/ui/lib/utils";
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
import {
  type ComponentType,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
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
 * `clientOnly` keeps an example that reads the theme store or `matchMedia`
 * while it renders out of the prerendered page, which cannot know either.
 */
export function Example({
  of: Component,
  clientOnly = false,
}: {
  of: ComponentType;
  clientOnly?: boolean;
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
              unmounted for the same reason. */}
          <div
            ref={preview}
            hidden={code}
            data-pointer={pointer}
            className="grid gap-3 p-6"
          >
            {clientOnly ? (
              <ClientOnly fallback={<div className="min-h-9" />}>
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

/** Auto, Pointer and Touch, as a toolbar part: short of room, a dropdown of its value. */
function PointerSegments({
  pointer,
  onChange,
  priority,
}: {
  pointer: Pointer | undefined;
  onChange: (pointer: Pointer | undefined) => void;
  priority?: number;
}) {
  return (
    <SegmentedControl
      aria-label="Sizes for"
      priority={priority}
      value={pointer ?? "auto"}
      onValueChange={(value) =>
        onChange(value === "auto" ? undefined : (value as Pointer))
      }
    >
      <SegmentedControlItem value="auto">Auto</SegmentedControlItem>
      <SegmentedControlItem value="fine">Pointer</SegmentedControlItem>
      <SegmentedControlItem value="coarse">Touch</SegmentedControlItem>
    </SegmentedControl>
  );
}

/**
 * Which pointer's sizes the preview takes: Auto, the device's own, or Pointer's or Touch's forced.
 * On a toolbar of its own, so short of room it folds into a dropdown of its value.
 */
export function PointerControl({
  pointer,
  onChange,
  className,
}: {
  pointer: Pointer | undefined;
  onChange: (pointer: Pointer | undefined) => void;
  className?: string;
}) {
  return (
    <Toolbar
      fit
      pane={false}
      size="xs"
      aria-label="Preview"
      className={cn("ml-auto", className)}
    >
      <PointerSegments pointer={pointer} onChange={onChange} />
    </Toolbar>
  );
}
