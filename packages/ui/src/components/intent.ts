/**
 * How what a frame or a card holds stands: `success` finished as it should,
 * `warning` wants the reader before it can go on (a question to answer,
 * something that still works but needs a look), `danger` failed. The same
 * three a button's `intent` takes.
 */
export type SurfaceIntent = "success" | "warning" | "danger";

/**
 * The status colour a frame or a card in an intent draws from, as `--intent`
 * (theme.css, `--color-intent-*`). Not `--primary`, as a button's intent
 * sets: the primary button, the links, the radios and the focus ring inside
 * keep the theme's, and the action that answers stays the primary one.
 */
export const INTENT_COLOUR: Record<SurfaceIntent, string> = {
  success: "[--intent:var(--success)]",
  warning: "[--intent:var(--warning)]",
  danger: "[--intent:var(--destructive)]",
};
