import type { CSSProperties } from "react";

// A view while pierre has drawn no line of it: laid out, since pierre
// measures itself, at the width it will have, but over its stand-in, so the
// block is one block tall throughout. As pierre mounts it adds elements and
// reads their heights back in turn, two or three times a view, and each read
// had the browser lay the whole page out again: 15 ms in a document of
// thousands of paragraphs, for each of its hundred blocks (UI-551). A box
// whose size and layout are its own keeps that inside it.
export const MOUNTING = {
  position: "absolute",
  inset: 0,
  visibility: "hidden",
  contain: "strict",
} satisfies CSSProperties;
