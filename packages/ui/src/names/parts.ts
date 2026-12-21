import {
  dimensionsOf,
  modifierName,
  type OrzClass,
  type PartInput,
  type PartName,
  type PartState,
  partName,
} from "../contract.ts";

/** The names of one build, readable or short, and what reads and writes a part's classes in them. */
export interface Names {
  /** The name `name` carries in this build: itself, or its short name where `orz-hashed` resolved. */
  cls(name: OrzClass): string;
  /** `.` + cls(name), for querySelector, closest and matches. */
  sel(name: OrzClass): string;
  /** The part's class and one class per dimension, in contract order, space-separated. */
  partClass<P extends PartName>(part: P, input?: PartInput<P>): string;
  /** The dimensions the element's classes carry for `part`, or null when it lacks the part's class. */
  readPart<P extends PartName>(el: Element, part: P): PartState<P> | null;
}

export function namesOf(cls: (name: OrzClass) => string): Names {
  return {
    cls,
    sel: (name) => `.${cls(name)}`,
    partClass(part, input) {
      const given = (input ?? {}) as Record<string, string | null | undefined>;
      const classes = [cls(partName(part))];
      for (const [dimension, { default: fallback }] of dimensionsOf(part)) {
        const value = given[dimension] ?? fallback;
        if (value != null)
          classes.push(cls(modifierName(part, dimension, value)));
      }
      return classes.join(" ");
    },
    readPart<P extends PartName>(el: Element, part: P) {
      if (!el.classList.contains(cls(partName(part)))) return null;
      const state: Record<string, string> = {};
      for (const [dimension, { values, default: fallback }] of dimensionsOf(
        part,
      )) {
        const value = values.find((v) =>
          el.classList.contains(cls(modifierName(part, dimension, v))),
        );
        if (value !== undefined) state[dimension] = value;
        else if (fallback !== undefined) {
          throw new Error(
            `${partName(part)} carries no ${dimension}: the contract gives every ${partName(part)} one`,
          );
        }
      }
      return state as PartState<P>;
    },
  };
}
