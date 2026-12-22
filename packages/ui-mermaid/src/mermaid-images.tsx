import { AttachmentViewerScope } from "@orz/ui-content/attachment";
import { createContext, type ReactNode, useContext, useMemo } from "react";

/**
 * Where to draw an image of a diagram from, given the address its author wrote after `img:`, or
 * null to leave it out. Called while a diagram renders, so it is pure: one function answers one
 * address the same way every time.
 */
export type MermaidImageResolver = (href: string) => string | null;

const MermaidImageContext = createContext<MermaidImageResolver | null>(null);

const within = (resolve: MermaidImageResolver) => (opened: ReactNode) => (
  <MermaidImageProvider resolve={resolve}>{opened}</MermaidImageProvider>
);

/**
 * Decides, image by image, what the diagrams below it draw: a flowchart's node may be an image at
 * any address its author wrote (`A@{ img: "https://…" }`), and drawing it is a request from the
 * reader's browser. `resolve` answers with the address to draw it from, a proxy's say, or with
 * null for a dashed frame of the image's size in its place. A diagram's other parts draw as they
 * are.
 *
 * To change the answers, pass another function: every diagram asks it again, and one whose
 * answers changed is drawn again. An inline function is fine, as one whose answers are the same
 * draws nothing again.
 *
 * The nearest provider answers, so each text on a page may have its own, and a diagram opened in
 * the viewer from below one keeps asking it there. Without a provider, a diagram's images are
 * drawn from the addresses in its source.
 */
export function MermaidImageProvider({
  resolve,
  children,
}: {
  resolve: MermaidImageResolver;
  children?: ReactNode;
}) {
  const wrap = useMemo(() => within(resolve), [resolve]);
  return (
    <MermaidImageContext.Provider value={resolve}>
      <AttachmentViewerScope wrap={wrap}>{children}</AttachmentViewerScope>
    </MermaidImageContext.Provider>
  );
}

/** The nearest provider's function, or null outside one. */
export function useMermaidImages(): MermaidImageResolver | null {
  return useContext(MermaidImageContext);
}
