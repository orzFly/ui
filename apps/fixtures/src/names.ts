/**
 * File names whose marks stand at an end, in scripts read from either side: loose in a line read the
 * other way, `.gitignore` is drawn `gitignore.`, and `صورة!` with its mark in front.
 */
export const MIXED_NAMES = [
  ".gitignore",
  "0001-retry-once.patch",
  "[draft] plan.md",
  "صورة!.png",
  "ملاحظات (نهائي)",
  "תוכנית.",
] as const;
