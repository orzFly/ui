import {
  type ContractParts,
  dimensionsIn,
  modifierClassName,
  type NamesOf,
  type OrzClassIn,
  type PartInputIn,
  type PartNameIn,
  type PartStateIn,
  partClassName,
} from "./shape.ts";

/** A contract's names as one build spells them, `spell` giving each. */
export function namesSpelt<C extends ContractParts>(
  parts: C,
  spell: (name: string) => string,
): NamesOf<C> {
  return {
    cls: (name: OrzClassIn<C>) => spell(name),
    sel: (name: OrzClassIn<C>) => `.${spell(name)}`,
    partClass<P extends PartNameIn<C>>(part: P, input?: PartInputIn<C, P>) {
      const given = (input ?? {}) as Record<string, string | null | undefined>;
      const classes = [spell(partClassName(part))];
      for (const [dimension, { default: fallback }] of dimensionsIn(
        parts,
        part,
      )) {
        const value = given[dimension] ?? fallback;
        if (value != null)
          classes.push(spell(modifierClassName(part, dimension, value)));
      }
      return classes.join(" ");
    },
    readPart<P extends PartNameIn<C>>(el: Element, part: P) {
      const dimensions = dimensionsIn(parts, part);
      if (!el.classList.contains(spell(partClassName(part)))) return null;
      const state: Record<string, string> = {};
      for (const [dimension, { values, default: fallback }] of dimensions) {
        const value = values.find((v) =>
          el.classList.contains(spell(modifierClassName(part, dimension, v))),
        );
        if (value !== undefined) state[dimension] = value;
        else if (fallback !== undefined) {
          throw new Error(
            `${partClassName(part)} carries no ${dimension}: the contract gives every ${partClassName(part)} one`,
          );
        }
      }
      return state as PartStateIn<C, P>;
    },
  };
}
