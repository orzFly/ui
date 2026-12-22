// The shape of a contract, @orz/ui's own and a sibling package's alike, and what is worked out
// from one: its classes, readable, and the look that draws each part. Nothing here reads a
// contract of its own, so a script loads it in Node without a build.

/** One dimension of a part: the values its class takes, and the one an element carries when none is given. */
export interface PartDimension {
  readonly values: readonly string[];
  readonly default?: string;
}

/** A contract's parts, each with its dimensions. */
export type ContractParts = {
  readonly [part: string]: { readonly [dimension: string]: PartDimension };
};

/** What a package's `src/contract.ts` exports: its parts, its looks, and the look of each part not named after its own. */
export interface ContractModule {
  readonly CONTRACT: ContractParts;
  readonly LOOKS: readonly string[];
  readonly LOOK_OF: { readonly [part: string]: string | undefined };
}

export type PartNameIn<C extends ContractParts> = keyof C & string;
type DimensionIn<
  C extends ContractParts,
  P extends PartNameIn<C>,
> = keyof C[P] & string;
type ValueIn<
  C extends ContractParts,
  P extends PartNameIn<C>,
  D extends DimensionIn<C, P>,
> = C[P][D] extends { values: readonly (infer V extends string)[] } ? V : never;
type DefaultedIn<
  C extends ContractParts,
  P extends PartNameIn<C>,
  D extends DimensionIn<C, P>,
> = C[P][D] extends { default: string } ? D : never;

/** Every class a contract names, readable: `orz-button`, `orz-button--size-icon-xs`, … */
export type OrzClassIn<C extends ContractParts> = {
  [P in PartNameIn<C>]:
    | `orz-${P}`
    | {
        [D in DimensionIn<C, P>]: `orz-${P}--${D}-${ValueIn<C, P, D>}`;
      }[DimensionIn<C, P>];
}[PartNameIn<C>];

/** What a part's element carries: a dimension with a default is always there, one without may be absent. */
export type PartStateIn<C extends ContractParts, P extends PartNameIn<C>> = {
  [D in DimensionIn<C, P> as DefaultedIn<C, P, D>]: ValueIn<C, P, D>;
} & {
  [D in DimensionIn<C, P> as Exclude<D, DefaultedIn<C, P, D>>]?: ValueIn<
    C,
    P,
    D
  >;
};

/** What a caller passes: every dimension optional. */
export type PartInputIn<C extends ContractParts, P extends PartNameIn<C>> = {
  [D in DimensionIn<C, P>]?: ValueIn<C, P, D> | null;
};

/** The names of one contract in one build, and what reads and writes a part's classes in them. */
export interface NamesOf<C extends ContractParts> {
  /** The name `name` carries in this build: itself, or its short name where `orz-hashed` resolved. */
  cls(name: OrzClassIn<C>): string;
  /** `.` + cls(name), for querySelector, closest and matches. */
  sel(name: OrzClassIn<C>): string;
  /** The part's class and one class per dimension, in contract order, space-separated. */
  partClass<P extends PartNameIn<C>>(
    part: P,
    input?: PartInputIn<C, P>,
  ): string;
  /** The dimensions the element's classes carry for `part`, or null when it lacks the part's class. */
  readPart<P extends PartNameIn<C>>(
    el: Element,
    part: P,
  ): PartStateIn<C, P> | null;
}

/** A part's class, readable. */
export const partClassName = (part: string) => `orz-${part}`;

/** The class a part's element carries for one value of one of its dimensions, readable. */
export const modifierClassName = (
  part: string,
  dimension: string,
  value: string,
) => `orz-${part}--${dimension}-${value}`;

/**
 * A part's dimensions, in contract order. Throws on a part the contract does not hold, or a readable
 * build would write a class nothing draws, and the mistake first show in production.
 */
export function dimensionsIn(
  parts: ContractParts,
  part: string,
): [name: string, dimension: PartDimension][] {
  const dimensions = parts[part];
  if (dimensions === undefined)
    throw new Error(`${partClassName(part)} is not in this contract`);
  return Object.entries(dimensions);
}

/** Every class a contract names, readable, in contract order. */
export function namesIn(parts: ContractParts): string[] {
  return Object.keys(parts).flatMap((part) => [
    partClassName(part),
    ...dimensionsIn(parts, part).flatMap(([dimension, { values }]) =>
      values.map((value) => modifierClassName(part, dimension, value)),
    ),
  ]);
}

/** The look that draws `part`. */
export function lookIn(
  { LOOK_OF }: Pick<ContractModule, "LOOK_OF">,
  part: string,
): string {
  return LOOK_OF[part] ?? part;
}

/** The parts `look` draws, in contract order. */
export function partsIn(
  contract: Pick<ContractModule, "CONTRACT" | "LOOK_OF">,
  look: string,
): string[] {
  return Object.keys(contract.CONTRACT).filter(
    (part) => lookIn(contract, part) === look,
  );
}
