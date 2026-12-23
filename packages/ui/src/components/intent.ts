import type { PartState } from "../contract.ts";

/**
 * How what a frame or a card holds stands: `success` finished as it should,
 * `warning` wants the reader before it can go on (a question to answer,
 * something that still works but needs a look), `danger` failed. The same
 * three a button's `intent` takes. A card and a frame take the same intents
 * (test/frame.test.tsx), each drawing it from its own `--orz-intent`, the status
 * colour, which its look sets (css/card.css, css/frame.css).
 */
export type SurfaceIntent = NonNullable<PartState<"card">["intent"]>;
