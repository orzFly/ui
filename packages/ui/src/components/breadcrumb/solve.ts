import { type FoldStep, foldSteps, sortSteps } from "../overflow/fold.ts";
import type { OverflowResult } from "../overflow/store.ts";

export interface BreadcrumbPart {
  id: string;
  /** The whole level: its name and the separator after it. */
  width: number;
  /** The separator alone; 0 for a level without one. */
  separatorWidth: number;
  /** The whole level with its name cut short to two letters and an ellipsis; the last level's only. */
  narrowest?: number;
}

/**
 * On the bar; in the … menu; in the … menu with its separator left on the
 * bar after the … (the last level folded); on the bar with its name cut
 * short (the last level alone).
 */
export type BreadcrumbView = "bar" | "overflow" | "separator" | "cut";

export interface BreadcrumbLayout extends OverflowResult {
  views: Record<string, BreadcrumbView>;
  /** The level the … stands before: the first one folded; `null` with none folded. */
  at: string | null;
  /** Every level laid out. */
  full: number;
  /**
   * The width before the last level gives up any room: the …, the separator
   * of the last level folded and the last level in full. Never more than
   * `full`, which it is when nothing could fold.
   */
  least: number;
}

/** The last level folded keeps its separator on the bar, after the …. */
function shape(
  parts: readonly BreadcrumbPart[],
  raw: Readonly<Record<string, BreadcrumbView>>,
): Record<string, BreadcrumbView> {
  const views = { ...raw };
  for (let i = parts.length - 1; i >= 0; i--) {
    const id = (parts[i] as BreadcrumbPart).id;
    if (views[id] === "overflow") {
      views[id] = "separator";
      break;
    }
  }
  return views;
}

/**
 * Lays a Breadcrumb out for its width: the levels fold into a … from the
 * second on, back to the one before the last, then the first, the last
 * never; the last one folded keeps its separator after the …, its menu still
 * there. Only then is the last level's name cut short, down to two letters and
 * an ellipsis. Only the width decides, never the layout before.
 */
export function solveBreadcrumb(input: {
  available: number;
  triggerWidth: number;
  parts: readonly BreadcrumbPart[];
  gap?: number;
}): BreadcrumbLayout {
  const { parts, triggerWidth } = input;
  const gap = input.gap ?? 0;
  const views: Record<string, BreadcrumbView> = {};
  for (const part of parts) views[part.id] = "bar";

  const width = (current: Readonly<Record<string, BreadcrumbView>>) => {
    let sum = 0;
    let count = 0;
    let folded = false;
    for (const part of parts) {
      const view = current[part.id] ?? "bar";
      if (view === "overflow") {
        folded = true;
        continue;
      }
      if (view === "separator") {
        folded = true;
        sum += part.separatorWidth;
      } else if (view === "cut") {
        sum += part.narrowest ?? part.width;
      } else {
        sum += part.width;
      }
      count++;
    }
    if (folded) {
      sum += triggerWidth;
      count++;
    }
    return sum + gap * Math.max(count - 1, 0);
  };

  const full = width(views);
  const last = parts[parts.length - 1];
  const leastRaw: Record<string, BreadcrumbView> = {};
  for (const part of parts) {
    leastRaw[part.id] = part === last ? "bar" : "overflow";
  }
  const least =
    parts.length < 2 ? full : Math.min(full, width(shape(parts, leastRaw)));

  const steps: FoldStep<BreadcrumbView>[] = [];
  parts.forEach((part, index) => {
    if (index === 0 || part === last) return;
    steps.push({ key: [0, index], ids: [part.id], view: "overflow" });
  });
  const first = parts[0];
  if (first && first !== last) {
    steps.push({ key: [1], ids: [first.id], view: "overflow" });
  }
  if (last?.narrowest !== undefined && last.narrowest < last.width) {
    steps.push({ key: [2], ids: [last.id], view: "cut" });
  }

  const fitted =
    input.available <= 0
      ? views
      : shape(
          parts,
          foldSteps(
            views,
            sortSteps(steps),
            (current) => width(shape(parts, current)) <= input.available,
          ).views,
        );

  const overflow = parts
    .filter((part) => {
      const view = fitted[part.id];
      return view === "overflow" || view === "separator";
    })
    .map((part) => part.id);
  return {
    views: fitted,
    overflow,
    breaks: [],
    at: overflow[0] ?? null,
    full,
    least,
  };
}
