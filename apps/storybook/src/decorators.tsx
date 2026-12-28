import { OwnStore } from "@orz/fixtures/themes.tsx";
import { Button } from "@orz/ui/components/button";
import type { ThemeStore, ThemeStoreOptions } from "@orz/ui/theme";
import { type ContentRenderer, ContentRenderers } from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  type AttachmentViewerProviderProps,
  useStoredImageLook,
} from "@orz/ui-content/attachment";
import type { Decorator } from "@storybook/react-vite";
import type { CSSProperties, ReactNode } from "react";
import { argsUpdater } from "./args.ts";

/** Caps the story's width: `withWidth("max-w-3xl")`. */
export function withWidth(className: string): Decorator {
  return (Story) => (
    <div className={className}>
      <Story />
    </div>
  );
}

/**
 * A box the reader can drag narrower and wider by its corner, starting at `width`: what a
 * toolbar fits follows its box, not the window.
 */
export function withResizable(width: number): Decorator {
  return (Story) => (
    <div
      className="min-w-40 max-w-full resize-x overflow-hidden rounded-surface border border-dashed p-px"
      style={{ width }}
    >
      <Story />
    </div>
  );
}

/**
 * A part of the page read from the right, the page around it from the left: as wide as what it
 * holds, which would run out of the window at the left otherwise.
 */
export const withRtl: Decorator = (Story) => (
  <div dir="rtl" className="w-max min-w-full">
    <Story />
  </div>
);

/** A fixed height, for a view that fills its parent (the hex views). */
export function withHeight(height: number): Decorator {
  return (Story) => (
    <div style={{ height }}>
      <Story />
    </div>
  );
}

/** A fixed height that scrolls, for a view that scrolls in its nearest scroller (a long tree). */
export function withScroller(height: number): Decorator {
  return (Story) => (
    <div className="overflow-y-auto" style={{ height }}>
      <Story />
    </div>
  );
}

/**
 * The viewer's pane height, which a frame renderer fills: the viewer sets it,
 * and on a docs page this stands in for it.
 */
export function withPaneHeight(height: string): Decorator {
  return (Story) => (
    <div style={{ "--orz-attachment-pane-height": height } as CSSProperties}>
      <Story />
    </div>
  );
}

/**
 * Registers `renderers` around the story. Call it at module scope: the array it
 * closes over then stays the same across renders, as ContentRenderers asks.
 */
export function withRenderers(...renderers: ContentRenderer[]): Decorator {
  return (Story) => (
    <ContentRenderers renderers={renderers}>
      <Story />
    </ContentRenderers>
  );
}

export type ViewerOptions = Omit<
  AttachmentViewerProviderProps,
  "children" | "imageLook" | "onImageLookChange"
>;

// One remembered image look for every story with a viewer.
const IMAGE_LOOK_KEY = "orz-storybook-image-look";

function StoredLookViewer({
  children,
  ...options
}: ViewerOptions & { children: ReactNode }) {
  const [imageLook, setImageLook] = useStoredImageLook(IMAGE_LOOK_KEY);
  return (
    <AttachmentViewerProvider
      {...options}
      imageLook={imageLook}
      onImageLookChange={setImageLook}
    >
      {children}
    </AttachmentViewerProvider>
  );
}

/** An attachment viewer around the story; `group` etc. pass through. */
export function withViewer(options: ViewerOptions = {}): Decorator {
  return (Story) => (
    <StoredLookViewer {...options}>
      <Story />
    </StoredLookViewer>
  );
}

/**
 * A button that sets the story's `open` arg, ahead of the story: a dialog
 * whose `open` is an arg starts closed on a docs page and opens on a click.
 */
export function withOpener(label: string): Decorator {
  return (Story, context) => {
    const updateArgs = argsUpdater(context);
    return (
      <>
        <Button variant="outline" onClick={() => updateArgs({ open: true })}>
          {label}
        </Button>
        <Story />
      </>
    );
  };
}

/**
 * A theme store of the story's own around it, so playing there leaves the
 * toolbar's pick alone. List it after any decorator that renders a
 * `ThemeMenu`: the first decorator in a list is the innermost.
 */
export function withOwnStore(
  options: ThemeStoreOptions,
  setup?: (store: ThemeStore) => void,
): Decorator {
  return (Story) => (
    <OwnStore options={options} setup={setup}>
      <Story />
    </OwnStore>
  );
}
